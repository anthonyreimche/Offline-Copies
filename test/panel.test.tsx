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

describe("a RAW that another program changed", () => {
  const withCopies = (r: Rig) => {
    r.openProject(["a.NEF", "b.NEF"]);
    r.copied.add("a.NEF").add("b.NEF");
  };
  const resave = async (rig: Rig, name: string, revision: string) => {
    await act(async () => rig.resave(name, revision));
    await flush();
  };

  it("gets a new copy once it is read again, without asking, and only it does", async () => {
    const rig = await setup(withCopies);
    await resave(rig, "a.NEF", "1.a");
    expect(rig.made).toEqual([["a.NEF"]]);
    expect(rig.confirms).toEqual([]);
    expect(button(/^With a copy/).textContent).toBe("With a copy 2 of 2");
    await resave(rig, "a.NEF", "2.b");
    expect(rig.made).toEqual([["a.NEF"], ["a.NEF"]]);
  });

  it("gets one as its project opens, when it changed while closed", async () => {
    const rig = await setup((r) => {
      withCopies(r);
      r.outdated.add("b.NEF");
    });
    expect(rig.made).toEqual([["b.NEF"]]);
  });

  it("gets none when it had none", async () => {
    const rig = await setup((r) => r.openProject(["a.NEF"]));
    await resave(rig, "a.NEF", "1.a");
    expect(rig.made).toEqual([]);
  });

  it("is said to have none where a new one couldn't be made, and isn't tried again until it changes", async () => {
    const rig = await setup(withCopies);
    rig.say.make = async (ids) => ({ made: [], failed: [...ids], notRaw: [], full: false });
    await resave(rig, "a.NEF", "1.a");
    expect(button(/^With a copy/).textContent).toBe("With a copy 1 of 2");
    expect(screen.getByText("1 photos couldn't be copied.")).toBeTruthy();
    await act(async () => rig.removePhoto("b.NEF"));
    await flush();
    expect(rig.made).toHaveLength(1);
    await resave(rig, "a.NEF", "2.b");
    expect(rig.made).toHaveLength(2);
  });

  it("waits for the folder while it is away", async () => {
    const rig = await setup((r) => {
      withCopies(r);
      r.outdated.add("a.NEF");
      r.project.setState({ folderAway: true });
    });
    expect(rig.made).toEqual([]);
    await act(async () => rig.project.setState({ folderAway: false }));
    await flush();
    expect(rig.made).toEqual([["a.NEF"]]);
  });

  it("waits for the copies under way", async () => {
    let end = () => {};
    const rig = await setup((r) => {
      r.openProject(["a.NEF", "b.NEF"]);
      r.copied.add("a.NEF");
      r.say.make = (ids) => new Promise((resolve) => (end = () => resolve({ made: [...ids], failed: [], notRaw: [], full: false })));
    });
    await press("Copy all photos");
    await resave(rig, "a.NEF", "1.a");
    expect(rig.made).toEqual([["b.NEF"]]);
    end();
    await flush();
    expect(rig.made).toEqual([["b.NEF"], ["a.NEF"]]);
  });

  it("leaves the rest for when its project is open again once another is opened", async () => {
    const names = Array.from({ length: 9 }, (_, i) => `p${i}.NEF`);
    const outdate = (r: Rig) => {
      for (const name of names) r.copied.add(name) && r.outdated.add(name);
      r.openProject(names);
    };
    let end = () => {};
    const rig = await setup((r) => {
      outdate(r);
      r.say.make = (ids) => new Promise((resolve) => (end = () => resolve({ made: [...ids], failed: [], notRaw: [], full: false })));
    });
    await act(async () => rig.openProject(["other.NEF"]));
    end();
    await flush();
    expect(rig.made).toHaveLength(1);
    await act(async () => outdate(rig));
    await flush();
    expect(rig.made).toHaveLength(2);
    expect(rig.made[1]).toEqual(names.slice(0, 8));
  });

  it("is copied a few at a time with others, so the old copies don't all wait on the disk beside the new", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `p${i}.NEF`);
    const rig = await setup((r) => {
      r.openProject(names);
      for (const name of names) r.copied.add(name) && r.outdated.add(name);
    });
    await flush();
    expect(rig.made.map((ids) => ids.length)).toEqual([8, 8, 4]);
    expect(rig.made.flat()).toEqual(names);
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
