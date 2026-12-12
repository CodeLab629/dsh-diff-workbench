/* ------------------------------------------------------------------ *
 * Diff engine.
 *
 * The conversation hands out `FileDiff = {path, oldText, newText}` hunk slices
 * (three context lines each, no line numbers), and each hunk is tagged with the
 * round it happened in. To show any single round the way git does, the current
 * text is first walked BACKWARDS through the hunks of every LATER round (which
 * yields the file as it stood at the end of the target round), then backwards
 * again through the target round's own hunks (which yields the file before that
 * round). The two revisions are then line-diffed, so every gutter number and
 * every tinted row comes from real file content rather than from the snippet.
 *
 * Reconstruction can fail when the file was changed outside the conversation
 * (or by a tool that reported no diffs); the caller renders that state as
 * `degraded` instead of pretending the result is exact.
 * ------------------------------------------------------------------ */

const MYERS_MAX_D = 600;
const MYERS_MAX_CELLS = 4000000;
const SEGMENT_MAX_LINES = 4000;

/**
 * Recorded hunks are stored with bare LF while files on Windows are CRLF, so
 * locating a hunk in the file text fails on every second hunk otherwise. Every
 * text that enters the diff pipeline is normalized to LF once, at the door.
 */
function normalizeNewlines(text) {
	return String(text).replace(/\r\n?/g, "\n");
}

/** Copy of the shipped viewer's metadata narrowing (host module is not importable here). */
function narrowHunks(meta) {
	if (typeof meta !== "object" || meta === null || Array.isArray(meta)) return null;
	const diffs = meta.diffs;
	if (!Array.isArray(diffs) || diffs.length === 0) return null;
	const out = [];
	for (const hunk of diffs) {
		if (typeof hunk !== "object" || hunk === null) return null;
		const path = hunk.path;
		const oldText = hunk.oldText;
		const newText = hunk.newText;
		if (typeof path !== "string") return null;
		if (oldText !== null && typeof oldText !== "string") return null;
		if (typeof newText !== "string") return null;
		out.push({ path: path, oldText: oldText === null ? null : normalizeNewlines(oldText), newText: normalizeNewlines(newText) });
	}
	return out;
}

function splitLines(text) {
	const lines = String(text).split("\n");
	if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
	return lines;
}

/** Blank-only text counts as zero lines: created files read as pure additions. */
function linesOf(text) {
	return String(text).trim() === "" ? [] : splitLines(text);
}

/** Locate `needle` nearest to `hint`, so repeated snippets resolve in place. */
function locate(text, needle, hint) {
	if (!needle) return -1;
	let best = -1;
	let bestDistance = Infinity;
	let from = 0;
	for (;;) {
		const found = text.indexOf(needle, from);
		if (found === -1) break;
		const distance = Math.abs(found - hint);
		if (distance < bestDistance) {
			bestDistance = distance;
			best = found;
		}
		from = found + 1;
	}
	return best;
}

/**
 * Walk the hunks newest-first, replacing each hunk's `newText` with its
 * `oldText`. `hunks` must be oldest-first, as collected.
 */
function reverseApply(currentText, hunks) {
	let text = currentText;
	let hint = currentText.length;
	const unresolved = [];
	let applied = 0;
	for (let i = hunks.length - 1; i >= 0; i -= 1) {
		const hunk = hunks[i];
		const position = locate(text, hunk.newText, hint);
		if (position === -1) {
			unresolved.push(hunk);
			continue;
		}
		text = text.slice(0, position) + (hunk.oldText === null ? "" : hunk.oldText) + text.slice(position + hunk.newText.length);
		hint = position;
		applied += 1;
	}
	return { baseline: text, unresolved: unresolved, applied: applied };
}

/**
 * Line diff with a bounded edit script.
 *
 * A plain Myers pass over a 7 000 line file cannot afford three scattered edits:
 * the very first and last differing lines are far apart, so there is no common
 * head or tail to peel and the whole file becomes the "middle". Splitting on
 * anchor lines first fixes that: a line that occurs exactly once on both sides
 * can only be matched with itself, so it is a guaranteed sync point, and the
 * regions between anchors are small enough for Myers. Regions without any anchor
 * degrade to a local replacement instead of claiming the whole file changed.
 */
function myersOps(a, b) {
	const ops = [];
	const tasks = [{ aLo: 0, aHi: a.length, bLo: 0, bHi: b.length }];
	while (tasks.length > 0) {
		const task = tasks.pop();
		if (task.kind === "emit") {
			for (const op of task.ops) ops.push(op);
			continue;
		}
		let aLo = task.aLo;
		let aHi = task.aHi;
		let bLo = task.bLo;
		let bHi = task.bHi;
		while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) {
			ops.push({ kind: "ctx", oldIndex: aLo, newIndex: bLo });
			aLo += 1;
			bLo += 1;
		}
		let tail = 0;
		while (aHi > aLo && bHi > bLo && a[aHi - 1] === b[bHi - 1]) {
			aHi -= 1;
			bHi -= 1;
			tail += 1;
		}
		const suffix = [];
		for (let i = 0; i < tail; i += 1) suffix.push({ kind: "ctx", oldIndex: aHi + i, newIndex: bHi + i });
		const n = aHi - aLo;
		const m = bHi - bLo;
		if (n === 0) {
			for (let j = bLo; j < bHi; j += 1) ops.push({ kind: "add", newIndex: j });
		} else if (m === 0) {
			for (let i = aLo; i < aHi; i += 1) ops.push({ kind: "del", oldIndex: i });
		} else {
			const affordable = !(n * m > MYERS_MAX_CELLS && Math.max(n, m) > 4000);
			const middle = affordable ? myersCore(a.slice(aLo, aHi), b.slice(bLo, bHi)) : null;
			const anchors = middle === null ? anchorPairs(a, aLo, aHi, b, bLo, bHi) : [];
			if (middle !== null) {
				for (const op of middle) {
					ops.push({
						kind: op.kind,
						oldIndex: op.oldIndex === undefined ? undefined : op.oldIndex + aLo,
						newIndex: op.newIndex === undefined ? undefined : op.newIndex + bLo
					});
				}
			} else if (anchors.length > 0) {
				const queue = [];
				let pa = aLo;
				let pb = bLo;
				for (const pair of anchors) {
					queue.push({ aLo: pa, aHi: pair[0], bLo: pb, bHi: pair[1] });
					queue.push({ kind: "emit", ops: [{ kind: "ctx", oldIndex: pair[0], newIndex: pair[1] }] });
					pa = pair[0] + 1;
					pb = pair[1] + 1;
				}
				queue.push({ aLo: pa, aHi: aHi, bLo: pb, bHi: bHi });
				queue.push({ kind: "emit", ops: suffix });
				for (let i = queue.length - 1; i >= 0; i -= 1) tasks.push(queue[i]);
				continue;
			} else {
				for (let i = aLo; i < aHi; i += 1) ops.push({ kind: "del", oldIndex: i });
				for (let j = bLo; j < bHi; j += 1) ops.push({ kind: "add", newIndex: j });
			}
		}
		for (const op of suffix) ops.push(op);
	}
	return ops;
}

/**
 * Matching anchor lines: present exactly once on both sides, ordered by a longest
 * increasing subsequence of their positions, which keeps matches non-crossing.
 */
function anchorPairs(a, aLo, aHi, b, bLo, bHi) {
	const inA = new Map();
	for (let i = aLo; i < aHi; i += 1) {
		const line = a[i];
		const seen = inA.get(line);
		if (seen === undefined) inA.set(line, { count: 1, index: i });
		else seen.count += 1;
	}
	const inB = new Map();
	for (let j = bLo; j < bHi; j += 1) {
		const line = b[j];
		const seen = inB.get(line);
		if (seen === undefined) inB.set(line, { count: 1, index: j });
		else seen.count += 1;
	}
	const pairs = [];
	for (const [line, info] of inA) {
		if (info.count !== 1) continue;
		const other = inB.get(line);
		if (other === undefined || other.count !== 1) continue;
		pairs.push([info.index, other.index]);
	}
	if (pairs.length === 0) return [];
	pairs.sort((left, right) => left[0] - right[0]);
	const tails = [];
	const tailIndex = [];
	const previous = new Array(pairs.length).fill(-1);
	for (let i = 0; i < pairs.length; i += 1) {
		const value = pairs[i][1];
		let lo = 0;
		let hi = tails.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (tails[mid] < value) lo = mid + 1;
			else hi = mid;
		}
		if (lo > 0) previous[i] = tailIndex[lo - 1];
		tails[lo] = value;
		tailIndex[lo] = i;
	}
	const out = [];
	let cursor = tailIndex[tails.length - 1];
	while (cursor !== undefined && cursor >= 0) {
		out.push(pairs[cursor]);
		cursor = previous[cursor];
	}
	out.reverse();
	return out;
}

function myersCore(a, b) {
	const n = a.length;
	const m = b.length;
	if (n === 0 && m === 0) return [];
	if (n * m > MYERS_MAX_CELLS && Math.max(n, m) > 4000) return null;
	const max = n + m;
	const offset = max;
	const v = new Int32Array(2 * max + 2);
	const trace = [];
	const limit = Math.min(max, MYERS_MAX_D);
	let found = -1;
	for (let d = 0; d <= limit; d += 1) {
		trace.push(v.slice(Math.max(0, offset - d), offset + d + 1));
		for (let k = -d; k <= d; k += 2) {
			let x;
			if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) x = v[offset + k + 1];
			else x = v[offset + k - 1] + 1;
			let y = x - k;
			while (x < n && y < m && a[x] === b[y]) {
				x += 1;
				y += 1;
			}
			v[offset + k] = x;
			if (x >= n && y >= m) {
				found = d;
				break;
			}
		}
		if (found >= 0) break;
	}
	if (found < 0) return null;

	const ops = [];
	let x = n;
	let y = m;
	for (let d = found; d > 0; d -= 1) {
		const previous = trace[d];
		const k = x - y;
		let previousK;
		if (k === -d || (k !== d && previous[k + d - 1] < previous[k + d + 1])) previousK = k + 1;
		else previousK = k - 1;
		const previousX = previous[previousK + d];
		const previousY = previousX - previousK;
		while (x > previousX && y > previousY) {
			ops.push({ kind: "ctx", oldIndex: x - 1, newIndex: y - 1 });
			x -= 1;
			y -= 1;
		}
		if (x === previousX) {
			ops.push({ kind: "add", newIndex: y - 1 });
			y -= 1;
		} else {
			ops.push({ kind: "del", oldIndex: x - 1 });
			x -= 1;
		}
	}
	while (x > 0 && y > 0) {
		ops.push({ kind: "ctx", oldIndex: x - 1, newIndex: y - 1 });
		x -= 1;
		y -= 1;
	}
	return ops.reverse();
}

function rowsFromOps(ops) {
	const rows = [];
	for (const op of ops) {
		if (op.kind === "ctx") rows.push({ kind: "ctx", oldNo: op.oldIndex + 1, newNo: op.newIndex + 1, oldIndex: op.oldIndex, newIndex: op.newIndex });
		else if (op.kind === "del") rows.push({ kind: "del", oldNo: op.oldIndex + 1, newNo: null, oldIndex: op.oldIndex, newIndex: null });
		else rows.push({ kind: "add", oldNo: null, newNo: op.newIndex + 1, oldIndex: null, newIndex: op.newIndex });
	}
	return rows;
}

/** Added / removed line counts for one hunk, used for the round and file totals. */
function hunkStats(hunk) {
	const older = hunk.oldText === null ? [] : linesOf(hunk.oldText);
	const newer = linesOf(hunk.newText);
	const ops = myersOps(older, newer);
	let added = 0;
	let removed = 0;
	for (const op of ops) {
		if (op.kind === "add") added += 1;
		else if (op.kind === "del") removed += 1;
	}
	return { added: added, removed: removed };
}

/**
 * Split one file's hunks into the target round and everything after it.
 * `target` null means "the whole conversation", which needs no later hunks.
 */
function partitionHunks(hunks, target) {
	const later = [];
	const inRound = [];
	for (const hunk of hunks || []) {
		const round = typeof hunk.round === "number" ? hunk.round : 0;
		if (target === null || target === undefined) inRound.push(hunk);
		else if (round > target) later.push(hunk);
		else if (round === target) inRound.push(hunk);
	}
	return { later: later, inRound: inRound };
}

/** 1-based line number of the character at `position`. */
function lineNumberAt(text, position) {
	if (position <= 0) return 1;
	let line = 1;
	for (let i = 0; i < position && i < text.length; i += 1) if (text.charCodeAt(i) === 10) line += 1;
	return line;
}

/**
 * Fallback rows for a round whose hunks cannot be located in the file any more.
 *
 * Instead of claiming the whole file was replaced, every recorded hunk of the
 * round becomes its own small +/− block, diffed from the hunk's own old/new
 * text. Line numbers are filled in when the hunk can still be found, and left
 * blank for hunks the file has since moved away from.
 */
function fallbackRows(hunks, text) {
	const rows = [];
	let lastNewNo = 0;
	let added = 0;
	let removed = 0;
	for (const hunk of hunks) {
		const older = hunk.oldText === null ? [] : linesOf(hunk.oldText);
		const newer = linesOf(hunk.newText);
		const ops = myersOps(older, newer);
		const at = newer.length === 0 ? -1 : locate(text, hunk.newText, 0);
		const base = at < 0 ? null : lineNumberAt(text, at);
		if (rows.length > 0) {
			const hidden = base !== null && lastNewNo > 0 ? Math.max(0, base - lastNewNo - 1) : 0;
			rows.push({ kind: "gap", hidden: hidden, firstIndex: rows.length + 1 });
		}
		for (const op of ops) {
			if (op.kind === "ctx") {
				const oldNo = base === null ? null : base + op.oldIndex;
				const newNo = base === null ? null : base + op.newIndex;
				rows.push({ kind: "ctx", oldNo: oldNo, newNo: newNo, oldIndex: op.oldIndex, newIndex: op.newIndex, text: newer[op.newIndex] });
			} else if (op.kind === "del") {
				removed += 1;
				const oldNo = base === null ? null : base + op.oldIndex;
				rows.push({ kind: "del", oldNo: oldNo, newNo: null, oldIndex: op.oldIndex, newIndex: null, text: older[op.oldIndex] });
			} else {
				added += 1;
				const newNo = base === null ? null : base + op.newIndex;
				rows.push({ kind: "add", oldNo: null, newNo: newNo, oldIndex: null, newIndex: op.newIndex, text: newer[op.newIndex] });
			}
		}
		if (base !== null) lastNewNo = base + newer.length - 1;
	}
	return { rows: rows, added: added, removed: removed };
}

/**
 * Build the decorated model for one file as it changed during one round.
 *
 * @param currentText - the file as it is on disk now.
 * @param hunks - every hunk of this conversation for this file, oldest first,
 *                each carrying its `round`.
 * @param target - the round to display, or null for the whole conversation.
 * @param lang - colouring grammar.
 */
function buildRoundModel(currentText, hunks, target, lang) {
	const text = normalizeNewlines(currentText);
	const parts = partitionHunks(hunks, target);
	const afterState = reverseApply(text, parts.later);
	const beforeState = reverseApply(afterState.baseline, parts.inRound);
	const afterLines = linesOf(afterState.baseline);
	const beforeLines = linesOf(beforeState.baseline);
	const relevant = parts.later.length + parts.inRound.length;
	const unresolved = afterState.unresolved.length + beforeState.unresolved.length;
	const mode = unresolved > 0 && parts.inRound.length > 0 ? "hunks" : "diff";

	if (mode === "hunks") {
		const fallback = fallbackRows(parts.inRound, text);
		return {
			rows: fallback.rows,
			added: fallback.added,
			removed: fallback.removed,
			changed: fallback.added + fallback.removed,
			beforeLines: [],
			afterLines: [],
			beforeSegments: null,
			afterSegments: null,
			lang: lang,
			degraded: true,
			unresolved: unresolved,
			fallback: true,
			empty: relevant === 0
		};
	}

	let rows;
	if (relevant === 0) rows = afterLines.map((line, index) => ({ kind: "ctx", oldNo: index + 1, newNo: index + 1, oldIndex: index, newIndex: index }));
	else rows = rowsFromOps(myersOps(beforeLines, afterLines));

	let added = 0;
	let removed = 0;
	for (const row of rows) {
		if (row.kind === "add") added += 1;
		else if (row.kind === "del") removed += 1;
	}

	const colour = afterLines.length <= SEGMENT_MAX_LINES && beforeLines.length <= SEGMENT_MAX_LINES;

	return {
		rows: rows,
		added: added,
		removed: removed,
		changed: added + removed,
		beforeLines: beforeLines,
		afterLines: afterLines,
		beforeSegments: colour ? lineSegments(beforeState.baseline, lang) : null,
		afterSegments: colour ? lineSegments(afterState.baseline, lang) : null,
		lang: lang,
		degraded: unresolved > 0,
		unresolved: unresolved,
		fallback: false,
		empty: relevant === 0
	};
}

/**
 * Collapse long unchanged runs so "changes only" stays scannable.
 * @param openKeys - gap keys the reader already expanded; those stay open.
 */
function collapseRows(rows, context, threshold, openKeys) {
	const keep = [];
	for (let i = 0; i < rows.length; i += 1) {
		if (rows[i].kind !== "ctx") {
			for (let j = Math.max(0, i - context); j <= Math.min(rows.length - 1, i + context); j += 1) keep[j] = true;
		}
	}
	const out = [];
	let index = 0;
	while (index < rows.length) {
		if (keep[index]) {
			out.push(rows[index]);
			index += 1;
			continue;
		}
		let end = index;
		while (end < rows.length && !keep[end]) end += 1;
		const hidden = end - index;
		const opened = openKeys && typeof openKeys.has === "function" && openKeys.has(index);
		if (hidden > threshold && !opened) out.push({ kind: "gap", hidden: hidden, from: rows[index].oldNo || rows[index].newNo, firstIndex: index });
		else for (let i = index; i < end; i += 1) out.push(rows[i]);
		index = end;
	}
	return out;
}

/** Index of the first row of every contiguous change block: the pager stops. */
function changeBlocks(rows) {
	const stops = [];
	for (let i = 0; i < rows.length; i += 1) {
		if (rows[i].kind === "ctx" || rows[i].kind === "gap") continue;
		stops.push(i);
		while (i + 1 < rows.length && rows[i + 1].kind !== "ctx" && rows[i + 1].kind !== "gap") i += 1;
	}
	return stops;
}
