// Offline Copies in the interface's language. Its text is keyed by the English:
// the panel and its dialogues read it through api.i18n, and what it registers
// Safelight translates under the same keys.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "../safelight.json";
import { activate, deactivate } from "../src/index";
import { fakeApi, type Messages, type Rig } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Messages => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
const forms = (entry: Messages[string]) => (typeof entry === "string" ? [entry] : Object.values(entry));

afterEach(() => {
  cleanup();
  deactivate();
  vi.restoreAllMocks();
});

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));
const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await flush();
};

async function show(rig: Rig) {
  activate(rig.api);
  render(React.createElement(rig.panels[0].component));
  await flush();
}

/** Every key the extension shows: what it registers, and the panel through a first
 *  copy, a run, each outcome and each removal. */
async function shownKeys(): Promise<Set<string>> {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const keys = new Set<string>([manifest.name]);
  const rig = fakeApi();
  rig.openProject(["a.NEF", "b.NEF"], { kept: false });
  Object.assign(rig.elsewhere, { count: 2, bytes: 100 });
  await show(rig);
  for (const p of rig.panels) keys.add(p.title);
  for (const m of rig.menu) if (typeof m.label === "string") keys.add(m.label);

  let end = () => {};
  rig.say.make = () => new Promise((resolve) => (end = () => resolve({ made: ["a.NEF"], failed: ["b.NEF"], notRaw: [], full: false })));
  await press("Copy all photos");
  end();
  await flush();
  await press(/^With a copy/);
  rig.say.make = async () => ({ made: [], failed: [], notRaw: [], full: true });
  await press("Copy all photos");
  rig.say.make = () => Promise.reject(new Error("no"));
  await press("Copy all photos");
  rig.say.confirm = false;
  await press("Remove all");
  await press("Remove everything");
  await act(async () => rig.project.setState({ folderAway: true, keptOnThisComputer: true }));
  rig.asked.forEach((key) => keys.add(key));
  return keys;
}

describe("Offline Copies in other languages", () => {
  it("declares the languages it ships", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
  });

  it("translates every key it shows, in every language, with the same placeholders", async () => {
    const keys = [...(await shownKeys())].sort();
    const plurals = Object.keys(locale("en"));
    for (const code of manifest.languages.available) {
      const table = locale(code);
      const wanted = code === "en" ? plurals : keys;
      expect(wanted.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of wanted) for (const text of forms(table[k])) expect(placeholders(text), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("counts one photo as one in English", async () => {
    const rig = fakeApi({ messages: locale("en") });
    rig.openProject(["a.NEF"]);
    rig.say.make = async () => ({ made: [], failed: ["a.NEF"], notRaw: [], full: false });
    await show(rig);
    await press("Copy all photos");
    expect(screen.getByText("1 photo couldn't be copied.")).toBeTruthy();
  });

  it("draws the panel in the language in use", async () => {
    const fr = locale("fr") as Record<string, string>;
    const rig = fakeApi({ language: "fr", messages: fr });
    rig.openProject(["a.NEF"]);
    await show(rig);
    expect(screen.getByRole("button", { name: fr["Copy all photos"] })).toBeTruthy();
    expect(screen.queryByText("This project")).toBeNull();
  });
});
