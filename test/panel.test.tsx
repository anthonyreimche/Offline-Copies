// The Offline Copies panel and what activate() registers, against the fake API.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { activate, deactivate } from "../src/index";
import { fakeApi, type Rig } from "./support/fake-api";

afterEach(() => {
  cleanup();
  deactivate();
  vi.restoreAllMocks();
});

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));

async function setup(prepare: (rig: Rig) => void = () => {}) {
  const rig = fakeApi();
  prepare(rig);
  activate(rig.api);
  render(React.createElement(rig.panels[0].component));
  await flush();
  return rig;
}

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const press = async (name: string | RegExp) => {
  fireEvent.click(button(name));
  await flush();
};

describe("the panel", () => {
  it("counts the project's RAWs that have a copy, and the space the copies take", async () => {
    await setup((rig) => {
      rig.openProject(["a.NEF", "b.NEF", "c.jpg"]);
      rig.addVirtualCopy("a.NEF");
      rig.copied.add("a.NEF");
    });
    expect(button(/^With a copy/).textContent).toBe("With a copy 1 of 2");
    expect(screen.getByText("40 MB on this computer")).toBeTruthy();
  });

  it("makes nothing until it is asked to", async () => {
    const rig = await setup((r) => r.openProject(["a.NEF"]));
    expect(rig.made).toEqual([]);
  });

  it("copies the selected RAWs that lack a copy", async () => {
    const rig = await setup((r) => {
      r.openProject(["a.NEF", "b.NEF", "c.jpg", "d.NEF"]);
      r.copied.add("a.NEF");
      r.select("a.NEF", "b.NEF", "c.jpg");
    });
    expect(button("Copy selected photos").title).toContain("about 40 MB");
    await press("Copy selected photos");
    expect(rig.made).toEqual([["b.NEF"]]);
    expect(button(/^With a copy/).textContent).toBe("With a copy 2 of 3");
    expect(button("Copy selected photos").disabled).toBe(true);
  });

  it("copies every RAW, showing how far it is, and stops when asked", async () => {
    let end = () => {};
    let signal: AbortSignal | undefined;
    const rig = await setup((r) => {
      r.openProject(["a.NEF", "b.NEF", "c.NEF"]);
      r.say.make = (ids, options) => {
        signal = options.signal;
        options.onProgress?.(1, 3);
        return new Promise((resolve) => (end = () => resolve({ made: [ids[0]], failed: [], notRaw: [], full: false })));
      };
    });
    await press("Copy all photos");
    expect(rig.made).toEqual([["a.NEF", "b.NEF", "c.NEF"]]);
    expect(screen.getByText("1 of 3")).toBeTruthy();
    expect(button("Remove all").disabled).toBe(true);

    await press("Stop");
    expect(signal?.aborted).toBe(true);
    end();
    await flush();
    expect(button("Copy all photos").disabled).toBe(false);
    expect(button(/^With a copy/).textContent).toBe("With a copy 1 of 3");
  });

  it("says how many couldn't be copied, and when the disk is full", async () => {
    const rig = await setup((r) => {
      r.openProject(["a.NEF", "b.NEF"]);
      r.say.make = async () => ({ made: [], failed: ["a.NEF", "b.NEF"], notRaw: [], full: false });
    });
    await press("Copy all photos");
    expect(screen.getByText("2 photos couldn't be copied.")).toBeTruthy();
    rig.say.make = async () => ({ made: [], failed: ["a.NEF"], notRaw: [], full: true });
    await press("Copy all photos");
    expect(screen.getByText("The disk is full. The copies made so far are kept.")).toBeTruthy();
  });

  it("says so when making copies fails outright", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await setup((r) => {
      r.openProject(["a.NEF"]);
      r.say.make = async () => Promise.reject(new Error("no"));
    });
    await press("Copy all photos");
    expect(screen.getByText("The copies couldn't be made.")).toBeTruthy();
  });

  it("makes no copies while the folder is away, and says why", async () => {
    await setup((r) => r.openProject(["a.NEF"], { away: true }));
    expect(button("Copy all photos").disabled).toBe(true);
    expect(button("Copy all photos").title).toMatch(/Connect its drive/);
  });

  it("moves a kept catalogue back to the folder, and offers it no more", async () => {
    const rig = await setup((r) => r.openProject(["a.NEF"]));
    await press("Move the catalogue back…");
    expect(rig.project.getState().keptOnThisComputer).toBe(false);
    expect(screen.queryByRole("button", { name: "Move the catalogue back…" })).toBeNull();
  });

  it("doesn't offer it for a catalogue in the folder or a library source's, and waits for the folder", async () => {
    const rig = await setup((r) => r.openProject(["a.NEF"], { kept: false }));
    expect(screen.queryByRole("button", { name: "Move the catalogue back…" })).toBeNull();
    await act(async () => rig.openProject(["a.NEF"], { away: true }));
    expect(button("Move the catalogue back…").disabled).toBe(true);
    rig.sources.push({ id: "s", name: "Server", extensionId: "x", open: true });
    await act(async () => rig.openProject(["a.NEF"]));
    expect(screen.queryByRole("button", { name: "Move the catalogue back…" })).toBeNull();
  });

  it("removes every copy of the project once agreed", async () => {
    const rig = await setup((r) => {
      r.openProject(["a.NEF", "b.NEF"]);
      r.copied.add("a.NEF").add("b.NEF");
      r.say.confirm = false;
    });
    await press("Remove all");
    expect(rig.confirms[0].message).toMatch(/2 copies and frees 80 MB/);
    expect(rig.copied.size).toBe(2);
    rig.say.confirm = true;
    await press("Remove all");
    expect(rig.copied.size).toBe(0);
    expect(button("Remove all").disabled).toBe(true);
  });

  it("shows what other projects' copies take, with no project open too, and removes everything", async () => {
    const rig = await setup((r) => Object.assign(r.elsewhere, { count: 30, bytes: 1.2 * 1024 ** 3 }));
    expect(screen.queryByText("This project")).toBeNull();
    expect(screen.getByText("30 copies, 1.2 GB")).toBeTruthy();
    await press("Remove everything");
    expect(rig.elsewhere.count).toBe(0);
    expect(screen.queryByText("Other projects")).toBeNull();
  });

  it("counts again when another project opens or a photo leaves the catalogue", async () => {
    const rig = await setup((r) => {
      r.openProject(["a.NEF"]);
      r.copied.add("a.NEF").add("b.NEF");
    });
    await act(async () => rig.openProject(["b.NEF", "c.NEF"]));
    await flush();
    expect(button(/^With a copy/).textContent).toBe("With a copy 1 of 2");
    await act(async () => rig.removePhoto("b.NEF"));
    await flush();
    expect(button(/^With a copy/).textContent).toBe("With a copy 0 of 1");
  });
});

describe("keeping the catalogue on this computer", () => {
  it("asks before the first copy, saying what it changes, and makes nothing on Cancel", async () => {
    const rig = await setup((r) => {
      r.openProject(["a.NEF"], { kept: false });
      r.say.confirm = false;
    });
    await press("Copy all photos");
    expect(rig.confirms).toHaveLength(1);
    expect(rig.confirms[0].message).toMatch(/“Shoot”.*another computer.*move the catalogue back/s);
    expect(rig.project.getState().keptOnThisComputer).toBe(false);
    expect(rig.made).toEqual([]);

    rig.say.confirm = true;
    await press("Copy all photos");
    expect(rig.project.getState().keptOnThisComputer).toBe(true);
    expect(rig.made).toEqual([["a.NEF"]]);
  });

  it("doesn't ask again once it is kept", async () => {
    const rig = await setup((r) => r.openProject(["a.NEF"]));
    await press("Copy all photos");
    expect(rig.confirms).toEqual([]);
  });
});

describe("the grid", () => {
  const item = (rig: Rig, id: string) => rig.menu.find((m) => m.id.endsWith(id))!;

  it("shows only the photos with a copy, virtual copies too, until told otherwise", async () => {
    const rig = await setup((r) => {
      r.openProject(["a.NEF", "b.NEF"]);
      r.addVirtualCopy("a.NEF");
      r.copied.add("a.NEF");
    });
    await press(/^With a copy/);
    expect(rig.visible()).toEqual(["a.NEF", "a.NEF#copy"]);
    await press(/^With a copy/);
    expect(rig.visible()).toHaveLength(3);
    await press(/^With a copy/);
    await act(async () => rig.clearFilters());
    expect(rig.visible()).toHaveLength(3);
  });

  it("shows every photo again once the last copy is gone", async () => {
    const rig = await setup((r) => {
      r.openProject(["a.NEF", "b.NEF"]);
      r.copied.add("a.NEF");
    });
    await press(/^With a copy/);
    await press("Remove all");
    expect(rig.visible()).toHaveLength(2);
  });

  it("makes and removes copies from the menu, offering only what applies", async () => {
    const rig = await setup((r) => r.openProject(["a.NEF", "b.jpg"]));
    const make = item(rig, "make");
    const remove = item(rig, "remove");
    expect([make.enabled?.(["a.NEF"]), make.enabled?.(["b.jpg"]), remove.enabled?.(["a.NEF"])]).toEqual([true, false, false]);
    await act(async () => make.onClick(["a.NEF"]));
    await flush();
    expect([make.enabled?.(["a.NEF"]), remove.enabled?.(["a.NEF"])]).toEqual([false, true]);
    await act(async () => remove.onClick(["a.NEF"]));
    await flush();
    expect(rig.copied.size).toBe(0);
  });

  it("offers no copy while the folder is away", async () => {
    const rig = await setup((r) => r.openProject(["a.NEF"], { away: true }));
    expect(item(rig, "make").enabled?.(["a.NEF"])).toBe(false);
  });
});

it("stops the copies under way when the extension stops", async () => {
  let signal: AbortSignal | undefined;
  await setup((r) => {
    r.openProject(["a.NEF"]);
    r.say.make = (_ids, options) => {
      signal = options.signal;
      return new Promise(() => {});
    };
  });
  await press("Copy all photos");
  deactivate();
  expect(signal?.aborted).toBe(true);
});
