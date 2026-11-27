import { describe, expect, it } from "vitest";
import { collectLocalStyles, type StyleStorage } from "./migrate";

function fakeStorage(entries: Record<string, string>): StyleStorage {
  const keys = Object.keys(entries);
  return {
    length: keys.length,
    key: index => keys[index] ?? null,
    getItem: key => entries[key] ?? null,
  };
}

describe("collectLocalStyles", () => {
  it("collects stored styles and ignores other keys", () => {
    const storage = fakeStorage({
      "maputnik:latest_style": "demo",
      "maputnik:style:demo": JSON.stringify({ version: 8, id: "demo" }),
      "i18nextLng": "en",
    });

    expect(collectLocalStyles(storage)).toEqual([
      { id: "demo", style: { version: 8, id: "demo" } },
    ]);
  });

  it("skips entries that are not valid JSON", () => {
    const storage = fakeStorage({
      "maputnik:style:broken": "{not json",
      "maputnik:style:ok": JSON.stringify({ version: 8 }),
    });

    expect(collectLocalStyles(storage).map(entry => entry.id)).toEqual(["ok"]);
  });

  it("returns nothing for an empty storage", () => {
    expect(collectLocalStyles(fakeStorage({}))).toEqual([]);
  });
});
