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
var i = "offline-copies", a = `${i}.only`, o = 8;
function s(e) {
	let { useCatalogStore: n, useProjectStore: i, useSettings: s } = e.stores, { offlineCopies: c, isRawName: l } = e.library, { t: u } = e.i18n, d = {
		list: null,
		run: null,
		only: !1,
		note: null
	}, f = /* @__PURE__ */ new Set(), p = null, m = /* @__PURE__ */ new Set(), h = 0, g = !1, _ = /* @__PURE__ */ new Set(), v = (e) => {
		if (!g) {
			d = {
				...d,
				...e
			};
			for (let e of _) e();
		}
	}, y = () => {
		let t = f;
		e.registerGridFilter(d.only ? {
			id: a,
			reads: [],
			test: (e) => t.has(e.id),
			onClear: () => b(!1)
		} : {
			id: a,
			reads: [],
			test: () => !0
		});
	}, b = (e) => {
		e !== d.only && (v({ only: e }), y());
	}, x = async () => {
		let e = ++h, { root: t, opening: n } = i.getState(), r = await c.list().catch((e) => (console.error("[offline-copies] the copies couldn't be counted:", e), null));
		e !== h || n || g || (f = new Set(t ? r?.ids ?? [] : []), v({ list: r }), d.only && (f.size === 0 ? b(!1) : y()), D());
	}, S = () => n.getState().photos.filter((e) => l(e.filename)), C = (e) => {
		let t = new Set(e);
		return S().flatMap(({ id: e }) => t.has(e) && !f.has(e) ? [e] : []);
	}, w = async () => e.project.isKeptOnThisComputer() ? !0 : await e.ui.confirmDialog({
		title: u("Keep this project's catalogue on this computer?"),
		message: u("The catalogue holds your ratings and edits, and it is in the folder with the photos, so it goes away with the drive. To open “{name}” without the drive, Safelight needs to keep the catalogue on this computer from now on. The photos stay where they are. Ratings and edits you make here are no longer saved in the folder, so another computer that opens it won't see them. You can move the catalogue back to the folder later, from this panel.", { name: i.getState().name }),
		confirmLabel: u("Keep it here and make copies")
	}) && await e.project.keepOnThisComputer(), T = ({ failed: e, full: t }) => t ? u("The disk is full. The copies made so far are kept.") : e.length > 0 ? u("{count} photos couldn't be copied.", { count: e.length }) : null, E = async (e, t = e.length) => {
		let n = new AbortController(), { root: r } = i.getState(), a = () => !n.signal.aborted && i.getState().root === r;
		p = n, v({ note: null });
		try {
			if (!await w()) return;
			v({ run: {
				done: 0,
				total: e.length
			} });
			let r = {
				failed: [],
				full: !1
			};
			for (let i = 0; i < e.length && a() && !r.full; i += t) {
				let a = e.slice(i, i + t), { failed: o, full: s } = await c.make(a, {
					signal: n.signal,
					onProgress: (t, n) => v({ run: {
						done: i + t,
						total: e.length - a.length + n
					} })
				});
				r.failed.push(...o), r.full = s;
			}
			v({ note: T(r) });
		} catch (e) {
			console.error("[offline-copies] making copies failed:", e), v({ note: u("The copies couldn't be made.") });
		} finally {
			p = null, v({ run: null }), await x();
		}
	}, D = () => {
		if (p || g || e.project.isFolderAway() || !e.project.isKeptOnThisComputer()) return;
		let t = new Set(d.list?.outdated), n = S().flatMap(({ id: e, fileRevision: n }) => {
			let r = `${e} ${n}`;
			return !t.has(e) || m.has(r) ? [] : (m.add(r), [e]);
		});
		n.length > 0 && E(n, o);
	}, O = i.getState().root, k = n.getState().photos.length, A = [i.subscribe((e, t) => {
		(e.root !== t.root || e.opening !== t.opening || e.folderAway !== t.folderAway) && (e.root !== O && !e.opening && (O = e.root, m.clear(), p || v({ note: null })), e.opening || x());
	}), n.subscribe(({ photos: e }, { photos: t }) => {
		(e.length !== k || e.some((e, n) => e !== t[n] && e.fileRevision !== t[n].fileRevision && (f.has(e.id) || d.list?.outdated.includes(e.id)))) && (k = e.length, i.getState().opening || x());
	})];
	return y(), x(), {
		state: () => d,
		subscribe(e) {
			return _.add(e), () => void _.delete(e);
		},
		lacking: C,
		allLacking: () => C(S().map((e) => e.id)),
		has: (e) => e.some((e) => f.has(e)),
		async make(e) {
			if (p) return;
			let t = C(e);
			t.length !== 0 && await E(t);
		},
		stop: () => p?.abort(),
		async remove(e) {
			await c.remove(e), await x();
		},
		async removeAll() {
			let { list: n } = d;
			n && n.count !== 0 && await e.ui.confirmDialog({
				title: u("Remove this project's offline copies?"),
				message: u("Removes {count} copies and frees {size}. Your photos, ratings and edits stay. Without the copies, these photos can only be edited while their folder is there.", {
					count: n.count,
					size: t(n.bytes)
				}),
				confirmLabel: u("Remove copies")
			}) && (await c.remove(), v({ note: null }), await x());
		},
		async removeElsewhere() {
			let n = d.list?.elsewhere;
			n && n.count !== 0 && await e.ui.confirmDialog({
				title: u("Remove every project's offline copies?"),
				message: u("Removes {count} copies of all your projects, this one included, and frees {size}. Your photos, ratings and edits stay.", {
					count: n.count + (d.list?.count ?? 0),
					size: t(n.bytes + (d.list?.bytes ?? 0))
				}),
				confirmLabel: u("Remove copies")
			}) && (await c.removeEverywhere(), await x());
		},
		setOnly: b,
		estimate: (e) => t(r(e, s.getState().rawCacheMaxEdge, d.list)),
		dispose() {
			g = !0, p?.abort();
			for (let e of A) e();
			_.clear();
		}
	};
}
//#endregion
//#region src/rt.ts
var c, l;
function u(e) {
	l = e, c = e.react;
}
//#endregion
//#region src/Panel.tsx
function d({ copies: e }) {
	let { Button: n, List: r, ListRow: i, ProgressBar: a, Row: o, Section: s, Stack: u, Text: d } = l.ui, { useCatalogStore: f, useProjectStore: p } = l.stores, m = l.i18n.useT(), { list: h, run: g, only: _, note: v } = c.useSyncExternalStore(e.subscribe, e.state), y = p((e) => e.root !== null), b = l.project.useFolderAway(), x = l.project.useKeptOnThisComputer(), S = l.library.useSources().some((e) => e.open), C = f((e) => e.photos), w = e.lacking(l.catalog.useTargetPhotos().map((e) => e.id)), T = e.allLacking(), E = C.filter((e) => !e.copyOf && l.library.isRawName(e.filename)), D = new Set(h?.ids ?? []), O = E.filter((e) => D.has(e.id)).length, k = b ? m("The project's folder isn't there. Connect its drive to make copies.") : null, A = (t) => k ?? (t === 0 ? m("Every RAW here has a copy.") : m("Keeps a small copy of {count} photos on this computer, about {size}. Develop uses it while the drive is unplugged.", {
		count: t,
		size: e.estimate(t)
	}));
	return /* @__PURE__ */ c.createElement("div", { style: { padding: 12 } }, /* @__PURE__ */ c.createElement(u, { gap: 12 }, y && /* @__PURE__ */ c.createElement(s, {
		title: m("This project"),
		right: /* @__PURE__ */ c.createElement(n, {
			variant: "ghost",
			size: "sm",
			disabled: g !== null || !h || h.count === 0,
			onClick: () => void e.removeAll(),
			title: m("Remove every offline copy of this project")
		}, m("Remove all"))
	}, /* @__PURE__ */ c.createElement(u, { gap: 8 }, /* @__PURE__ */ c.createElement(r, { ariaLabel: m("Offline copies") }, /* @__PURE__ */ c.createElement(i, {
		label: m("With a copy"),
		detail: m("{copied} of {total}", {
			copied: O,
			total: E.length
		}),
		selected: _,
		disabled: O === 0,
		onClick: () => e.setOnly(!_),
		title: m(_ ? "Show every photo" : "Show only the photos that have a copy")
	})), h !== null && h.count > 0 && /* @__PURE__ */ c.createElement(d, { tone: "secondary" }, m("{size} on this computer", { size: t(h.bytes) })), g ? /* @__PURE__ */ c.createElement(u, { gap: 6 }, /* @__PURE__ */ c.createElement(a, {
		value: g.total > 0 ? g.done / g.total : 0,
		label: m("Making copies")
	}), /* @__PURE__ */ c.createElement(o, null, /* @__PURE__ */ c.createElement(d, { tone: "secondary" }, m("{done} of {total}", {
		done: g.done,
		total: g.total
	})), /* @__PURE__ */ c.createElement(n, {
		size: "sm",
		onClick: e.stop,
		title: m("Stop after the photos being copied. The copies made so far are kept.")
	}, m("Stop")))) : /* @__PURE__ */ c.createElement(u, { gap: 6 }, /* @__PURE__ */ c.createElement(n, {
		size: "sm",
		full: !0,
		disabled: b || w.length === 0,
		onClick: () => void e.make(w),
		title: A(w.length)
	}, m("Copy selected photos")), /* @__PURE__ */ c.createElement(n, {
		size: "sm",
		full: !0,
		disabled: b || T.length === 0,
		onClick: () => void e.make(T),
		title: A(T.length)
	}, m("Copy all photos"))), v && /* @__PURE__ */ c.createElement(d, { tone: "secondary" }, v), x && !S && /* @__PURE__ */ c.createElement(n, {
		variant: "ghost",
		size: "sm",
		full: !0,
		disabled: b || g !== null,
		onClick: () => void l.project.moveCatalogueToFolder(),
		title: m(b ? "The project's folder isn't there. Connect its drive to move the catalogue back." : "Keeps this project's ratings and edits in the folder with its photos again, with what you did here. The project then no longer opens without its drive, and its copies are removed.")
	}, m("Move the catalogue back…")))), h !== null && h.elsewhere.count > 0 && /* @__PURE__ */ c.createElement(s, {
		title: m("Other projects"),
		right: /* @__PURE__ */ c.createElement(n, {
			variant: "ghost",
			size: "sm",
			disabled: g !== null,
			onClick: () => void e.removeElsewhere(),
			title: m("Remove the offline copies of every project")
		}, m("Remove everything"))
	}, /* @__PURE__ */ c.createElement(d, { tone: "secondary" }, m("{count} copies, {size}", {
		count: h.elsewhere.count,
		size: t(h.elsewhere.bytes)
	})))));
}
//#endregion
//#region src/index.tsx
var f = `${i}.panel`, p = null;
function m(e) {
	u(e);
	let t = s(e);
	p = t, e.registerPanel({
		id: f,
		title: "Offline Copies",
		component: () => /* @__PURE__ */ c.createElement(d, { copies: t }),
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
function h() {
	p?.dispose(), p = null;
}
//#endregion
export { f as PANEL_ID, m as activate, h as deactivate };

//# sourceMappingURL=index.js.map