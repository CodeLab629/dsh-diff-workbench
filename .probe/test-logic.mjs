/**
 * Logic self-test for dsh-diff-workbench: loads the client sources 10..50 (the
 * non-UI half) in one factory scope and exercises the round timeline and the
 * per-round diff model.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "src");
const files = ["10-util.js", "20-tokenizer.js", "30-diff.js", "40-reader.js", "50-store.js"];
const prelude = `
var module = { exports: {} };
const React = { createElement: function (type, props) { const kids = Array.prototype.slice.call(arguments, 2); return { type: type, props: props, kids: kids }; } };
const h = React.createElement;
const useState = function (v) { return [typeof v === "function" ? v() : v, function () {}]; };
const useEffect = function () {};
const useMemo = function (fn) { return fn(); };
const useRef = function (v) { return { current: v }; };
const useSyncExternalStore = function (sub, get) { return get(); };
`;
const epilogue = `
return { collectTimeline, summarise, summariseNodes, fileHunksFrom, buildRoundModel, collapseRows, changeBlocks, hunkStats, splitLines, linesOf, myersOps, reverseApply, partitionHunks, pathMatches, basenameOf, normPath, badgeOf, clockOf, COPY };
`;
const code = prelude + files.map((name) => readFileSync(join(dir, name), "utf8")).join("\n") + epilogue;
const api = new Function(code)();

let failures = 0;
function check(name, actual, expected) {
	const a = JSON.stringify(actual);
	const e = JSON.stringify(expected);
	if (a === e) {
		console.log("ok   " + name);
		return;
	}
	failures += 1;
	console.log("FAIL " + name + "\n  expected " + e + "\n  actual   " + a);
}

function userNode(seq, text) {
	return { kind: "user", seq: seq, time: 1000 + seq, content: [{ type: "text", text: text }] };
}
function toolNode(seq, path, oldText, newText) {
	return { kind: "tool-result", seq: seq, time: 2000 + seq, name: "edit", isError: false, meta: { diffs: [{ path: path, oldText: oldText, newText: newText }] } };
}

const lf = (text) => text.replace(/\r\n/g, "\n");
const linesOfLf = (text) => api.linesOf(lf(text));

const v1 = "def area(r):\r\n    return 3.14 * r * r\r\n";
const v2 = "def area(r):\r\n    return math.pi * r * r\r\n";
const v3 = v2 + "\r\ndef main():\r\n    print(area(2))\r\n";

const nodes = [
	userNode(1, "帮我写一个面积函数"),
	toolNode(3, "src/geo.py", null, v1),
	userNode(5, "换成 math.pi"),
	toolNode(7, "src/geo.py", v1, v2),
	userNode(9, "加一个 main"),
	toolNode(11, "src/geo.py", v2, v3)
];

const timeline = api.collectTimeline(nodes);
check("rounds opened per user message", timeline.rounds.map((r) => r.index), [1, 2, 3]);
check("round prompts", timeline.rounds.map((r) => r.prompt), ["帮我写一个面积函数", "换成 math.pi", "加一个 main"]);
check("hunks tagged with their round", timeline.hunks.map((h) => h.round), [1, 2, 3]);

const summary = api.summarise(timeline);
check("summary rounds newest first", summary.rounds.map((r) => r.index), [3, 2, 1]);
// create 2 lines (+2), swap one line (+1/-1), append 3 lines (+3)
check("summary totals", [summary.added, summary.removed, summary.total], [6, 1, 1]);
check("file rounds", summary.files[0].rounds, [1, 2, 3]);

const hunks = api.fileHunksFrom(summary, "src/geo.py");
check("file hunks oldest first", hunks.map((h) => h.round), [1, 2, 3]);

// Round 1 created the file: before is empty, after is v1.
const r1 = api.buildRoundModel(v3, hunks, 1, "py");
check("round1 before lines", r1.beforeLines, []);
check("round1 after lines", r1.afterLines, linesOfLf(v1));
check("round1 added/removed", [r1.added, r1.removed], [2, 0]);
check("round1 not degraded", [r1.degraded, r1.unresolved], [false, 0]);

// Round 2 is the single-line replacement inside the function.
const r2 = api.buildRoundModel(v3, hunks, 2, "py");
check("round2 before", r2.beforeLines, linesOfLf(v1));
check("round2 after", r2.afterLines, linesOfLf(v2));
check("round2 added/removed", [r2.added, r2.removed], [1, 1]);
check("round2 rows", r2.rows.map((row) => row.kind), ["ctx", "del", "add"]);

// Round 3 only appends the main function.
const r3 = api.buildRoundModel(v3, hunks, 3, "py");
check("round3 before", r3.beforeLines, linesOfLf(v2));
check("round3 after", r3.afterLines, linesOfLf(v3));
check("round3 added", r3.added, 3);
check("round3 removed", r3.removed, 0);

// The merged view (target null) reproduces creation -> final.
const all = api.buildRoundModel(v3, hunks, null, "py");
check("merged before empty", all.beforeLines, []);
check("merged after final", all.afterLines, linesOfLf(v3));

// A file the conversation never touched outside these hunks: unchanged run collapses.
const gapRows = api.collapseRows(all.rows, 0, 2, null);
check("no collapse when nothing is unchanged", gapRows.filter((row) => row.kind === "gap").length, 0);

const longRows = [];
for (let i = 0; i < 30; i += 1) longRows.push({ kind: "ctx", oldNo: i + 1, newNo: i + 1 });
longRows.push({ kind: "add", oldNo: null, newNo: 31 });
for (let i = 0; i < 30; i += 1) longRows.push({ kind: "ctx", oldNo: 100 + i, newNo: 32 + i });
const collapsed = api.collapseRows(longRows, 1, 3, null);
check("collapses both unchanged runs", collapsed.filter((row) => row.kind === "gap").map((row) => row.hidden), [29, 29]);
check("change block index", api.changeBlocks(collapsed), [collapsed.findIndex((row) => row.kind === "add")]);

// Path matching between absolute and workspace-relative hunks.
check("absolute vs relative path", api.pathMatches("src/geo.py", "E:\\proj\\src\\geo.py"), true);
check("basename", api.basenameOf("E:\\proj\\src\\geo.py"), "geo.py");
check("badge for cpp", api.badgeOf("main.cpp"), "C++");
check("badge for py", api.badgeOf("tools/x.py"), "Python");

// A hunk that no longer exists in the current file must degrade, not throw.
const stale = [{ path: "a.py", oldText: "one\n", newText: "gone\n", seq: 1, round: 1 }];
const stale1 = api.buildRoundModel("totally different\n", stale, 1, "py");
check("stale hunk degrades", stale1.degraded, true);

// A settled call may arrive wrapped: the result hides in the call node's `root`.
const wrapped = [
	userNode(1, "写一个文件"),
	{ kind: "tool-call", seq: 3, time: 2003, root: { kind: "tool-result", seq: 3, time: 2003, name: "write", isError: false, meta: { diffs: [{ path: "a.cpp", oldText: null, newText: "int main() {}\n" }] } } }
];
const wrappedTimeline = api.collectTimeline(wrapped);
check("wrapped result is unwrapped", wrappedTimeline.hunks.map((h) => h.path), ["a.cpp"]);
check("wrapped hunk round", wrappedTimeline.hunks[0].round, 1);

// Sub-calls at the same node must not be visited twice.
const dup = { kind: "tool-result", seq: 3, name: "write", isError: false, meta: { diffs: [{ path: "b.cpp", oldText: null, newText: "x\n" }] }, subCalls: [] };
const dupNodes = [userNode(1, "x"), { kind: "tool-call", seq: 3, root: dup, subCalls: [dup] }];
check("no double counting", api.collectTimeline(dupNodes).hunks.length, 1);

// Scattered edits: three changes spread over a 7 000 line file leave no common
// head or tail to peel, so the diff must fall back to anchor lines instead of
// claiming the whole file was replaced.
const bigLines = [];
for (let i = 0; i < 7000; i += 1) bigLines.push("line " + i + " of the source file");
const scatteredBefore = bigLines.slice();
const scatteredAfter = bigLines.slice();
scatteredAfter[3] = "#include <QElapsedTimer>";
scatteredAfter.splice(3500, 2, "replaced a", "replaced b", "replaced c");
scatteredAfter.splice(6980, 0, "inserted one", "inserted two");
const scatteredModel = api.buildRoundModel(scatteredAfter.join("\n") + "\n", [
	{ path: "big.cpp", oldText: bigLines[0] + "\n" + bigLines[1] + "\n" + bigLines[2] + "\n" + bigLines[3] + "\n", newText: bigLines[0] + "\n" + bigLines[1] + "\n" + bigLines[2] + "\n#include <QElapsedTimer>\n", seq: 10, round: 1 },
	{ path: "big.cpp", oldText: "", newText: "", seq: 11, round: 1 }
], null, "cpp");
check("scattered edits stay small", scatteredModel.added + scatteredModel.removed < 20, true);

// The engine itself, without any hunk bookkeeping: a 7 000 line array with
// three far apart edits must not explode into a full replacement.
const rawOps = api.myersOps(scatteredBefore, scatteredAfter);
const rawAdded = rawOps.filter((op) => op.kind === "add").length;
const rawRemoved = rawOps.filter((op) => op.kind === "del").length;
check("scattered myers added", rawAdded, 6);
check("scattered myers removed", rawRemoved, 3);

// Everything different, but one unique line shared on each side: the anchor
// keeps the replacement local to the region around it.
const anchorsA = [];
const anchorsB = [];
for (let i = 0; i < 400; i += 1) anchorsA.push("a" + i + "-" + (i % 3));
for (let i = 0; i < 400; i += 1) anchorsB.push("b" + i + "-" + (i % 3));
anchorsA[200] = "unique anchor";
anchorsB[220] = "unique anchor";
const anchorOps = api.myersOps(anchorsA, anchorsB);
const anchorCtx = anchorOps.filter((op) => op.kind === "ctx");
check("anchor line reused", anchorCtx.length >= 1, true);
check("anchor keeps alignment", anchorCtx.every((op) => anchorsA[op.oldIndex] === anchorsB[op.newIndex]), true);

// Copy dictionaries must stay key-aligned so the runtime namespace is complete.
check("copy key parity", Object.keys(api.COPY.zh).sort(), Object.keys(api.COPY.en).sort());

console.log(failures === 0 ? "\nall checks passed" : "\n" + failures + " check(s) failed");
process.exit(failures === 0 ? 0 : 1);
