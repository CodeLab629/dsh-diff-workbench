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
