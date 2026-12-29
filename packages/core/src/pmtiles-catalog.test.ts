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

  it("原始 .pmtiles URL 也按 PMTiles 源读取目录，不走 TileJSON fetch", async () => {
    const style: any = {
      version: 8,
      sources: {
        pm: { type: "vector", url: "https://example.com/raw.pmtiles?token=1" },
      },
      layers: [],
    };
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    const catalog = await fetchSourceCatalog(style, fetchImpl);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(getTileJson).toHaveBeenCalledWith("");
    expect(catalog.pm.layers).toEqual(["roads", "water"]);
    expect(catalog.pm.catalogLoaded).toBe(true);
  });
});
