// A stand-in Safelight API over real React and zustand, with only what this
// extension uses. The copies are kept in a map, as core's list tells them.

import * as React from "react";
import { create } from "zustand";
import type {
  ButtonProps,
  CatalogPhoto,
  GridFilterContribution,
  GridMenuItemContribution,
  ListProps,
  ListRowProps,
  PanelContribution,
  ProgressBarProps,
  RowProps,
  SafelightAPI,
  SectionProps,
  StackProps,
  TextProps,
} from "../../src/safelight";

type Values = Readonly<Record<string, string | number>>;
export type Messages = Readonly<Record<string, string | { one?: string; other: string }>>;

export const COPY_BYTES = 40 * 1024 ** 2;

function photoOf(filename: string, copyOf?: string): CatalogPhoto {
  return { id: copyOf ? `${filename}#copy` : filename, filename, copyOf } as unknown as CatalogPhoto;
}

export function fakeApi({ language = "en", messages = {} as Messages } = {}) {
  const asked = new Set<string>();
  const t = (key: string, values?: Values) => {
    asked.add(key);
    const entry = messages[key] ?? key;
    const plural = new Intl.PluralRules(language).select(Number(values?.count ?? 0)) === "one";
    const text = typeof entry === "string" ? entry : plural ? (entry.one ?? entry.other) : entry.other;
    return text.replace(/\{(\w+)\}/g, (token, name: string) => String(values?.[name] ?? token));
  };
  const panels: PanelContribution[] = [];
  const menu: GridMenuItemContribution[] = [];
  const filters = new Map<string, GridFilterContribution>();
  const confirms: { title: string; message: string; confirmLabel?: string }[] = [];
  const copied = new Set<string>();
  /** Names whose copy was made before the RAW changed. */
  const outdated = new Set<string>();
  const elsewhere = { count: 0, bytes: 0 };
  const made: string[][] = [];
  const sources: { id: string; name: string; extensionId: string; open: boolean }[] = [];
  /** How core's make and the person's answers come out. */
  const say = {
    confirm: true,
    make: async (
      ids: readonly string[],
      _options: { onProgress?: (done: number, total: number) => void; signal?: AbortSignal },
    ) => ({ made: [...ids], failed: [] as string[], notRaw: [] as string[], full: false }),
  };

  const catalog = create<{ photos: CatalogPhoto[]; selectedIds: Set<string> }>()(() => ({ photos: [], selectedIds: new Set() }));
  const project = create<{ root: object | null; name: string; opening: boolean; folderAway: boolean; keptOnThisComputer: boolean }>()(
    () => ({ root: null, name: "", opening: false, folderAway: false, keptOnThisComputer: false }),
  );
  const settings = create(() => ({ rawCacheMaxEdge: 3072 }));

  const el = (tag: string, kit: string) => (props: { children?: React.ReactNode }) =>
    React.createElement(tag, { "data-kit": kit }, props.children);
  const ui = {
    Button: ({ children, onClick, disabled, title }: ButtonProps) =>
      React.createElement("button", { onClick, disabled, title }, children),
    List: ({ children, ariaLabel }: ListProps) => React.createElement("ul", { "aria-label": ariaLabel }, children),
    ListRow: ({ label, detail, onClick, disabled, title, selected }: ListRowProps) =>
      React.createElement("li", null, React.createElement("button", { onClick, disabled, title, "aria-current": selected }, label, " ", detail)),
    ProgressBar: ({ value, label }: ProgressBarProps) =>
      React.createElement("div", { role: "progressbar", "aria-label": label, "aria-valuenow": value }),
    Row: el("div", "Row") as (p: RowProps) => React.ReactElement,
    Stack: el("div", "Stack") as (p: StackProps) => React.ReactElement,
    Text: el("p", "Text") as (p: TextProps) => React.ReactElement,
    Section: ({ title, right, children }: SectionProps) =>
      React.createElement("section", null, React.createElement("h3", null, title), right, children),
    confirmDialog: async (options: (typeof confirms)[number]) => {
      confirms.push(options);
      return say.confirm;
    },
  };

  const api = {
    react: React,
    i18n: { t, useT: () => t, language: () => language },
    ui,
    stores: { useCatalogStore: catalog, useProjectStore: project, useSettings: settings },
    catalog: {
      useTargetPhotos: () => {
        const photos = catalog((s) => s.photos);
        const ids = catalog((s) => s.selectedIds);
        return photos.filter((p) => ids.has(p.id));
      },
    },
    project: {
      isKeptOnThisComputer: () => project.getState().keptOnThisComputer,
      keepOnThisComputer: async () => {
        project.setState({ keptOnThisComputer: true });
        return true;
      },
      useKeptOnThisComputer: () => project((s) => s.keptOnThisComputer),
      moveCatalogueToFolder: async () => {
        project.setState({ keptOnThisComputer: false });
        return true;
      },
      isFolderAway: () => project.getState().folderAway,
      useFolderAway: () => project((s) => s.folderAway),
    },
    library: {
      useSources: () => sources,
      isRawName: (name: string) => /\.nef$/i.test(name),
      offlineCopies: {
        make: async (ids: readonly string[], options: Parameters<typeof say.make>[1]) => {
          made.push([...ids]);
          const result = await say.make(ids, options);
          for (const id of result.made) {
            copied.add(id);
            outdated.delete(id);
          }
          return result;
        },
        list: async () => ({
          ids: catalog.getState().photos.flatMap((p) => (copied.has(p.filename) && !outdated.has(p.filename) ? [p.id] : [])),
          outdated: catalog.getState().photos.flatMap((p) => (outdated.has(p.filename) ? [p.id] : [])),
          count: copied.size,
          bytes: copied.size * COPY_BYTES,
          elsewhere: { ...elsewhere },
        }),
        remove: async (ids?: readonly string[]) => {
          if (ids) for (const id of ids) copied.delete(id);
          else copied.clear();
        },
        removeEverywhere: async () => {
          copied.clear();
          Object.assign(elsewhere, { count: 0, bytes: 0 });
        },
      },
    },
    registerPanel: (p: PanelContribution) => void panels.push(p),
    registerGridMenuItem: (m: GridMenuItemContribution) => void menu.push(m),
    registerGridFilter: (f: GridFilterContribution) => void filters.set(f.id, f),
  } as unknown as SafelightAPI;

  return {
    api,
    asked,
    panels,
    menu,
    confirms,
    copied,
    outdated,
    elsewhere,
    sources,
    made,
    say,
    project,
    openProject(names: string[], { kept = true, away = false } = {}) {
      catalog.setState({ photos: names.map((n) => photoOf(n)), selectedIds: new Set() });
      project.setState({ root: {}, name: "Shoot", keptOnThisComputer: kept, folderAway: away });
    },
    /** Another program saves over a RAW, and Safelight reads it again. */
    resave: (name: string, fileRevision: string) => {
      if (copied.has(name)) outdated.add(name);
      catalog.setState((s) => ({ photos: s.photos.map((p) => (p.filename === name ? { ...p, fileRevision } : p)) }));
    },
    addVirtualCopy: (name: string) => catalog.setState((s) => ({ photos: [...s.photos, photoOf(name, name)] })),
    removePhoto: (id: string) => catalog.setState((s) => ({ photos: s.photos.filter((p) => p.id !== id) })),
    select: (...ids: string[]) => catalog.setState({ selectedIds: new Set(ids) }),
    /** The grid as the filter leaves it. */
    visible: () =>
      catalog.getState().photos.flatMap((p) => ([...filters.values()].every((f) => f.test(p)) ? [p.id] : [])),
    clearFilters: () => filters.forEach((f) => f.onClear?.()),
  };
}

export type Rig = ReturnType<typeof fakeApi>;
