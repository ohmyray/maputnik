import { afterEach, describe, expect, it, vi } from "vitest";

const getTileJson = vi.fn(async () => ({
  vector_layers: [
    { id: "roads", fields: { class: "String", lanes: "Number" } },
    { id: "water" },
  ],
}));

vi.mock("pmtiles", () => ({
  PMTiles: class {
    constructor(public url: string) {}
    getTileJson = getTileJson;
  },
}));

import { fetchSourceCatalog } from "./index";

afterEach(() => {
  getTileJson.mockClear();
});

describe("PMTiles source 目录", () => {
  it("通过 pmtiles:// 协议读取 TileJSON 的 vector_layers 与 fields", async () => {
    const style: any = {
      version: 8,
      sources: {
        pm: { type: "vector", url: "pmtiles://https://example.com/data.pmtiles" },
      },
      layers: [],
    };
    const catalog = await fetchSourceCatalog(style, vi.fn() as unknown as typeof fetch);
    expect(getTileJson).toHaveBeenCalledWith("");
    expect(catalog.pm.layers).toEqual(["roads", "water"]);
    expect(catalog.pm.fields?.roads).toEqual(["class", "lanes"]);
    expect(catalog.pm.catalogLoaded).toBe(true);
  });
});
