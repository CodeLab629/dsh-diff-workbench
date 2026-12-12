
		/* ==================== src/00-head.js ==================== */
/**
 * dsh-diff-workbench — browser half.
 *
 * Lazy-CJS bundle for the DSH client module loader. Evaluating this file only
 * registers a factory; the body below runs when the shell materializes the
 * plugin. Only platform seed words may be required — every other dependency in
 * this bundle is hand-written.
 *
 * The loader id is the PACKAGE NAME (every shipped bundle does the same): the
 * shell's module table keys factories by the id carried in window.__DSH_BOOT__,
 * so a mismatch would make the plugin unresolvable. scripts/build.mjs
 * substitutes it from package.json so a rename can never drift.
 */
window.__ModuleLoader__.load({
	id: "dsh-diff-workbench",
	factory: (require) => {
		var module = { exports: {} };
		const React = require("react");
		const h = React.createElement;
		const useState = React.useState;
		const useEffect = React.useEffect;
		const useMemo = React.useMemo;
		const useRef = React.useRef;
		const useSyncExternalStore = React.useSyncExternalStore;

		/* ==================== src/10-util.js ==================== */
/* ------------------------------------------------------------------ *
 * Identity, addresses, paths, copy.
 * ------------------------------------------------------------------ */

const NS = "dshDiffWorkbench";
const TAB_ID = "dsh-diff-workbench:changes";
const TAB_KIND = "diff-workbench";
const SCHEME = "dsh-diff-workbench://rounds";
const STYLE_ID = "dsh-diff-workbench-style";

const COPY = {
	zh: {
		workbench: "代码改动工作台",
		workbenchTitle: "改动工作台",
		workbenchGuide: "按轮次查看每次改动的红绿 + / − 差异",
		rounds: "轮次历史",
		round: "轮",
		roundZero: "开始前",
		allChanges: "全部改动",
		mergedTitle: "本会话全部改动",
		noRounds: "本会话还没有代码改动。",
		noRoundsHint: "用 write / edit 修改过的文件会按轮次出现在这里：点一轮看该轮的改动，再点文件即可查看红绿 + / − 差异。",
		noSession: "找不到会话上下文，无法计算改动。",
		loadingOlder: "正在加载更早的会话记录…",
		loading: "正在读取文件…",
		readFailed: "读取文件失败",
		back: "返回",
		backRounds: "返回轮次",
		backFiles: "返回文件",
		changesOnly: "只看改动",
		wholeFile: "整个文件",
		refresh: "重新读取",
		added: "新增",
		removed: "删除",
		addedShort: "增",
		removedShort: "删",
		prevChange: "上一处",
		nextChange: "下一处",
		changeCount: "处改动",
		noChanges: "这一轮没有改动这个文件。",
		truncated: "文件较大，仅显示前 20000 行。",
		partial: "部分改动未能在当前文件中重新定位（文件被后续轮次改过），已按可定位部分渲染。",
		hunkView: "文件被后续改动覆盖，这里按记录下来的差异片段显示；行号不可靠时留空。",
		collapsed: "行未改动",
		expand: "展开",
		collapse: "收起",
		before: "改前",
		after: "改后",
		promptUnknown: "（无提示词）",
		roundNote: "行号取该轮次结束时的文件状态。",
		filesChanged: "个文件",
		openHint: "点击查看 + / − 差异",
		emptyRound: "这一轮没有留下可展示的改动。"
	},
	en: {
		workbench: "Change workbench",
		workbenchTitle: "Workbench",
		workbenchGuide: "Per-round red/green + / − diffs of every code change",
		rounds: "Round history",
		round: "round",
		roundZero: "before start",
		allChanges: "All changes",
		mergedTitle: "Every change in this session",
		noRounds: "This conversation has not changed any code yet.",
		noRoundsHint: "Files touched by write / edit appear here per round: open a round for its changes, then a file for the red/green + / − diff.",
		noSession: "No session context available, so changes cannot be computed.",
		loadingOlder: "Loading earlier history…",
		loading: "Reading file…",
		readFailed: "Failed to read the file",
		back: "Back",
		backRounds: "Back to rounds",
		backFiles: "Back to files",
		changesOnly: "Changes only",
		wholeFile: "Whole file",
		refresh: "Re-read",
		added: "added",
		removed: "removed",
		addedShort: "add",
		removedShort: "del",
		prevChange: "Previous change",
		nextChange: "Next change",
		changeCount: "changes",
		noChanges: "This round did not change this file.",
		truncated: "Large file: showing the first 20000 lines.",
		partial: "Some changes could not be re-located in the current file (later rounds edited it); the locatable ones are shown.",
		hunkView: "The file moved on since this round, so the recorded diff fragments are shown; line numbers stay blank when unknown.",
		collapsed: "unchanged lines",
		expand: "Expand",
		collapse: "Collapse",
		before: "before",
		after: "after",
		promptUnknown: "(no prompt text)",
		roundNote: "Line numbers reflect the file at the end of this round.",
		filesChanged: "files",
		openHint: "Open the + / − diff",
		emptyRound: "This round left no displayable change."
	}
};

/** Prefer the slot-provided translator, fall back to the built-in copy. */
function L(t, key, fallback) {
	if (typeof t === "function") {
		try {
			const value = t(key);
			if (value && value !== key) return value;
		} catch (error) {
			/* a missing dictionary entry must never break a render */
		}
	}
	return fallback;
}

function languageIsZh() {
	try {
		const lang = (document.documentElement.getAttribute("lang") || navigator.language || "").toLowerCase();
		return lang.indexOf("zh") === 0;
	} catch (error) {
		return false;
	}
}

/**
 * Namespace-bound translate captured in apply.
 *
 * The slot runtime only hands a body a `t` for namespaces its own type map
 * knows, and a third-party namespace cannot join that map at runtime, so bodies
 * prefer the prop and fall back to this binding (stable per namespace, per the
 * locale service's contract).
 */
let boundT = null;

function bindCopy(ctx) {
	try {
		if (ctx && ctx.locale && typeof ctx.locale.bind === "function") boundT = ctx.locale.bind(NS);
	} catch (error) {
		boundT = null;
	}
	return boundT;
}

function translateOf(props) {
	if (props && typeof props.t === "function") return props.t;
	return boundT;
}

/**
 * Copy helper that never returns a key: `t()` first, built-in dictionary next.
 * `label("workbench")` is shorter than `L(t, "workbench", COPY.zh.workbench)` at
 * every call site, and the dictionary is chosen once from the document language.
 */
function makeLabels(t) {
	const dict = languageIsZh() ? COPY.zh : COPY.en;
	return function label(key) {
		return L(t, key, dict[key] !== undefined ? dict[key] : key);
	};
}

/* ------------------------------------------------------------------ *
 * Addresses
 * ------------------------------------------------------------------ */

/** The address this tab opens with; the active session arrives as a prop. */
function workbenchAddress() {
	return SCHEME;
}

function isWorkbenchAddress(address) {
	return typeof address === "string" && address.indexOf("dsh-diff-workbench://") === 0;
}

/* ------------------------------------------------------------------ *
 * Paths
 * ------------------------------------------------------------------ */

function normPath(value) {
	return String(value == null ? "" : value)
		.replace(/\\/g, "/")
		.replace(/\.\//g, "")
		.replace(/\/{2,}/g, "/");
}

/** Hunk paths may be absolute while a session-relative path is not. */
function pathMatches(hunkPath, other) {
	const a = normPath(hunkPath);
	const b = normPath(other);
	if (!a || !b) return false;
	if (a === b) return true;
	if (a.endsWith("/" + b)) return true;
	if (b.endsWith("/" + a)) return true;
	return false;
}

function basenameOf(value) {
	const path = normPath(value);
	const index = path.lastIndexOf("/");
	return index === -1 ? path : path.slice(index + 1);
}

function dirnameOf(value) {
	const path = normPath(value);
	const index = path.lastIndexOf("/");
	return index <= 0 ? "" : path.slice(0, index);
}

/** Absolute hunk paths become workspace-relative when the session cwd is known. */
function toAddressPath(path, cwd) {
	const value = String(path || "");
	if (!cwd) return value;
	const root = normPath(cwd).replace(/\/$/, "");
	const target = normPath(value);
	if (target === root) return "";
	if (target.startsWith(root + "/")) return target.slice(root.length + 1);
	return value;
}

function extensionOf(path) {
	const name = basenameOf(path).toLowerCase();
	const dot = name.lastIndexOf(".");
	return dot <= 0 || dot === name.length - 1 ? "" : name.slice(dot + 1);
}

/** Short language badge shown next to a file name (Qt code is C++). */
function badgeOf(path) {
	const ext = extensionOf(path);
	const table = {
		cpp: "C++",
		cxx: "C++",
		cc: "C++",
		hpp: "C++",
		hxx: "C++",
		h: "C/C++",
		c: "C",
		m: "ObjC",
		mm: "ObjC++",
		py: "Python",
		pyi: "Python",
		pyw: "Python",
		pro: "qmake",
		pri: "qmake",
		qml: "QML",
		ui: "Qt UI",
		qrc: "Qt RC",
		cmake: "CMake",
		js: "JS",
		ts: "TS",
		json: "JSON",
		md: "MD",
		sh: "Shell",
		yml: "YAML",
		yaml: "YAML"
	};
	if (table[ext]) return table[ext];
	if (basenameOf(path).toLowerCase() === "cmakelists.txt") return "CMake";
	return ext ? ext.toUpperCase() : "TXT";
}

function clockOf(time) {
	if (typeof time !== "number" || !isFinite(time) || time <= 0) return "";
	try {
		const date = new Date(time);
		if (isNaN(date.getTime())) return "";
		const pad = (value) => (value < 10 ? "0" + value : String(value));
		return pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
	} catch (error) {
		return "";
	}
}

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

/**
 * Styles. Colours come from the theme plugin's own alias tokens — there are no
 * diff-specific tokens, so the row tints derive from the success/error primaries
 * and stay alpha-based to read on either theme.
 */
const CSS = [
	".dw-root{display:flex;flex-direction:column;height:100%;min-height:0;font:var(--dsw-font-xs-13,12px/18px inherit);color:var(--dsw-alias-label-primary,inherit)}",
	".dw-head{display:flex;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));flex-wrap:wrap;min-height:32px}",
	".dw-crumb{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,inherit);font:inherit;cursor:pointer;padding:1px 4px;border-radius:5px;max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
	".dw-crumb:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}",
	".dw-crumb[data-current=true]{color:var(--dsw-alias-label-primary,inherit);cursor:default;font-weight:600}",
	".dw-crumb[data-current=true]:hover{background:transparent}",
	".dw-sep{color:var(--dsw-alias-label-tertiary,#81858c)}",
	".dw-stat{font:var(--dsw-font-markdown-code-block,11px/19px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);white-space:nowrap}",
	".dw-add-text{color:var(--dsw-alias-state-success-primary,#22c55e)}",
	".dw-del-text{color:var(--dsw-alias-state-error-primary,#ec1313)}",
	".dw-spacer{flex:1 1 auto}",
	".dw-btn{appearance:none;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));background:transparent;color:var(--dsw-alias-label-secondary,inherit);border-radius:6px;padding:2px 8px;font:var(--dsw-font-xs-13,12px/18px inherit);cursor:pointer;line-height:18px;white-space:nowrap}",
	".dw-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}",
	".dw-btn[data-on=true]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,inherit)}",
	".dw-btn:disabled{opacity:.45;cursor:default}",
	".dw-btn:disabled:hover{background:transparent;color:var(--dsw-alias-label-secondary,inherit)}",
	".dw-body{flex:1 1 auto;overflow:auto;min-height:0;padding:4px 0 28px;background:var(--dsw-alias-markdown-code-block,transparent)}",
	".dw-rows{padding:2px 0}",
	".dw-row{display:flex;align-items:flex-start;font:var(--dsw-font-markdown-code-block,11px/19px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);white-space:pre;tab-size:4}",
	".dw-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}",
	".dw-no{flex:0 0 auto;width:38px;text-align:right;padding-right:6px;color:var(--dsw-alias-label-tertiary,#81858c);user-select:none;font-variant-numeric:tabular-nums;font-size:10px;line-height:19px}",
	".dw-no[data-side=old]{opacity:.8}",
	".dw-mark{flex:0 0 auto;width:12px;text-align:center;user-select:none;font-weight:600}",
	".dw-code{flex:1 1 auto;padding-right:14px;overflow-x:visible}",
	".dw-add{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#22c55e) 15%,transparent)}",
	".dw-add .dw-mark{color:var(--dsw-alias-state-success-primary,#22c55e)}",
	".dw-del{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ec1313) 15%,transparent)}",
	".dw-del .dw-mark{color:var(--dsw-alias-state-error-primary,#ec1313)}",
	".dw-del .dw-code{opacity:.85}",
	".dw-mod-add{box-shadow:inset 2px 0 0 var(--dsw-alias-state-success-primary,#22c55e)}",
	".dw-mod-del{box-shadow:inset 2px 0 0 var(--dsw-alias-state-error-primary,#ec1313)}",
	".dw-gap{display:flex;align-items:center;gap:8px;padding:2px 10px;color:var(--dsw-alias-label-tertiary,#81858c);font:var(--dsw-font-xs-13,12px/18px inherit);background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}",
	".dw-gap-btn{appearance:none;border:0;background:transparent;color:inherit;cursor:pointer;text-decoration:underline;font:inherit;padding:0}",
	".dw-note{padding:5px 10px;color:var(--dsw-alias-label-tertiary,#81858c);font:var(--dsw-font-xs-13,12px/18px inherit);border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.12))}",
	".dw-error{margin:10px;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#ec1313) 14%,transparent);color:var(--dsw-alias-label-primary,inherit);font-size:12px;white-space:pre-wrap}",
	".dw-list{display:flex;flex-direction:column;gap:6px;padding:8px}",
	".dw-round{display:flex;flex-direction:column;gap:4px;padding:8px 9px;border-radius:9px;cursor:pointer;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.16));background:var(--dsw-alias-bg-l1,transparent)}",
	".dw-round:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));border-color:var(--dsw-alias-border-l2,rgba(127,127,127,.3))}",
	".dw-round-top{display:flex;align-items:center;gap:6px;min-width:0}",
	".dw-badge{flex:0 0 auto;font:var(--dsw-font-markdown-code-block,10px/16px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);padding:0 5px;border-radius:5px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.16));color:var(--dsw-alias-label-secondary,inherit);white-space:nowrap}",
	".dw-badge[data-accent=true]{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#4c8dff) 18%,transparent);color:var(--dsw-alias-label-primary,inherit)}",
	".dw-time{color:var(--dsw-alias-label-tertiary,#81858c);font:var(--dsw-font-markdown-code-block,10px/16px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);white-space:nowrap}",
	".dw-prompt{color:var(--dsw-alias-label-primary,inherit);font-size:12px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}",
	".dw-chips{display:flex;flex-wrap:wrap;gap:4px 6px}",
	".dw-chip{font:var(--dsw-font-markdown-code-block,10px/16px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);color:var(--dsw-alias-label-secondary,inherit);background:var(--dsw-alias-markdown-code-block,rgba(127,127,127,.08));border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.14));border-radius:5px;padding:0 5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
	".dw-item{display:flex;align-items:center;gap:7px;padding:7px 9px;border-radius:8px;cursor:pointer;border:1px solid transparent;min-width:0}",
	".dw-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));border-color:var(--dsw-alias-border-l2,rgba(127,127,127,.2))}",
	".dw-item-main{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto}",
	".dw-item-top{display:flex;align-items:center;gap:6px;min-width:0}",
	".dw-item-name{font:var(--dsw-font-markdown-code-block,11px/19px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);color:var(--dsw-alias-label-primary,inherit);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
	".dw-item-dir{color:var(--dsw-alias-label-tertiary,#81858c);font:var(--dsw-font-markdown-code-block,10px/16px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
	".dw-empty{padding:16px 14px;color:var(--dsw-alias-label-tertiary,#81858c);font-size:12px;line-height:1.7}",
	".dw-bar{display:flex;align-items:center;gap:6px;padding:5px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.12));flex-wrap:wrap}",
	".dw-pager{font:var(--dsw-font-markdown-code-block,10px/16px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);color:var(--dsw-alias-label-tertiary,#81858c);white-space:nowrap}"
].join("\n");

function ensureStyle(doc) {
	if (!doc || !doc.head || doc.getElementById(STYLE_ID)) return;
	const style = doc.createElement("style");
	style.id = STYLE_ID;
	style.textContent = CSS;
	doc.head.appendChild(style);
}

function useStyleOnce() {
	useEffect(() => {
		ensureStyle(document);
	}, []);
}

		/* ==================== src/20-tokenizer.js ==================== */
/* ------------------------------------------------------------------ *
 * Syntax colouring.
 *
 * The shipped code viewer reaches shiki only through the primitives'
 * CodeBlock, which exposes no per-line decoration and no tokenizer, so this
 * bundle carries its own scanner. Token types map onto the theme's own
 * --shiki-token-* custom properties, which keeps the palette identical to the
 * rest of the GUI.
 * ------------------------------------------------------------------ */

/**
 * The shell's highlighter is configured with `variablePrefix: "--shiki-"` and
 * its theme plugin defines these ten properties, so referencing them keeps this
 * viewer's palette identical to every other code surface. The literal fallbacks
 * are the theme plugin's own light values, used only if it is absent.
 */
const TOKEN_COLOR = {
	comment: "var(--shiki-token-comment, #868e96)",
	string: "var(--shiki-token-string, #2f9e44)",
	stringExpr: "var(--shiki-token-string-expression, #2b8a3e)",
	keyword: "var(--shiki-token-keyword, #d6336c)",
	constant: "var(--shiki-token-constant, #1c7ed6)",
	func: "var(--shiki-token-function, #6741d9)",
	param: "var(--shiki-token-parameter, #e8590c)",
	punct: "var(--shiki-token-punctuation, #495057)",
	link: "var(--shiki-token-link, #1971c2)"
};

const EXT_LANG = {
	dart: "dart",
	js: "js",
	mjs: "js",
	cjs: "js",
	jsx: "js",
	ts: "js",
	tsx: "js",
	mts: "js",
	cts: "js",
	vue: "markup",
	svelte: "markup",
	json: "json",
	jsonc: "json",
	yaml: "yaml",
	yml: "yaml",
	toml: "yaml",
	ini: "yaml",
	properties: "yaml",
	lock: "yaml",
	py: "py",
	pyi: "py",
	rb: "py",
	sh: "sh",
	bash: "sh",
	zsh: "sh",
	fish: "sh",
	env: "sh",
	css: "css",
	scss: "css",
	less: "css",
	html: "markup",
	htm: "markup",
	xml: "markup",
	svg: "markup",
	md: "md",
	markdown: "md",
	mdx: "md",
	sql: "sql",
	java: "java",
	kt: "java",
	kts: "java",
	gradle: "java",
	swift: "java",
	scala: "java",
	go: "go",
	rs: "rust",
	php: "php",
	c: "c",
	h: "c",
	cc: "c",
	cpp: "c",
	cxx: "c",
	hpp: "c",
	m: "c",
	mm: "c",
	cs: "java"
};

function languageOf(path) {
	const name = basenameOf(path).toLowerCase();
	if (name === "dockerfile" || name === "makefile" || name === ".env" || name.indexOf(".env.") === 0) return "sh";
	if (name === "cmakelists.txt") return "sh";
	const dot = name.lastIndexOf(".");
	if (dot <= 0 || dot === name.length - 1) return "plain";
	return EXT_LANG[name.slice(dot + 1)] || "plain";
}

const KEYWORDS = {
	dart: "abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory final finally for get hide if implements import in interface is late library mixin new on operator part required rethrow return set show static super switch sync this throw true false null try typedef var void while with yield",
	js: "as async await break case catch class const continue debugger default delete do else enum export extends finally for from function get if implements import in instanceof interface let new of package private protected public return set static super switch this throw try typeof var void while with yield satisfies keyof readonly declare type namespace abstract true false null undefined",
	py: "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case True False None self",
	sh: "case do done elif else esac fi for function if in local return select then until while export source alias echo cd set unset readonly declare true false",
	java: "abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var val fun object when suspend override open data sealed companion in is as true false null",
	go: "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil",
	rust: "as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self static struct super trait true type unsafe use where while",
	php: "abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list namespace new or print private protected public require require_once return static switch throw trait try unset use var while xor yield true false null",
	sql: "select from where insert into values update set delete create table alter drop join left right inner outer on group by order having limit offset union all as and or not null is in like between distinct count sum avg min max case when then else end primary key foreign references index true false",
	css: "important media supports keyframes import charset font-face from to and not only true false inherit initial unset revert transparent currentColor",
	markup: "true false null",
	yaml: "true false null yes no on off",
	json: "true false null",
	md: "",
	plain: ""
};

const WORD_RE = /[A-Za-z_$][A-Za-z0-9_$]*/y;
const PUNCT_RE = /[{}()[\];,.:?!<>=+\-*\/%&|^~@#]+/y;
const NUMBER_RE = /0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?/y;

function setOf(words) {
	const out = new Set();
	for (const word of String(words).split(/\s+/)) if (word) out.add(word);
	return out;
}

const KEYWORD_SETS = {};
for (const key of Object.keys(KEYWORDS)) KEYWORD_SETS[key] = setOf(KEYWORDS[key]);

function followedByParen(text, index) {
	let i = index;
	while (i < text.length && (text[i] === " " || text[i] === "\t")) i += 1;
	return text[i] === "(";
}

function buildRules(lang) {
	const rules = [];
	const lineComments = { dart: ["///", "//"], js: ["//"], py: ["#"], sh: ["#"], java: ["//"], go: ["//"], rust: ["//"], php: ["//", "#"], sql: ["--"], css: [], markup: [], yaml: ["#"], json: [], md: [], c: ["//"], plain: [] }[lang] || [];
	for (const prefix of lineComments) {
		rules.push({ type: "comment", re: new RegExp(prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[^\\n]*", "y") });
	}
	const blockComment = ["dart", "js", "java", "go", "rust", "php", "sql", "css", "c"].indexOf(lang) !== -1;
	if (blockComment) rules.push({ type: "comment", re: /\/\*[\s\S]*?(?:\*\/|$)/y });

	if (lang === "markup") {
		rules.push({ type: "comment", re: /<!--[\s\S]*?(?:-->|$)/y });
		rules.push({ type: "keyword", re: /<\/?[A-Za-z][A-Za-z0-9:._-]*|\/?>/y });
		rules.push({ type: "string", re: /"[^"]*"|'[^']*'/y });
		rules.push({ type: "func", re: /[A-Za-z_:][A-Za-z0-9:._-]*(?=\s*=)/y });
		rules.push({ type: "punct", re: /=/y });
		return rules;
	}

	if (lang === "md") {
		rules.push({ type: "keyword", re: /^#{1,6}[^\n]*/my });
		rules.push({ type: "comment", re: /^\s*```[^\n]*/my });
		rules.push({ type: "string", re: /`[^`\n]*`/y });
		rules.push({ type: "link", re: /\[[^\]\n]*\]\([^)\n]*\)/y });
		rules.push({ type: "keyword", re: /^\s*[-*+]\s|^\s*\d+\.\s/my });
		rules.push({ type: "constant", re: /\*\*[^*\n]+\*\*|__[^_\n]+__/y });
		rules.push({ type: "string", re: /\*[^*\n]+\*|_[^_\n]+_/y });
		return rules;
	}

	if (lang === "yaml") {
		rules.push({ type: "func", re: /[A-Za-z_][A-Za-z0-9_.-]*(?=\s*:)/y });
		rules.push({ type: "string", re: /"[^"\n]*"|'[^'\n]*'/y });
		rules.push({ type: "constant", re: /[&*][A-Za-z0-9_-]+/y });
		rules.push({ type: "keyword", re: /^[ \t]*-[ \t]/my });
		rules.push({ type: "keyword", re: /[|>][-+]?\d*/y });
		rules.push({ type: "constant", re: NUMBER_RE });
		rules.push({ type: "punct", re: /[:,\-{}[\]]/y });
		return rules;
	}

	if (lang === "css") {
		rules.push({ type: "keyword", re: /@[A-Za-z-]+/y });
		rules.push({ type: "string", re: /"[^"\n]*"|'[^'\n]*'/y });
		rules.push({ type: "constant", re: /#[0-9a-fA-F]{3,8}\b/y });
		rules.push({ type: "func", re: /[A-Za-z-]+(?=\s*\()/y });
		rules.push({ type: "param", re: /[A-Za-z-]+(?=\s*:)/y });
		rules.push({ type: "constant", re: /-?\d*\.?\d+(?:px|em|rem|%|vh|vw|vmin|vmax|s|ms|deg|fr|ch|ex|pt|cm|mm|in)?/y });
		rules.push({ type: "punct", re: PUNCT_RE });
		rules.push({ type: "word", re: WORD_RE });
		return rules;
	}

	if (lang === "sh") {
		rules.push({ type: "string", re: /'[^']*'/y });
		rules.push({ type: "string", re: /"(?:\\.|[^"\\])*"/y });
		rules.push({ type: "param", re: /\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*|\$[0-9@*#?$!-]/y });
		rules.push({ type: "constant", re: NUMBER_RE });
		rules.push({ type: "punct", re: PUNCT_RE });
		rules.push({ type: "word", re: WORD_RE });
		return rules;
	}

	if (lang === "c") rules.push({ type: "keyword", re: /^[ \t]*#[ \t]*[A-Za-z]+/my });

	if (lang === "py" || lang === "php") rules.push({ type: "func", re: /@[A-Za-z_][A-Za-z0-9_.]*/y });

	// Strings. Triple-quoted forms come first so the scanner never splits them.
	const triple = lang === "py" || lang === "dart";
	if (triple) rules.push({ type: "string", re: /[rRbB]?('''[\s\S]*?(?:'''|$)|"""[\s\S]*?(?:"""|$))/y });
	rules.push({ type: "string", re: /(?:[rRbB]|@)?("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/y });
	if (lang === "js") rules.push({ type: "string", re: /`(?:\\[\s\S]|[^`\\])*`/y });
	if (lang === "dart") rules.push({ type: "stringExpr", re: /\$[A-Za-z_][A-Za-z0-9_.]*|\$\{[^}]*\}/y });

	rules.push({ type: "constant", re: NUMBER_RE });
	rules.push({ type: "punct", re: PUNCT_RE });
	rules.push({ type: "word", re: WORD_RE });
	return rules;
}

const RULES_BY_LANG = {};

function rulesFor(lang) {
	if (!RULES_BY_LANG[lang]) RULES_BY_LANG[lang] = buildRules(lang);
	return RULES_BY_LANG[lang];
}

/**
 * Tokenize a whole document in one pass. Scanning the whole text (rather than
 * line by line) is what lets multi-line comments, triple-quoted strings, and
 * fenced markdown blocks colour correctly.
 * @returns absolute-offset tokens, in document order.
 */
function tokenize(text, lang) {
	const family = lang || "plain";
	const keywords = KEYWORD_SETS[family] || KEYWORD_SETS.plain;
	if (family === "plain" || !text) return [];
	const rules = rulesFor(family);
	const tokens = [];
	const length = text.length;
	let index = 0;
	while (index < length) {
		let matched = false;
		for (const rule of rules) {
			rule.re.lastIndex = index;
			const match = rule.re.exec(text);
			if (!match || match[0].length === 0) continue;
			const value = match[0];
			let type = rule.type;
			if (type === "word") {
				if (keywords.has(value)) type = "keyword";
				else if (followedByParen(text, index + value.length)) type = "func";
				else type = null;
			}
			if (type) tokens.push({ start: index, end: index + value.length, type: type });
			index += value.length;
			matched = true;
			break;
		}
		if (!matched) index += 1;
	}
	return tokens;
}

function lineRanges(text) {
	const ranges = [];
	let start = 0;
	for (let i = 0; i < text.length; i += 1) {
		if (text[i] === "\n") {
			ranges.push({ start: start, end: i });
			start = i + 1;
		}
	}
	// A trailing newline terminates the last line instead of opening an empty one,
	// which is what splitLines() counts too: the two line models must agree
	// because rows are indexed by line numbers from both.
	if (start < text.length || text.length === 0) ranges.push({ start: start, end: text.length });
	return ranges;
}

/** Split the document into per-line colour segments. */
function lineSegments(text, lang) {
	const ranges = lineRanges(text);
	const tokens = tokenize(text, lang);
	const result = [];
	let cursor = 0;
	for (const range of ranges) {
		const parts = [];
		let position = range.start;
		while (cursor < tokens.length && tokens[cursor].end <= range.start) cursor += 1;
		let index = cursor;
		while (index < tokens.length && tokens[index].start < range.end) {
			const token = tokens[index];
			if (token.start > position) parts.push({ text: text.slice(position, token.start), type: null });
			const from = Math.max(token.start, range.start);
			const to = Math.min(token.end, range.end);
			if (to > from) parts.push({ text: text.slice(from, to), type: token.type });
			position = Math.max(position, to);
			index += 1;
		}
		if (position < range.end) parts.push({ text: text.slice(position, range.end), type: null });
		result.push(parts);
	}
	return result;
}

		/* ==================== src/30-diff.js ==================== */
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

		/* ==================== src/40-reader.js ==================== */
/* ------------------------------------------------------------------ *
 * File reading.
 *
 * The shipped viewer owns page-by-page reads through the same Remote
 * namespace; this plugin needs whole-file text to diff, so it walks the pages
 * itself and stops at a generous cap instead of streaming forever.
 * ------------------------------------------------------------------ */

const PAGE_LINES = 600;
const MAX_LINES = 20000;
const MAX_PAGES = 80;

let filesRemote = null;

function filesRemoteOf(ctx) {
	const remote = ctx && ctx.remote;
	const files = remote && remote.workspaceFiles;
	return files && typeof files.read === "function" ? files : null;
}

/** Latch the workspace-files namespace at apply time; bodies run long after. */
function captureRemote(ctx) {
	const files = filesRemoteOf(ctx);
	if (files) filesRemote = files;
	return files;
}

/** Tolerate the Remote carrier's result envelope across shapes. */
function unwrapRemote(result) {
	if (result === null || result === undefined) return { ok: false, error: "empty result" };
	if (typeof result !== "object") return { ok: true, value: result };
	if (result.ok === true) return { ok: true, value: result.value };
	if (result.ok === false) return { ok: false, error: result.error || result.failure || "request failed" };
	if (result.success === true) return { ok: true, value: result.data !== undefined ? result.data : result.value };
	if (result.success === false) return { ok: false, error: result.error || "request failed" };
	if (result.error) return { ok: false, error: result.error };
	return { ok: true, value: result };
}

function failureText(error) {
	if (!error) return "unknown error";
	if (typeof error === "string") return error;
	if (typeof error.message === "string") return error.message;
	if (typeof error.code === "string") return error.code;
	try {
		return JSON.stringify(error);
	} catch (nested) {
		return String(error);
	}
}

/**
 * Read a whole file through the workspace-files Remote.
 * @returns {Promise<{text, lines, eof, version, absolutePath, truncated}>}
 */
async function readWholeFile(files, sessionId, path, signal) {
	const parts = [];
	let offset = 1;
	let eof = false;
	let lines = 0;
	let version;
	let absolutePath;
	let pages = 0;
	while (!eof && lines < MAX_LINES && pages < MAX_PAGES) {
		const response = unwrapRemote(await files.read(sessionId, path, { offset: offset, limit: PAGE_LINES }, signal));
		if (!response.ok) throw new Error(failureText(response.error));
		const value = response.value || {};
		const text = typeof value.text === "string" ? value.text : "";
		if (parts.length > 0) {
			const previous = parts[parts.length - 1];
			if (previous.length > 0 && !previous.endsWith("\n") && text.length > 0) parts.push("\n");
		}
		parts.push(text);
		if (typeof value.version === "string") version = value.version;
		if (typeof value.absolutePath === "string") absolutePath = value.absolutePath;
		const pageLines = typeof value.lines === "number" ? value.lines : splitLines(text).length;
		lines += pageLines;
		pages += 1;
		if (value.eof === true || pageLines === 0) eof = true;
		else offset += pageLines;
	}
	return {
		text: parts.join(""),
		lines: lines,
		eof: eof,
		version: version,
		absolutePath: absolutePath,
		truncated: !eof
	};
}

		/* ==================== src/50-store.js ==================== */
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

		/* ==================== src/60-ui-rounds.js ==================== */
/* ------------------------------------------------------------------ *
 * Shared view plumbing: store binding, tab props, small presentation bits.
 * ------------------------------------------------------------------ */

function useStoreVersion() {
	return useSyncExternalStore(WorkbenchStore.subscribe, WorkbenchStore.getVersion, WorkbenchStore.getVersion);
}

/**
 * Tab bodies receive runtime props; address and actions come from the tab record.
 * For an address-opened tab `contentId` IS the address, and every session-scoped
 * body also receives `sessionId` directly — tab info itself carries neither.
 */
function readTabState(props) {
	let info = null;
	try {
		if (props && typeof props.useTabInfo === "function") info = props.useTabInfo();
	} catch (error) {
		info = null;
	}
	if (!info) info = props && props.tabInfo ? props.tabInfo : null;
	const tab = info && info.tab ? info.tab : null;
	const navigation = tab && tab.navigation ? tab.navigation : null;
	const address =
		(tab && typeof tab.contentId === "string" ? tab.contentId : null) ||
		(navigation && typeof navigation.address === "string" ? navigation.address : null) ||
		(props && props.resourceAddress) ||
		null;
	return {
		info: info,
		tab: tab,
		address: address,
		actions: tab && tab.actions ? tab.actions : null,
		sessionId: (props && props.sessionId) || (info && info.sessionId) || null,
		params: navigation ? navigation.params : undefined
	};
}

/** Live node slice first, service-bound store second; both end up as one summary. */
function useSummary(props) {
	const version = useStoreVersion();
	const tabState = readTabState(props);
	const chatNodes = typeof props.useChat === "function" ? props.useChat(selectLegacyNodes) : null;
	const sessionId = tabState.sessionId || (props && props.sessionId) || WorkbenchStore.activeSessionId();
	// The chat page keeps only the slice it has scrolled to; ask for the rest while
	// the workbench is open so the round history starts at the real first round.
	useEffect(
		function () {
			if (!sessionId) return undefined;
			return WorkbenchStore.backfill(sessionId);
		},
		[sessionId]
	);
	const summary = useMemo(
		() => (chatNodes ? summariseNodes(chatNodes) : WorkbenchStore.session(sessionId || null)),
		[chatNodes, sessionId, version]
	);
	return { version: version, tabState: tabState, sessionId: sessionId, summary: summary, chatNodes: chatNodes };
}

function tokenNodes(segments) {
	if (!segments) return null;
	const nodes = [];
	for (let i = 0; i < segments.length; i += 1) {
		const part = segments[i];
		if (!part.type) nodes.push(part.text);
		else nodes.push(h("span", { key: "t" + i, style: { color: TOKEN_COLOR[part.type] || undefined } }, part.text));
	}
	return nodes;
}

function StatPair(props) {
	return h(
		"span",
		{ className: "dw-stat" },
		h("span", { className: "dw-add-text" }, "+" + (props.added || 0)),
		" ",
		h("span", { className: "dw-del-text" }, "−" + (props.removed || 0))
	);
}

function roundLabel(index, label) {
	if (!index) return label("roundZero");
	return "第 " + index + " " + label("round");
}

/* ------------------------------------------------------------------ *
 * Level 1: the round history.
 * ------------------------------------------------------------------ */

function RoundCard(props) {
	const round = props.round;
	const label = props.label;
	const files = round.files || [];
	const shown = files.slice(0, 3);
	return h(
		"div",
		{
			className: "dw-round",
			title: round.prompt || "",
			onClick: function () {
				props.onOpen(round.index);
			}
		},
		h(
			"div",
			{ className: "dw-round-top" },
			h("span", { className: "dw-badge", "data-accent": "true" }, roundLabel(round.index, label)),
			round.time ? h("span", { className: "dw-time" }, clockOf(round.time)) : null,
			h("span", { className: "dw-spacer" }),
			h(StatPair, { added: round.added, removed: round.removed })
		),
		h("div", { className: "dw-prompt" }, round.prompt || label("promptUnknown")),
		h(
			"div",
			{ className: "dw-chips" },
			shown.map(function (file) {
				return h("span", { key: file.key, className: "dw-chip", title: file.path }, basenameOf(file.path));
			}),
			files.length > shown.length ? h("span", { className: "dw-chip" }, "…+" + (files.length - shown.length)) : null,
			h("span", { className: "dw-chip" }, files.length + " " + label("filesChanged"))
		)
	);
}

function RoundsView(props) {
	const label = props.label;
	const summary = props.summary;
	const busy = props.sessionId && WorkbenchStore.historyBusy(props.sessionId) ? h("div", { className: "dw-note" }, label("loadingOlder")) : null;
	if (!props.sessionId) return h("div", { className: "dw-empty" }, label("noSession"));
	if (!summary.rounds.length) {
		if (busy) return h("div", { className: "dw-empty" }, busy);
		return h("div", { className: "dw-empty" }, h("div", null, label("noRounds")), h("div", null, label("noRoundsHint")));
	}
	const merged = summary.rounds.length > 1
		? h(
				"div",
				{
					className: "dw-round",
					onClick: function () {
						props.onOpen(null);
					}
				},
				h(
					"div",
					{ className: "dw-round-top" },
					h("span", { className: "dw-badge" }, label("allChanges")),
					h("span", { className: "dw-spacer" }),
					h(StatPair, { added: summary.added, removed: summary.removed })
				),
				h("div", { className: "dw-prompt" }, label("mergedTitle")),
				h(
					"div",
					{ className: "dw-chips" },
					h("span", { className: "dw-chip" }, summary.rounds.length + " " + label("rounds")),
					h("span", { className: "dw-chip" }, summary.total + " " + label("filesChanged"))
				)
			)
		: null;
	return h(
		"div",
		{ className: "dw-body" },
		h(
			"div",
			{ className: "dw-list" },
			busy,
			merged,
			summary.rounds.map(function (round) {
				return h(RoundCard, { key: "r" + round.index, round: round, label: label, onOpen: props.onOpen });
			})
		)
	);
}

/* ------------------------------------------------------------------ *
 * Level 2: the files one round touched.
 * ------------------------------------------------------------------ */

function FileRow(props) {
	const file = props.file;
	const label = props.label;
	return h(
		"div",
		{
			className: "dw-item",
			title: file.path + " — " + label("openHint"),
			onClick: function () {
				props.onOpen(file.path);
			}
		},
		h(
			"div",
			{ className: "dw-item-main" },
			h(
				"div",
				{ className: "dw-item-top" },
				h("span", { className: "dw-badge" }, badgeOf(file.path)),
				h("span", { className: "dw-item-name" }, basenameOf(file.path))
			),
			dirnameOf(file.path) ? h("div", { className: "dw-item-dir" }, dirnameOf(file.path)) : null
		),
		h(StatPair, { added: file.added, removed: file.removed })
	);
}

function FilesView(props) {
	const label = props.label;
	const summary = props.summary;
	const round = props.round;
	const files = round === null ? summary.files.map((file) => ({ key: file.key, path: file.path, added: file.added, removed: file.removed })) : (summary.rounds.find((item) => item.index === round) || { files: [] }).files;
	if (!files.length) return h("div", { className: "dw-empty" }, label("emptyRound"));
	return h(
		"div",
		{ className: "dw-body" },
		h(
			"div",
			{ className: "dw-list", style: { gap: "2px" } },
			files.map(function (file) {
				return h(FileRow, { key: file.key, file: file, label: label, onOpen: props.onOpen });
			})
		)
	);
}

		/* ==================== src/70-ui-diff.js ==================== */
/* ------------------------------------------------------------------ *
 * Level 3: the + / − page for one file in one round.
 * ------------------------------------------------------------------ */

const MAX_DISPLAY_ROWS = 8000;

/** Read the file, preferring the workspace-relative path the address form uses. */
async function readForDisplay(sessionId, path, cwd, signal) {
	const relative = toAddressPath(path, cwd);
	const first = relative && relative !== path ? relative : path;
	try {
		return await readWholeFile(filesRemote, sessionId, first, signal);
	} catch (error) {
		if (first === path) throw error;
		return await readWholeFile(filesRemote, sessionId, path, signal);
	}
}

function DiffPane(props) {
	const label = props.label;
	const summary = props.summary;
	const sessionId = props.sessionId;
	const path = props.path;
	const round = props.round;

	const hunks = useMemo(() => fileHunksFrom(summary, path), [summary, path]);
	const hunksKey = useMemo(
		() =>
			hunks
				.map((hunk) => (hunk.round || 0) + ":" + (hunk.seq || 0) + ":" + (hunk.newText ? hunk.newText.length : 0) + ":" + (hunk.oldText ? hunk.oldText.length : 0))
				.join("|"),
		[hunks]
	);

	const [read, setRead] = useState({ status: "loading" });
	const [nonce, setNonce] = useState(0);
	const [preferredMode, setPreferredMode] = useState(null);
	const [openGaps, setOpenGaps] = useState(function () {
		return new Set();
	});
	const [stop, setStop] = useState(0);
	const bodyRef = useRef(null);
	const scrolledFor = useRef(null);

	useEffect(() => {
		if (!sessionId || !path) {
			setRead({ status: "error", message: label("noSession") });
			return undefined;
		}
		if (!filesRemote) {
			setRead({ status: "error", message: label("readFailed") + ": workspaceFiles remote is not available." });
			return undefined;
		}
		let cancelled = false;
		const controller = typeof AbortController === "function" ? new AbortController() : null;
		const timer = setTimeout(function () {
			setRead(function (previous) {
				return previous && previous.status === "ready" ? Object.assign({}, previous, { stale: true }) : { status: "loading" };
			});
			readForDisplay(sessionId, path, WorkbenchStore.cwd(sessionId), controller ? controller.signal : undefined)
				.then(function (result) {
					if (!cancelled) setRead(Object.assign({ status: "ready" }, result, { stale: false }));
				})
				.catch(function (error) {
					if (!cancelled) setRead({ status: "error", message: failureText(error) });
				});
		}, 200);
		return function () {
			cancelled = true;
			clearTimeout(timer);
			if (controller) controller.abort();
		};
	}, [sessionId, path, nonce, hunksKey]);

	const model = useMemo(() => {
		if (read.status !== "ready" || !path) return null;
		return buildRoundModel(read.text, hunks, round === undefined ? null : round, languageOf(path));
	}, [read.status, read.text, hunks, path, round]);

	const mode = preferredMode || (model && model.changed > 0 ? "changes" : "whole");

	const displayRows = useMemo(() => {
		if (!model) return [];
		const rows = mode === "changes" && !model.fallback ? collapseRows(model.rows, 3, 6, openGaps) : model.rows;
		return rows.length > MAX_DISPLAY_ROWS ? rows.slice(0, MAX_DISPLAY_ROWS) : rows;
	}, [model, mode, openGaps]);

	// Change-block starts inside the rows actually on screen: the pager walks these.
	const stops = useMemo(() => changeBlocks(displayRows), [displayRows]);
	const stopRow = stops.length ? stops[Math.min(stop, stops.length - 1)] : -1;

	function jumpTo(index) {
		const target = stops[index];
		if (target === undefined) return;
		setStop(index);
		const container = bodyRef.current;
		if (!container) return;
		const row = container.querySelector('[data-block="' + index + '"]');
		if (row && typeof row.offsetTop === "number") container.scrollTop = Math.max(0, row.offsetTop - 36);
	}

	const modelKey = sessionId + "@" + path + "@" + round + "@" + (read.version || "") + "@" + hunksKey + "@" + mode;
	useEffect(() => {
		if (!modelKey || scrolledFor.current === modelKey) return;
		scrolledFor.current = modelKey;
		setStop(0);
		const container = bodyRef.current;
		if (!container) return;
		const first = container.querySelector('[data-block="0"]');
		if (first && typeof first.offsetTop === "number") container.scrollTop = Math.max(0, first.offsetTop - 36);
		else container.scrollTop = 0;
	}, [modelKey, displayRows.length]);

	function toggleGap(key) {
		setOpenGaps(function (previous) {
			const next = new Set(previous);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	}

	const toolbar = h(
		"div",
		{ className: "dw-bar" },
		h("span", { className: "dw-badge" }, badgeOf(path)),
		h("span", { className: "dw-path", title: path, style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: "1 1 auto", font: "var(--dsw-font-markdown-code-block,11px/19px ui-monospace,monospace)" } }, basenameOf(path)),
		model && model.changed > 0 ? h(StatPair, { added: model.added, removed: model.removed }) : null,
		model && model.changed === 0 ? h("span", { className: "dw-stat" }, label("noChanges")) : null,
		h("span", { className: "dw-spacer" }),
		stops.length > 1
			? h(
					"span",
					{ className: "dw-pager" },
					h(
						"button",
						{
							className: "dw-btn",
							disabled: stop <= 0,
							title: label("prevChange"),
							onClick: function () {
								jumpTo(Math.max(0, stop - 1));
							}
						},
						"↑"
					),
					" " + (stop + 1) + "/" + stops.length + " ",
					h(
						"button",
						{
							className: "dw-btn",
							disabled: stop >= stops.length - 1,
							title: label("nextChange"),
							onClick: function () {
								jumpTo(Math.min(stops.length - 1, stop + 1));
							}
						},
						"↓"
					)
				)
			: null,
		model && model.changed > 0 && !model.fallback
			? h(
					"button",
					{
						className: "dw-btn",
						"data-on": mode === "changes" ? "true" : "false",
						onClick: function () {
							setPreferredMode(mode === "changes" ? "whole" : "changes");
						}
					},
					mode === "changes" ? label("wholeFile") : label("changesOnly")
				)
			: null,
		h(
			"button",
			{
				className: "dw-btn",
				onClick: function () {
					setNonce(function (value) {
						return value + 1;
					});
				}
			},
			label("refresh")
		)
	);

	let body = null;
	if (read.status === "loading") body = h("div", { className: "dw-empty" }, label("loading"));
	else if (read.status === "error") body = h("div", { className: "dw-error" }, label("readFailed") + ": " + read.message);
	else if (model) {
		const nodes = displayRows.map(function (row, index) {
			if (row.kind === "gap") {
				if (!(row.hidden > 0)) return h("div", { key: "gap" + index, className: "dw-gap" }, h("span", null, "⋯"));
				const open = openGaps.has(row.firstIndex);
				return h(
					"div",
					{ key: "gap" + index, className: "dw-gap" },
					h("span", null, "⋯ " + row.hidden + " " + label("collapsed")),
					h(
						"button",
						{
							className: "dw-gap-btn",
							onClick: function () {
								toggleGap(row.firstIndex);
							}
						},
						open ? label("collapse") : label("expand")
					)
				);
			}
			const blockIndex = stops.indexOf(index);
			const isDel = row.kind === "del";
			const segments = isDel ? (model.beforeSegments ? model.beforeSegments[row.oldIndex] : null) : model.afterSegments ? model.afterSegments[row.newIndex] : null;
			const fallback =
				row.text !== undefined
					? row.text
					: isDel
					? model.beforeLines[row.oldIndex] === undefined
						? ""
						: model.beforeLines[row.oldIndex]
					: model.afterLines[row.newIndex] === undefined
					? ""
					: model.afterLines[row.newIndex];
			return h(
				"div",
				{
					key: "row" + index,
					className: "dw-row" + (row.kind === "add" ? " dw-add" : row.kind === "del" ? " dw-del" : ""),
					"data-block": blockIndex >= 0 ? String(blockIndex) : undefined,
					"data-active": blockIndex >= 0 && index === stopRow ? "true" : undefined
				},
				h("span", { className: "dw-no", "data-side": "old" }, row.oldNo === null || row.oldNo === undefined ? "" : String(row.oldNo)),
				h("span", { className: "dw-no", "data-side": "new" }, row.newNo === null || row.newNo === undefined ? "" : String(row.newNo)),
				h("span", { className: "dw-mark" }, row.kind === "add" ? "+" : row.kind === "del" ? "-" : ""),
				h("span", { className: "dw-code" }, segments ? tokenNodes(segments) : fallback)
			);
		});
		body = h(
			"div",
			{ className: "dw-body", ref: bodyRef },
			read.truncated ? h("div", { className: "dw-note" }, label("truncated")) : null,
			model.fallback
				? h("div", { className: "dw-note" }, label("hunkView"))
				: model.degraded
				? h("div", { className: "dw-note" }, label("partial") + " (" + model.unresolved + ")")
				: null,
			round === null || round === undefined ? null : h("div", { className: "dw-note" }, label("roundNote")),
			h("div", { className: "dw-rows" }, nodes)
		);
	}

	return h("div", { className: "dw-root", style: { display: "flex", flexDirection: "column", minHeight: 0, flex: "1 1 auto" } }, toolbar, body);
}

/* ------------------------------------------------------------------ *
 * The tab body: rounds → files → diff, one breadcrumb head.
 * ------------------------------------------------------------------ */

function WorkbenchBody(props) {
	useStyleOnce();
	const label = makeLabels(translateOf(props));
	const state = useSummary(props);
	const summary = state.summary;
	const sessionId = state.sessionId;
	const [view, setView] = useState({ mode: "rounds" });

	useEffect(() => {
		setView({ mode: "rounds" });
	}, [sessionId]);

	const mode = view.mode;
	const round = mode === "rounds" ? undefined : view.round;
	const roundEntry = round === null ? null : summary.rounds.find((item) => item.index === round) || null;
	const roundName = round === null ? label("allChanges") : roundLabel(round || 0, label);

	const crumbs = [];
	crumbs.push(
		h(
			"button",
			{
				key: "root",
				className: "dw-crumb",
				"data-current": mode === "rounds" ? "true" : undefined,
				onClick: function () {
					if (mode !== "rounds") setView({ mode: "rounds" });
				}
			},
			label("workbenchTitle")
		)
	);
	if (mode !== "rounds") {
		crumbs.push(h("span", { key: "sep1", className: "dw-sep" }, "›"));
		crumbs.push(
			h(
				"button",
				{
					key: "round",
					className: "dw-crumb",
					"data-current": mode === "files" ? "true" : undefined,
					onClick: function () {
						if (mode !== "files") setView({ mode: "files", round: round });
					}
				},
				roundName
			)
		);
	}
	if (mode === "diff") {
		crumbs.push(h("span", { key: "sep2", className: "dw-sep" }, "›"));
		crumbs.push(
			h("button", { key: "file", className: "dw-crumb", "data-current": "true", title: view.path }, basenameOf(view.path))
		);
	}

	const totals = { added: mode === "diff" ? 0 : roundEntry ? roundEntry.added : summary.added, removed: mode === "diff" ? 0 : roundEntry ? roundEntry.removed : summary.removed };

	const head = h(
		"div",
		{ className: "dw-head" },
		crumbs,
		h("span", { className: "dw-spacer" }),
		mode === "diff" ? null : h(StatPair, { added: totals.added, removed: totals.removed })
	);

	let body;
	if (mode === "rounds") {
		body = h(RoundsView, {
			label: label,
			sessionId: sessionId,
			summary: summary,
			onOpen: function (index) {
				setView({ mode: "files", round: index });
			}
		});
	} else if (mode === "files") {
		body = h(FilesView, {
			label: label,
			summary: summary,
			round: round,
			onOpen: function (path) {
				setView({ mode: "diff", round: round, path: path });
			}
		});
	} else {
		body = h(DiffPane, { key: sessionId + ":" + round + ":" + view.path, label: label, summary: summary, sessionId: sessionId, path: view.path, round: round });
	}

	return h("div", { className: "dw-root" }, head, body);
}

function WorkbenchTitle(props) {
	const label = makeLabels(translateOf(props));
	return h("span", null, label("workbenchTitle"));
}

		/* ==================== src/80-apply.js ==================== */
/* ------------------------------------------------------------------ *
 * Registration
 * ------------------------------------------------------------------ *
 * The workbench is one page tab in the right column: a `kind` the tab
 * registry owns, a `guide` card that opens it while the column is still
 * showing the guide, and the two keyed seats that render its body and its
 * chip title. Nothing else mounts it, so the column keeps working without
 * this plugin installed.
 */

const inject = [
	"slots",
	"locale",
	"sidebarRightTabs",
	"remote",
	"remote.workspaceFiles",
	"uiConversation",
	"sessions"
];

/**
 * Mark glyph for the guide card and the tab: the before/after panel pair, the
 * same figure the package icon draws — a pale red panel of removed lines above
 * a pale green panel of added ones, so the green side sits at the bottom.
 */
function WorkbenchIcon(props) {
	const size = props && props.size ? props.size : 16;
	return h(
		"svg",
		{
			width: size,
			height: size,
			viewBox: "0 0 24 24",
			fill: "none",
			"aria-hidden": "true",
			className: props && props.className
		},
		h("rect", { x: "3", y: "2.4", width: "18", height: "8.4", rx: "2", fill: "#FBE3E1", stroke: "#F3A5A1", strokeWidth: "1" }),
		h("rect", { x: "3", y: "13.2", width: "18", height: "8.4", rx: "2", fill: "#DFF4E7", stroke: "#7FD0A2", strokeWidth: "1" }),
		h("rect", { x: "5.6", y: "4.5", width: "7.6", height: "1.4", rx: "0.7", fill: "#E1554D" }),
		h("rect", { x: "5.6", y: "6.7", width: "5.8", height: "1.4", rx: "0.7", fill: "#E1554D" }),
		h("rect", { x: "5.6", y: "8.9", width: "4.2", height: "1.4", rx: "0.7", fill: "#E1554D" }),
		h("rect", { x: "5.6", y: "15.3", width: "7.6", height: "1.4", rx: "0.7", fill: "#38AD6D" }),
		h("rect", { x: "5.6", y: "17.5", width: "5.8", height: "1.4", rx: "0.7", fill: "#38AD6D" }),
		h("rect", { x: "5.6", y: "19.7", width: "4.2", height: "1.4", rx: "0.7", fill: "#38AD6D" })
	);
}

/**
 * The tab type: a page kind, so no address pattern is needed — callers name
 * the kind (`sidebarRight.openTab("diff-workbench")`) and the guide card does
 * exactly that.
 */
function workbenchTab() {
	return {
		id: TAB_ID,
		kind: TAB_KIND,
		title: function () {
			return makeLabels(boundT)("workbenchTitle");
		},
		guide: [
			{
				order: 30,
				title: function () {
					return makeLabels(boundT)("workbenchTitle");
				},
				description: function () {
					return makeLabels(boundT)("workbenchGuide");
				},
				icon: WorkbenchIcon
			}
		]
	};
}

function apply(ctx) {
	captureRemote(ctx);
	tryBind(ctx);
	bindCopy(ctx);

	const disposers = [];
	const own = function (dispose) {
		if (typeof dispose === "function") disposers.push(dispose);
	};
	const release = function () {
		while (disposers.length > 0) {
			const dispose = disposers.pop();
			try {
				dispose();
			} catch (error) {
				/* a release must never keep the rest from running */
			}
		}
	};

	if (ctx.locale && typeof ctx.locale.register === "function") {
		try {
			own(ctx.locale.register(NS, { zh: COPY.zh, en: COPY.en }));
		} catch (error) {
			/* the built-in dictionary still renders every string */
		}
	}

	const setup = function () {
		let tabs = null;
		try {
			tabs = ctx.sidebarRightTabs;
		} catch (error) {
			tabs = null;
		}
		if (tabs && typeof tabs.register === "function") {
			own(
				tabs.register(
					workbenchTab()
				)
			);
		}
		const slots = ctx.slots;
		if (!slots || typeof slots.inject !== "function") return;
		own(
			slots.inject("sidebar.right.pane.tab", function () {
				return slots.register({ name: "sidebar.right.pane.tab", key: TAB_ID, locale: NS }, WorkbenchBody);
			})
		);
		own(
			slots.inject("sidebar.right.pane.tab.title", function () {
				return slots.register({ name: "sidebar.right.pane.tab.title", key: TAB_ID, locale: NS }, WorkbenchTitle);
			})
		);
	};

	if (typeof ctx.effect === "function") {
		ctx.effect(function () {
			setup();
			return release;
		}, "dsh-diff-workbench.tab");
		return;
	}
	setup();
	return release;
}

		/* ==================== src/99-tail.js ==================== */
		// Only module.exports is relied on: the loader takes the factory's return
		// value, so nothing here needs a bare `exports` binding to exist.
		module.exports.apply = apply;
		module.exports.inject = inject;
		return module.exports;
	}
});
