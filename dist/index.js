//#region src/size.ts
var e = [
	"KB",
	"MB",
	"GB",
	"TB"
];
function t(t) {
	let n = t / 1024, r = 0;
	for (; n >= 1e3 && r < e.length - 1;) n /= 1024, r++;
	return `${n < 10 && r > 1 ? n.toFixed(1) : Math.round(n)} ${e[r]}`;
}
var n = 40 * 1024 ** 2;
function r(e, t, r) {
	return e * (r && r.count > 0 ? r.bytes / r.count : n * (t / 3072) ** 2);
}
//#endregion
//#region src/copies.ts
var i = "offline-copies", a = `${i}.only`;
function o(e) {
	let { useCatalogStore: n, useProjectStore: i, useSettings: o } = e.stores, { offlineCopies: s, isRawName: c } = e.library, { t: l } = e.i18n, u = {
		list: null,
		run: null,
		only: !1,
		note: null
	}, d = /* @__PURE__ */ new Set(), f = null, p = 0, m = !1, h = /* @__PURE__ */ new Set(), g = (e) => {
		if (!m) {
			u = {
				...u,
				...e
			};
			for (let e of h) e();
		}
	}, _ = () => {
		let t = d;
		e.registerGridFilter(u.only ? {
			id: a,
			reads: [],
			test: (e) => t.has(e.id),
			onClear: () => v(!1)
		} : {
			id: a,
			reads: [],
			test: () => !0
		});
	}, v = (e) => {
		e !== u.only && (g({ only: e }), _());
	}, y = async () => {
		let e = ++p, { root: t, opening: n } = i.getState(), r = await s.list().catch((e) => (console.error("[offline-copies] the copies couldn't be counted:", e), null));
		e !== p || n || m || (d = new Set(t ? r?.ids ?? [] : []), g({ list: r }), u.only && (d.size === 0 ? v(!1) : _()));
	}, b = () => n.getState().photos.filter((e) => c(e.filename)), x = (e) => {
		let t = new Set(e);
		return b().flatMap(({ id: e }) => t.has(e) && !d.has(e) ? [e] : []);
	}, S = async () => e.project.isKeptOnThisComputer() ? !0 : await e.ui.confirmDialog({
		title: l("Keep this project's catalogue on this computer?"),
		message: l("The catalogue holds your ratings and edits, and it is in the folder with the photos, so it goes away with the drive. To open “{name}” without the drive, Safelight needs to keep the catalogue on this computer from now on. The photos stay where they are. Ratings and edits you make here are no longer saved in the folder, so another computer that opens it won't see them. You can't switch back later.", { name: i.getState().name }),
		confirmLabel: l("Keep it here and make copies")
	}) && await e.project.keepOnThisComputer(), C = ({ failed: e, full: t }) => t ? l("The disk is full. The copies made so far are kept.") : e.length > 0 ? l("{count} photos couldn't be copied.", { count: e.length }) : null, w = i.getState().root, T = n.getState().photos.length, E = [i.subscribe((e, t) => {
		(e.root !== t.root || e.opening !== t.opening) && (e.root !== w && !e.opening && (w = e.root, f || g({ note: null })), e.opening || y());
	}), n.subscribe(({ photos: e }) => {
		e.length !== T && (T = e.length, i.getState().opening || y());
	})];
	return _(), y(), {
		state: () => u,
		subscribe(e) {
			return h.add(e), () => void h.delete(e);
		},
		lacking: x,
		allLacking: () => x(b().map((e) => e.id)),
		has: (e) => e.some((e) => d.has(e)),
		async make(e) {
			if (f) return;
			let t = x(e);
			if (t.length === 0) return;
			let n = new AbortController();
			f = n, g({ note: null });
			try {
				if (!await S()) return;
				g({ run: {
					done: 0,
					total: t.length
				} });
				let e = await s.make(t, {
					signal: n.signal,
					onProgress: (e, t) => g({ run: {
						done: e,
						total: t
					} })
				});
				g({ note: C(e) });
			} catch (e) {
				console.error("[offline-copies] making copies failed:", e), g({ note: l("The copies couldn't be made.") });
			} finally {
				f = null, g({ run: null }), await y();
			}
		},
		stop: () => f?.abort(),
		async remove(e) {
			await s.remove(e), await y();
		},
		async removeAll() {
			let { list: n } = u;
			n && n.count !== 0 && await e.ui.confirmDialog({
				title: l("Remove this project's offline copies?"),
				message: l("Removes {count} copies and frees {size}. Your photos, ratings and edits stay. Without the copies, these photos can only be edited while their folder is there.", {
					count: n.count,
					size: t(n.bytes)
				}),
				confirmLabel: l("Remove copies")
			}) && (await s.remove(), g({ note: null }), await y());
		},
		async removeElsewhere() {
			let n = u.list?.elsewhere;
			n && n.count !== 0 && await e.ui.confirmDialog({
				title: l("Remove every project's offline copies?"),
				message: l("Removes {count} copies of all your projects, this one included, and frees {size}. Your photos, ratings and edits stay.", {
					count: n.count + (u.list?.count ?? 0),
					size: t(n.bytes + (u.list?.bytes ?? 0))
				}),
				confirmLabel: l("Remove copies")
			}) && (await s.removeEverywhere(), await y());
		},
		setOnly: v,
		estimate: (e) => t(r(e, o.getState().rawCacheMaxEdge, u.list)),
		dispose() {
			m = !0, f?.abort();
			for (let e of E) e();
			h.clear();
		}
	};
}
//#endregion
//#region src/rt.ts
var s, c;
function l(e) {
	c = e, s = e.react;
}
//#endregion
//#region src/Panel.tsx
function u({ copies: e }) {
	let { Button: n, List: r, ListRow: i, ProgressBar: a, Row: o, Section: l, Stack: u, Text: d } = c.ui, { useCatalogStore: f, useProjectStore: p } = c.stores, m = c.i18n.useT(), { list: h, run: g, only: _, note: v } = s.useSyncExternalStore(e.subscribe, e.state), y = p((e) => e.root !== null), b = c.project.useFolderAway(), x = f((e) => e.photos), S = e.lacking(c.catalog.useTargetPhotos().map((e) => e.id)), C = e.allLacking(), w = x.filter((e) => !e.copyOf && c.library.isRawName(e.filename)), T = new Set(h?.ids ?? []), E = w.filter((e) => T.has(e.id)).length, D = b ? m("The project's folder isn't there. Connect its drive to make copies.") : null, O = (t) => D ?? (t === 0 ? m("Every RAW here has a copy.") : m("Keeps a small copy of {count} photos on this computer, about {size}. Develop uses it while the drive is unplugged.", {
		count: t,
		size: e.estimate(t)
	}));
	return /* @__PURE__ */ s.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ s.createElement(u, { gap: 12 }, y && /* @__PURE__ */ s.createElement(l, {
		title: m("This project"),
		right: /* @__PURE__ */ s.createElement(n, {
			variant: "ghost",
			size: "sm",
			disabled: g !== null || !h || h.count === 0,
			onClick: () => void e.removeAll(),
			title: m("Remove every offline copy of this project")
		}, m("Remove all"))
	}, /* @__PURE__ */ s.createElement(u, { gap: 8 }, /* @__PURE__ */ s.createElement(r, { ariaLabel: m("Offline copies") }, /* @__PURE__ */ s.createElement(i, {
		label: m("With a copy"),
		detail: m("{copied} of {total}", {
			copied: E,
			total: w.length
		}),
		selected: _,
		disabled: E === 0,
		onClick: () => e.setOnly(!_),
		title: m(_ ? "Show every photo" : "Show only the photos that have a copy")
	})), h !== null && h.count > 0 && /* @__PURE__ */ s.createElement(d, { tone: "secondary" }, m("{size} on this computer", { size: t(h.bytes) })), g ? /* @__PURE__ */ s.createElement(u, { gap: 6 }, /* @__PURE__ */ s.createElement(a, {
		value: g.total > 0 ? g.done / g.total : 0,
		label: m("Making copies")
	}), /* @__PURE__ */ s.createElement(o, null, /* @__PURE__ */ s.createElement(d, { tone: "secondary" }, m("{done} of {total}", {
		done: g.done,
		total: g.total
	})), /* @__PURE__ */ s.createElement(n, {
		size: "sm",
		onClick: e.stop,
		title: m("Stop after the photos being copied. The copies made so far are kept.")
	}, m("Stop")))) : /* @__PURE__ */ s.createElement(u, { gap: 6 }, /* @__PURE__ */ s.createElement(n, {
		size: "sm",
		full: !0,
		disabled: b || S.length === 0,
		onClick: () => void e.make(S),
		title: O(S.length)
	}, m("Copy selected photos")), /* @__PURE__ */ s.createElement(n, {
		size: "sm",
		full: !0,
		disabled: b || C.length === 0,
		onClick: () => void e.make(C),
		title: O(C.length)
	}, m("Copy all photos"))), v && /* @__PURE__ */ s.createElement(d, { tone: "secondary" }, v))), h !== null && h.elsewhere.count > 0 && /* @__PURE__ */ s.createElement(l, {
		title: m("Other projects"),
		right: /* @__PURE__ */ s.createElement(n, {
			variant: "ghost",
			size: "sm",
			disabled: g !== null,
			onClick: () => void e.removeElsewhere(),
			title: m("Remove the offline copies of every project")
		}, m("Remove everything"))
	}, /* @__PURE__ */ s.createElement(d, { tone: "secondary" }, m("{count} copies, {size}", {
		count: h.elsewhere.count,
		size: t(h.elsewhere.bytes)
	})))));
}
//#endregion
//#region src/index.tsx
var d = `${i}.panel`, f = null;
function p(e) {
	l(e);
	let t = o(e);
	f = t, e.registerPanel({
		id: d,
		title: "Offline Copies",
		component: () => /* @__PURE__ */ s.createElement(u, { copies: t }),
		defaultDock: {
			module: "library",
			direction: "left",
			order: 6,
			width: 260,
			height: 260
		},
		modules: ["library"]
	}), e.registerGridMenuItem({
		id: `${i}.make`,
		label: "Make offline copies",
		order: 60,
		enabled: (n) => !e.project.isFolderAway() && t.state().run === null && t.lacking(n).length > 0,
		onClick: (e) => void t.make(e)
	}), e.registerGridMenuItem({
		id: `${i}.remove`,
		label: "Remove offline copies",
		order: 61,
		enabled: (e) => t.state().run === null && t.has(e),
		onClick: (e) => void t.remove(e)
	});
}
function m() {
	f?.dispose(), f = null;
}
//#endregion
export { d as PANEL_ID, p as activate, m as deactivate };

//# sourceMappingURL=index.js.map