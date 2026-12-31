// Offline Copies, a Safelight extension (GPL-3.0-or-later).
//
// What the panel and the grid menu act through: which photos have a copy, making
// and removing copies, and the grid filter that shows only photos with one. Core
// makes and keeps the copies (api.library.offlineCopies).

import type { CatalogPhoto, SafelightAPI } from "./safelight";
import { copiesEstimate, sizeText } from "./size";

export const EXTENSION_ID = "offline-copies";
export const FILTER_ID = `${EXTENSION_ID}.only`;

export type CopyList = Awaited<ReturnType<SafelightAPI["library"]["offlineCopies"]["list"]>>;

export interface CopiesState {
  /** Null until they are first counted. */
  list: CopyList | null;
  /** Copies being made: how many are, of how many. */
  run: { done: number; total: number } | null;
  /** Whether the grid shows only photos with a copy. */
  only: boolean;
  /** What the last run or removal has to say, or null. */
  note: string | null;
}

export interface Copies {
  state(): CopiesState;
  subscribe(listener: () => void): () => void;
  /** The RAWs among `ids` that have no copy. */
  lacking(ids: readonly string[]): string[];
  /** Every RAW of the project without a copy. */
  allLacking(): string[];
  has(ids: readonly string[]): boolean;
  /** Make a copy of each of `ids` that lacks one, first asking to keep the
   *  project's catalogue on this computer when it isn't. */
  make(ids: readonly string[]): Promise<void>;
  stop(): void;
  remove(ids: readonly string[]): Promise<void>;
  /** After asking: every copy of the project, or of the other projects. */
  removeAll(): Promise<void>;
  removeElsewhere(): Promise<void>;
  setOnly(only: boolean): void;
  /** About how much room copies of `count` photos take, as "1.2 GB". */
  estimate(count: number): string;
  dispose(): void;
}

export function createCopies(api: SafelightAPI): Copies {
  const { useCatalogStore, useProjectStore, useSettings } = api.stores;
  const { offlineCopies, isRawName } = api.library;
  const { t } = api.i18n;

  let state: CopiesState = { list: null, run: null, only: false, note: null };
  let withCopy = new Set<string>();
  let running: AbortController | null = null;
  let counted = 0;
  let disposed = false;
  const listeners = new Set<() => void>();

  const set = (change: Partial<CopiesState>) => {
    if (disposed) return;
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };

  const filterGrid = () => {
    const ids = withCopy;
    api.registerGridFilter(
      state.only
        ? { id: FILTER_ID, reads: [], test: (photo) => ids.has(photo.id), onClear: () => setOnly(false) }
        : { id: FILTER_ID, reads: [], test: () => true },
    );
  };

  const setOnly = (only: boolean) => {
    if (only === state.only) return;
    set({ only });
    filterGrid();
  };

  const count = async () => {
    const turn = ++counted;
    const { root, opening } = useProjectStore.getState();
    const list = await offlineCopies.list().catch((error: unknown) => {
      console.error("[offline-copies] the copies couldn't be counted:", error);
      return null;
    });
    if (turn !== counted || opening || disposed) return;
    withCopy = new Set(root ? (list?.ids ?? []) : []);
    set({ list });
    if (state.only) {
      if (withCopy.size === 0) setOnly(false);
      else filterGrid();
    }
  };

  const raws = (): CatalogPhoto[] => useCatalogStore.getState().photos.filter((photo) => isRawName(photo.filename));

  const lacking = (ids: readonly string[]) => {
    const wanted = new Set(ids);
    return raws().flatMap(({ id }) => (wanted.has(id) && !withCopy.has(id) ? [id] : []));
  };

  /** Whether the project's catalogue is kept on this computer, asking to. */
  const keptHere = async (): Promise<boolean> => {
    if (api.project.isKeptOnThisComputer()) return true;
    const agreed = await api.ui.confirmDialog({
      title: t("Keep this project's catalogue on this computer?"),
      message: t(
        "The catalogue holds your ratings and edits, and it is in the folder with the photos, so it goes away with the drive. To open “{name}” without the drive, Safelight needs to keep the catalogue on this computer from now on. The photos stay where they are. Ratings and edits you make here are no longer saved in the folder, so another computer that opens it won't see them. You can move the catalogue back to the folder later, from this panel.",
        { name: useProjectStore.getState().name },
      ),
      confirmLabel: t("Keep it here and make copies"),
    });
    return agreed && (await api.project.keepOnThisComputer());
  };

  const outcome = ({ failed, full }: { failed: string[]; full: boolean }): string | null => {
    if (full) return t("The disk is full. The copies made so far are kept.");
    return failed.length > 0 ? t("{count} photos couldn't be copied.", { count: failed.length }) : null;
  };

  let shownProject = useProjectStore.getState().root;
  let shownCount = useCatalogStore.getState().photos.length;
  const unsubscribe = [
    useProjectStore.subscribe((now, before) => {
      if (now.root === before.root && now.opening === before.opening) return;
      if (now.root !== shownProject && !now.opening) {
        shownProject = now.root;
        if (!running) set({ note: null });
      }
      if (!now.opening) void count();
    }),
    useCatalogStore.subscribe(({ photos }) => {
      if (photos.length === shownCount) return;
      shownCount = photos.length;
      if (!useProjectStore.getState().opening) void count();
    }),
  ];
  filterGrid();
  void count();

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    lacking,
    allLacking: () => lacking(raws().map((photo) => photo.id)),
    has: (ids) => ids.some((id) => withCopy.has(id)),

    async make(ids) {
      if (running) return;
      const wanted = lacking(ids);
      if (wanted.length === 0) return;
      const run = new AbortController();
      running = run;
      set({ note: null });
      try {
        if (!(await keptHere())) return;
        set({ run: { done: 0, total: wanted.length } });
        const made = await offlineCopies.make(wanted, {
          signal: run.signal,
          onProgress: (done, total) => set({ run: { done, total } }),
        });
        set({ note: outcome(made) });
      } catch (error) {
        console.error("[offline-copies] making copies failed:", error);
        set({ note: t("The copies couldn't be made.") });
      } finally {
        running = null;
        set({ run: null });
        await count();
      }
    },

    stop: () => running?.abort(),

    async remove(ids) {
      await offlineCopies.remove(ids);
      await count();
    },

    async removeAll() {
      const { list } = state;
      if (!list || list.count === 0) return;
      const agreed = await api.ui.confirmDialog({
        title: t("Remove this project's offline copies?"),
        message: t(
          "Removes {count} copies and frees {size}. Your photos, ratings and edits stay. Without the copies, these photos can only be edited while their folder is there.",
          { count: list.count, size: sizeText(list.bytes) },
        ),
        confirmLabel: t("Remove copies"),
      });
      if (!agreed) return;
      await offlineCopies.remove();
      set({ note: null });
      await count();
    },

    async removeElsewhere() {
      const elsewhere = state.list?.elsewhere;
      if (!elsewhere || elsewhere.count === 0) return;
      const agreed = await api.ui.confirmDialog({
        title: t("Remove every project's offline copies?"),
        message: t(
          "Removes {count} copies of all your projects, this one included, and frees {size}. Your photos, ratings and edits stay.",
          {
            count: elsewhere.count + (state.list?.count ?? 0),
            size: sizeText(elsewhere.bytes + (state.list?.bytes ?? 0)),
          },
        ),
        confirmLabel: t("Remove copies"),
      });
      if (!agreed) return;
      await offlineCopies.removeEverywhere();
      await count();
    },

    setOnly,
    estimate: (photos) => sizeText(copiesEstimate(photos, useSettings.getState().rawCacheMaxEdge, state.list)),

    dispose() {
      disposed = true;
      running?.abort();
      for (const off of unsubscribe) off();
      listeners.clear();
    },
  };
}
