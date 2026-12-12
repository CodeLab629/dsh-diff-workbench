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
