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
