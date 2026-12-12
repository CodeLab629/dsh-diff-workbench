/* ------------------------------------------------------------------ *
 * Conversation-derived change store.
 *
 * `write` / `edit` results carry `meta.diffs`, and the client projects `meta`
 * onto the settled tool node, so every change of the current conversation is
 * already in browser state — no host half, no git, no log parsing.
 *
 * A conversation is a sequence of rounds: one round per user message. Walking
 * the legacy node list in `seq` order therefore yields, for free, both the
 * per-round history the workbench shows and the ordered hunk list the diff
 * engine needs to reconstruct what the file looked like at the end of any
 * earlier round.
 * ------------------------------------------------------------------ */

let conversation = null;
let sessions = null;
let revision = 0;
let pollTimer = null;
const listeners = new Set();
const bindings = new Map();
const memo = new Map();

function bump() {
	revision += 1;
	for (const listener of listeners) {
		try {
			listener();
		} catch (error) {
			/* one broken subscriber must not stop the others */
		}
	}
}

function snapshotValue(source) {
	if (!source) return undefined;
	if (typeof source.get === "function") {
		try {
			return source.get();
		} catch (error) {
			return undefined;
		}
	}
	if (typeof source.getSnapshot === "function") {
		try {
			return source.getSnapshot();
		} catch (error) {
			return undefined;
		}
	}
	if (source && typeof source === "object" && "value" in source) return source.value;
	if (source && typeof source === "object" && "current" in source) return source.current;
	return source;
}

/**
 * The Client Session behind one conversation binding.
 *
 * `uiConversation.binding()` returns the assembled Conversation view, which has
 * no paging API. The Session Controller binding exposes the Session object;
 * `loadOlder()` is the same call the chat view's "load earlier" button makes.
 */
function sessionFor(sessionId) {
	if (!sessions || typeof sessions.binding !== "function") return null;
	try {
		const binding = sessions.binding(sessionId);
		return binding && binding.session ? binding.session : null;
	} catch (error) {
		return null;
	}
}

function attachSession(sessionId) {
	if (bindings.has(sessionId)) return bindings.get(sessionId);
	if (!conversation || typeof conversation.binding !== "function") return null;
	let binding = null;
	try {
		binding = conversation.binding(sessionId);
	} catch (error) {
		binding = null;
	}
	if (!binding) return null;
	let target = null;
	try {
		target = typeof binding.target === "function" ? binding.target("chat") : binding.chat || binding;
	} catch (error) {
		target = null;
	}
	const entry = { binding: binding, target: target, session: sessionFor(sessionId), unsubscribe: null };
	const subscribable = target && typeof target.subscribe === "function" ? target : typeof binding.subscribe === "function" ? binding : null;
	if (subscribable) {
		try {
			entry.unsubscribe = subscribable.subscribe(function () {
				bump();
			});
		} catch (error) {
			entry.unsubscribe = null;
		}
	}
	bindings.set(sessionId, entry);
	return entry;
}

function nodesFor(sessionId) {
	const entry = attachSession(sessionId);
	if (!entry) return null;
	const snapshot = snapshotValue(entry.target);
	if (!snapshot || typeof snapshot !== "object") return null;
	const legacy = snapshot.legacy;
	if (legacy && Array.isArray(legacy.nodes)) return legacy.nodes;
	if (Array.isArray(snapshot.nodes)) return snapshot.nodes;
	const store = snapshot.nodes;
	if (store) {
		const inner = snapshotValue(store);
		if (Array.isArray(inner)) return inner;
		if (inner && Array.isArray(inner.nodes)) return inner.nodes;
		if (inner && Array.isArray(inner.list)) return inner.list;
		for (const method of ["list", "values", "toArray"]) {
			if (typeof store[method] === "function") {
				try {
					const result = store[method]();
					if (Array.isArray(result)) return result;
				} catch (error) {
					/* try the next accessor */
				}
			}
		}
	}
	return null;
}

function lastSeq(nodes) {
	for (let i = nodes.length - 1; i >= 0; i -= 1) {
		const seq = nodes[i] && nodes[i].seq;
		if (typeof seq === "number") return seq;
	}
	return 0;
}

/* ------------------------------------------------------------------ *
 * Round timeline
 * ------------------------------------------------------------------ */

/** Flatten a message content array into one line of prompt text for the round title. */
function promptText(content) {
	if (typeof content === "string") return tidy(content);
	if (!Array.isArray(content)) return "";
	const parts = [];
	for (const block of content) {
		if (!block || typeof block !== "object") continue;
		if (typeof block.text === "string" && (block.type === "text" || block.type === undefined)) parts.push(block.text);
		else if (block.type === "image") parts.push("[image]");
		else if (typeof block.name === "string" && block.type === "file") parts.push("@" + block.name);
	}
	return tidy(parts.join(" "));
}

function tidy(text) {
	return String(text || "")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Only a real prompt opens a round.
 *
 * The harness also records its own messages as `kind: "user"` nodes — time
 * context snapshots, runtime context, skill catalogs, background-job notices,
 * approval answers, and the "[model changed]" marker. Counting those would
 * inflate the history and, worse, renumber it: switching the model mid-session
 * inserts one such notice, and every round after it would silently get a new
 * number. Steering stays inside the round it steers.
 */
function opensRound(node) {
	const source = node.source;
	if (!source || typeof source !== "object") return true;
	const kind = typeof source.kind === "string" ? source.kind : "";
	if (kind === "") return true;
	return kind === "user" || kind === "command";
}

/**
 * Rename rounds from local ordinals to the session's real turn numbers.
 *
 * Returns `Map<oldOrdinal, turn>` so the hunks tagged with the ordinal can
 * follow. A window that begins mid-turn can hold assistant nodes of a turn
 * whose prompt lies outside the slice; those are ignored by `collectTimeline`,
 * and every round still resolves because `loadOlder()` only ever cuts at a
 * turn boundary.
 */
function labelRoundsByTurn(rounds) {
	const rename = new Map();
	const oldIndex = rounds.map((round) => round.index);
	const known = [];
	for (let i = 0; i < rounds.length; i += 1) if (typeof rounds[i].turn === "number") known.push(i);
	if (known.length === 0) return rename;

	for (let i = 0; i < rounds.length; i += 1) {
		let turn = rounds[i].turn;
		if (typeof turn !== "number") {
			let previous = null;
			for (let j = i - 1; j >= 0; j -= 1) if (typeof rounds[j].turn === "number") { previous = j; break; }
			if (previous !== null) {
				turn = rounds[previous].turn + (i - previous);
			} else {
				let next = null;
				for (let j = i + 1; j < rounds.length; j += 1) if (typeof rounds[j].turn === "number") { next = j; break; }
				turn = next === null ? i + 1 : Math.max(1, rounds[next].turn - (next - i));
			}
		}
		rounds[i].turn = turn;
		rounds[i].index = turn;
		rename.set(oldIndex[i], turn);
	}
	return rename;
}

/**
 * Walk the conversation nodes and return `{ hunks, rounds }`.
 *
 * Rounds are numbered from the user prompts only: a steering message arrives
 * in the middle of a turn and must stay inside the round it steers, otherwise a
 * single turn could show up as two history entries.
 */
function collectTimeline(nodes) {
	const hunks = [];
	const rounds = [];
	const seen = new Set();
	let current = null;
	let ordinal = 0;

	function openRound(node, kind) {
		ordinal += 1;
		current = {
			index: ordinal,
			turn: null,
			seq: typeof node.seq === "number" ? node.seq : 0,
			time: typeof node.time === "number" ? node.time : 0,
			prompt: promptText(node.content),
			steering: kind === "steering"
		};
		rounds.push(current);
		return current;
	}

	function walk(list, depth) {
		if (!Array.isArray(list) || depth > 6) return;
		for (const node of list) {
			if (!node || typeof node !== "object") continue;
			if (node.kind === "user") {
				if (opensRound(node)) openRound(node, "user");
			} else if (node.kind === "steering") current = current || openRound(node, "steering");
			else if (node.kind === "assistant") {
				// Assistant nodes are the only legacy nodes that carry the session's
				// own `turn` number. The first one after a prompt names that round.
				if (current && current.turn === null && typeof node.turn === "number") current.turn = node.turn;
			}
			// A settled tool result shows up either as the result node itself or as the
			// call node wrapping it in `root`; both paths carry the same `meta.diffs`.
			visitResult(node);
			visitResult(node.root);
			visitResult(node.finalNode);
			// Sub-calls (parallel tool dispatch) carry their own results and belong
			// to the round that is already open when they run.
			if (node.subCalls) walk(node.subCalls, depth + 1);
		}
	}

	function visitResult(node) {
		if (!node || typeof node !== "object") return;
		if (node.kind !== "tool-result" || node.isError) return;
		if (seen.has(node)) return;
		seen.add(node);
		const found = narrowHunks(node.meta);
		if (!found) return;
		for (const hunk of found) {
			hunks.push({
				path: hunk.path,
				oldText: hunk.oldText,
				newText: hunk.newText,
				seq: typeof node.seq === "number" ? node.seq : 0,
				time: typeof node.time === "number" ? node.time : 0,
				tool: typeof node.name === "string" ? node.name : "",
				round: current ? current.index : 0
			});
		}
	}

	if (Array.isArray(nodes)) walk(nodes, 0);

	// The panel's "第 N 轮" must be the session's turn number, not the position of
	// the round inside the node slice currently loaded. A round whose assistant
	// has not arrived yet (the running turn) is interpolated from its neighbours;
	// with no assistant at all the slice falls back to its local ordinal.
	const rename = labelRoundsByTurn(rounds);
	for (const hunk of hunks) {
		if (rename.has(hunk.round)) hunk.round = rename.get(hunk.round);
	}

	// Node slices are appended in seq order in practice, but sub-call recursion and
	// resumed sessions can interleave; a stable sort keeps same-seq hunks in
	// report order while restoring the timeline.
	const ordered = hunks
		.map((hunk, order) => ({ hunk: hunk, order: order }))
		.sort((a, b) => a.hunk.seq - b.hunk.seq || a.order - b.order)
		.map((entry) => entry.hunk);

	return { hunks: ordered, rounds: rounds };
}

/** Build the per-round and per-file views out of one timeline. */
function summarise(timeline) {
	const files = new Map();
	const byRound = new Map();
	for (const round of timeline.rounds) byRound.set(round.index, { index: round.index, seq: round.seq, time: round.time, prompt: round.prompt, files: new Map(), added: 0, removed: 0, lastSeq: 0 });

	function roundEntry(index, seq, time) {
		let entry = byRound.get(index);
		if (!entry) {
			entry = { index: index, seq: seq, time: time, prompt: "", files: new Map(), added: 0, removed: 0, lastSeq: 0 };
			byRound.set(index, entry);
		}
		if (!entry.seq && seq) entry.seq = seq;
		if (!entry.time && time) entry.time = time;
		return entry;
	}

	for (const hunk of timeline.hunks) {
		const key = normPath(hunk.path);
		let file = files.get(key);
		if (!file) {
			file = { key: key, path: hunk.path, hunks: [], added: 0, removed: 0, lastSeq: 0, rounds: [] };
			files.set(key, file);
		}
		file.hunks.push(hunk);
		file.lastSeq = Math.max(file.lastSeq, hunk.seq);
		if (file.rounds.indexOf(hunk.round) === -1) file.rounds.push(hunk.round);
		const stats = hunkStats(hunk);
		file.added += stats.added;
		file.removed += stats.removed;

		const round = roundEntry(hunk.round, hunk.seq, hunk.time);
		let entry = round.files.get(key);
		if (!entry) {
			entry = { key: key, path: hunk.path, added: 0, removed: 0, hunks: 0, lastSeq: 0 };
			round.files.set(key, entry);
		}
		entry.added += stats.added;
		entry.removed += stats.removed;
		entry.hunks += 1;
		entry.lastSeq = Math.max(entry.lastSeq, hunk.seq);
		round.added += stats.added;
		round.removed += stats.removed;
		round.lastSeq = Math.max(round.lastSeq, hunk.seq);
	}

	const roundList = Array.from(byRound.values())
		.filter((round) => round.files.size > 0)
		.map((round) => ({
			index: round.index,
			seq: round.seq,
			time: round.time,
			prompt: round.prompt,
			added: round.added,
			removed: round.removed,
			lastSeq: round.lastSeq,
			files: Array.from(round.files.values()).sort((a, b) => b.lastSeq - a.lastSeq)
		}))
		.sort((a, b) => b.index - a.index);

	const fileList = Array.from(files.values()).sort((a, b) => b.lastSeq - a.lastSeq);

	let added = 0;
	let removed = 0;
	for (const file of fileList) {
		added += file.added;
		removed += file.removed;
	}

	return { rounds: roundList, files: fileList, added: added, removed: removed, total: fileList.length };
}

/** Selector for the standard `useChat` prop: the legacy node slice carrying tool results. */
function selectLegacyNodes(snapshot) {
	return snapshot && snapshot.legacy ? snapshot.legacy.nodes : null;
}

function computeSession(sessionId) {
	const nodes = nodesFor(sessionId);
	const key = nodes ? nodes.length + "@" + lastSeq(nodes) : "none@" + revision;
	const cached = memo.get(sessionId);
	if (cached && cached.key === key) return cached;

	const timeline = collectTimeline(nodes || []);
	const summary = summarise(timeline);
	const next = { key: key, resolved: !!nodes, timeline: timeline, rounds: summary.rounds, files: summary.files, added: summary.added, removed: summary.removed, total: summary.total };
	memo.set(sessionId, next);
	return next;
}

/** Round view of an arbitrary node list, for the live `useChat` path. */
function summariseNodes(nodes) {
	const timeline = collectTimeline(nodes || []);
	const summary = summarise(timeline);
	return { resolved: !!nodes, timeline: timeline, rounds: summary.rounds, files: summary.files, added: summary.added, removed: summary.removed, total: summary.total };
}

/** Every hunk of one file, oldest first, each tagged with its round. */
function fileHunksFrom(summary, path) {
	if (!summary || !path) return [];
	for (const file of summary.files) if (pathMatches(file.path, path)) return file.hunks;
	return [];
}

function sessionCwd(sessionId) {
	if (!sessions) return null;
	const state = snapshotValue(sessions.list);
	if (!state) return null;
	const byId = state.byId;
	if (byId && byId[sessionId]) {
		const row = byId[sessionId];
		return row.cwd || row.workspaceRoot || (row.session && row.session.cwd) || null;
	}
	const entries = state.sessions || state.items || state.list || (Array.isArray(state) ? state : null);
	if (!entries) return null;
	for (const entry of entries) {
		if (!entry) continue;
		const id = entry.id || entry.sessionId || (entry.session && entry.session.id);
		if (id !== sessionId) continue;
		return entry.cwd || entry.workspace || entry.workspaceRoot || (entry.session && entry.session.cwd) || null;
	}
	return null;
}

function activeSessionId() {
	if (!sessions) return null;
	const state = snapshotValue(sessions.list);
	if (!state || typeof state !== "object") return null;
	return state.current || state.activeId || state.activeSessionId || state.currentId || (state.active && state.active.id) || null;
}

/** Poll only while something is mounted and no live subscription exists. */
function ensurePolling() {
	if (pollTimer !== null || listeners.size === 0) return;
	pollTimer = setInterval(function () {
		let subscribed = false;
		for (const entry of bindings.values()) if (entry.unsubscribe) subscribed = true;
		if (!subscribed) bump();
	}, 2000);
}

function stopPolling() {
	if (pollTimer === null) return;
	clearInterval(pollTimer);
	pollTimer = null;
}

/**
 * Read a service without tripping a strict client context.
 *
 * The browser-side cordis context throws on reading a service the plugin did not
 * declare ("cannot get property X without inject"), so an undeclared read is a
 * boot failure, not an undefined value. Every access here is therefore guarded,
 * and the declarations in the module-level `inject` export are what make the
 * services legally readable in the first place.
 */
function readService(ctx, key) {
	try {
		const value = ctx[key];
		return value === undefined ? null : value;
	} catch (error) {
		return null;
	}
}

function bindServices(ctx) {
	if (!conversation) conversation = readService(ctx, "uiConversation") || readService(ctx, "conversation") || null;
	if (!sessions) sessions = readService(ctx, "sessions") || readService(ctx, "sessionController") || null;
	if (conversation) {
		const active = activeSessionId();
		if (active) {
			attachSession(active);
			computeSession(active);
		}
	}
	return !!(conversation && sessions);
}

function tryBind(ctx) {
	// Primary path: the services are declared, so this read is legal and binding is
	// synchronous — the tab type needs its hunks before any body ever renders.
	if (bindServices(ctx)) return;
	// Secondary path: a context that withholds the services from the root scope
	// hands them to the injected callback instead.
	if (typeof ctx.inject !== "function") return;
	try {
		ctx.inject(["uiConversation", "sessions"], function (scoped) {
			bindServices(scoped);
		});
	} catch (error) {
		/* a host without injectable services simply leaves the store unbound */
	}
}

/* ------------------------------------------------------------------ *
 * Full history
 *
 * The chat view only holds the page it has scrolled to: a freshly opened long
 * session keeps a few recent turns and offers "load earlier" for the rest. The
 * workbench reads that same node slice, so without help it would show only the
 * tail of the history.
 *
 * The binding's session object exposes `loadOlder()`, which is exactly what the
 * chat view calls when the user scrolls up. Paging it while the workbench is
 * open fills the slice in, one page at a time, so every round becomes visible —
 * no host half and no second copy of the log.
 * ------------------------------------------------------------------ */

const HISTORY_PAGE_CAP = 200;
const HISTORY_PAGE_DELAY = 40;
const backfills = new Map();

/** `hasMore` if the session exposes it; `undefined` when growth is the only signal. */
function historyHasMore(entry) {
	let session = null;
	try {
		session = entry ? entry.session : null;
	} catch (error) {
		session = null;
	}
	if (!session) return false;
	try {
		if (typeof session.hasMore === "boolean") return session.hasMore;
	} catch (error) {
		/* a store-backed flag may only be readable through the snapshot */
	}
	const snapshot = snapshotValue(session);
	if (snapshot && typeof snapshot.hasMore === "boolean") return snapshot.hasMore;
	return undefined;
}

function historyBusy(sessionId) {
	return !!sessionId && backfills.has(sessionId);
}

/**
 * Page the whole conversation into the node slice.
 *
 * Stops on `hasMore === false`, on two pages that add nothing (the slice stopped
 * growing, so paging further would loop), on a rejected call, and on the page
 * cap that keeps one absurd session from pinning the browser.
 */
function backfillHistory(sessionId) {
	if (!sessionId) return function () {};
	const running = backfills.get(sessionId);
	if (running) return running.stop;
	const entry = attachSession(sessionId);
	if (!entry) return function () {};
	let session = entry.session;
	if (!session) {
		// The Controller binding can materialize after the conversation binding did;
		// refresh once before giving up on paging.
		entry.session = sessionFor(sessionId);
		session = entry.session;
	}
	if (!session || typeof session.loadOlder !== "function") return function () {};

	const run = { pages: 0, idle: 0, timer: null, active: true, lastLength: (nodesFor(sessionId) || []).length };
	const stop = function () {
		if (!run.active) return;
		run.active = false;
		if (run.timer !== null) clearTimeout(run.timer);
		run.timer = null;
		backfills.delete(sessionId);
		bump();
	};
	run.stop = stop;

	function schedule() {
		if (!run.active) return;
		run.timer = setTimeout(step, HISTORY_PAGE_DELAY);
	}

	function step() {
		run.timer = null;
		if (!run.active) return;
		if (historyHasMore(entry) === false) return stop();
		if (run.pages >= HISTORY_PAGE_CAP) return stop();
		run.pages += 1;
		let result = null;
		try {
			result = session.loadOlder();
		} catch (error) {
			return stop();
		}
		if (result && typeof result.then === "function") {
			result.then(function () {
				if (run.active) settle();
			}, function () {
				stop();
			});
			return undefined;
		}
		settle();
		return undefined;
	}

	function settle() {
		const length = (nodesFor(sessionId) || []).length;
		run.idle = length > run.lastLength ? 0 : run.idle + 1;
		run.lastLength = length;
		if (run.idle >= 2) return stop();
		bump();
		return schedule();
	}

	backfills.set(sessionId, run);
	bump();
	schedule();
	return stop;
}

const WorkbenchStore = {
	subscribe(listener) {
		listeners.add(listener);
		ensurePolling();
		return function () {
			listeners.delete(listener);
			if (listeners.size === 0) stopPolling();
		};
	},
	getVersion() {
		return revision;
	},
	ready() {
		return !!conversation;
	},
	session(sessionId) {
		if (!sessionId) return summariseNodes(null);
		return computeSession(sessionId);
	},
	hunksFor(sessionId, path) {
		if (!sessionId || !path) return [];
		return fileHunksFrom(computeSession(sessionId), path);
	},
	hasChanges(sessionId, path) {
		if (!sessionId || !path) return false;
		const summary = computeSession(sessionId);
		for (const file of summary.files) if (pathMatches(file.path, path)) return true;
		return false;
	},
	rounds(sessionId) {
		return sessionId ? computeSession(sessionId).rounds : [];
	},
	cwd(sessionId) {
		return sessionCwd(sessionId);
	},
	backfill: backfillHistory,
	historyBusy: historyBusy,
	activeSessionId: activeSessionId
};
