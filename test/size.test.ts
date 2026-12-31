import { describe, expect, it } from "vitest";
import { copiesEstimate, sizeText } from "../src/size";

const MB = 1024 ** 2;

describe("sizeText", () => {
  it.each([
    [820 * 1024, "820 KB"],
    [41.6 * MB, "42 MB"],
    [3.44 * 1024 * MB, "3.4 GB"],
    [1010 * MB, "1.0 GB"],
    [25 * 1024 * MB, "25 GB"],
  ])("writes %d bytes as %s", (bytes, text) => expect(sizeText(bytes)).toBe(text));
});

describe("copiesEstimate", () => {
  it("goes by the copies there are", () => {
    expect(copiesEstimate(10, 3072, { count: 2, bytes: 60 * MB })).toBe(300 * MB);
  });

  it("goes by the size copies are made at before there are any", () => {
    expect(copiesEstimate(1, 3072, null)).toBe(40 * MB);
    expect(copiesEstimate(9, 2048, { count: 0, bytes: 0 })).toBe(160 * MB);
  });
});
