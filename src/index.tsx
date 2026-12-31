// Offline Copies, a Safelight extension (GPL-3.0-or-later).
//
// The entry point: Safelight imports dist/index.js and calls activate() once
// with the API, scoped to this extension.

import { createCopies, EXTENSION_ID, type Copies } from "./copies";
import { CopiesPanel } from "./Panel";
import { initRuntime, React } from "./rt";
import type { SafelightAPI } from "./safelight";

export const PANEL_ID = `${EXTENSION_ID}.panel`;

let copies: Copies | null = null;

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  const current = createCopies(host);
  copies = current;
  host.registerPanel({
    id: PANEL_ID,
    title: "Offline Copies",
    component: () => <CopiesPanel copies={current} />,
    defaultDock: { module: "library", direction: "left", order: 6, width: 260, height: 260 },
    modules: ["library"],
  });
  host.registerGridMenuItem({
    id: `${EXTENSION_ID}.make`,
    label: "Make offline copies",
    order: 60,
    enabled: (ids) => !host.project.isFolderAway() && current.state().run === null && current.lacking(ids).length > 0,
    onClick: (ids) => void current.make(ids),
  });
  host.registerGridMenuItem({
    id: `${EXTENSION_ID}.remove`,
    label: "Remove offline copies",
    order: 61,
    enabled: (ids) => current.state().run === null && current.has(ids),
    onClick: (ids) => void current.remove(ids),
  });
}

export function deactivate(): void {
  copies?.dispose();
  copies = null;
}
