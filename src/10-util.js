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
