// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StyleSpecificationWithId } from "@maputnik/core";
import {
  PmtilesEndpoint,
  buildPmtilesTileJson,
  clearPmtilesEndpoints,
  getPmtilesArchiveUrl,
  matchPmtilesRequest,
  rewritePmtilesSources,
} from "./pmtiles";

const archiveMock = vi.hoisted(() => ({
  header: vi.fn(async () => ({
    tileType: 1,
    minLon: 11,
    minLat: 43,
    maxLon: 12,
    maxLat: 44,
    centerLon: 11.5,
    centerLat: 43.5,
    centerZoom: 3,
    minZoom: 0,
    maxZoom: 15,
  })),
  metadata: vi.fn(async () => ({
    name: "Mock PMTiles",
    attribution: "Mock attribution",
    vector_layers: [
      { id: "earth", fields: { name: "String" } },
      { id: "water" },
    ],
  })),
  tile: vi.fn(async () => ({ data: new Uint8Array([1, 2, 3]) })),
  constructors: [] as string[],
}));

vi.mock("pmtiles", () => ({
  PMTiles: class {
    constructor(public url: string) {
      archiveMock.constructors.push(url);
    }
    getHeader = archiveMock.header;
    getMetadata = archiveMock.metadata;
    getZxy = archiveMock.tile;
  },
}));

beforeEach(() => {
  archiveMock.header.mockClear();
  archiveMock.metadata.mockClear();
  archiveMock.tile.mockClear();
  archiveMock.constructors.length = 0;
  clearPmtilesEndpoints();
});

describe("getPmtilesArchiveUrl", () => {
  it("识别 pmtiles:// 协议与路径以 .pmtiles 结尾的原始 URL", () => {
    expect(getPmtilesArchiveUrl("pmtiles://https://example.com/a.pmtiles")).toBe(
      "https://example.com/a.pmtiles",
    );
    expect(getPmtilesArchiveUrl("https://example.com/a.pmtiles?token=1")).toBe(
      "https://example.com/a.pmtiles?token=1",
    );
    expect(getPmtilesArchiveUrl("/tiles/a.pmtiles")).toBe("/tiles/a.pmtiles");
    expect(getPmtilesArchiveUrl("https://example.com/tilejson.json")).toBeUndefined();
    expect(getPmtilesArchiveUrl("")).toBeUndefined();
    expect(getPmtilesArchiveUrl(null)).toBeUndefined();
  });
});

describe("rewritePmtilesSources", () => {
  function makeStyle(url: string): StyleSpecificationWithId {
    return {
      version: 8,
      sources: {
        pm: { type: "vector", url, attribution: "Mock" },
        other: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      },
      layers: [],
    } as any;
  }

  it("native 模式改写为 pmtiles:// 绝对地址，且不修改原样式", () => {
    const style = makeStyle("https://example.com/a.pmtiles");
    const result = rewritePmtilesSources(style, "native");
    expect(result.urls).toEqual(["https://example.com/a.pmtiles"]);
    expect((result.style.sources.pm as any).url).toBe("pmtiles://https://example.com/a.pmtiles");
    expect((result.style.sources.pm as any).attribution).toBe("Mock");
    expect((result.style.sources.other as any).url).toBeUndefined();
    expect((style.sources.pm as any).url).toBe("https://example.com/a.pmtiles");
  });

  it("raw 模式改写为原始 .pmtiles 地址", () => {
    const style = makeStyle("pmtiles://https://example.com/a.pmtiles");
    const result = rewritePmtilesSources(style, "raw");
    expect(result.urls).toEqual(["https://example.com/a.pmtiles"]);
    expect((result.style.sources.pm as any).url).toBe("https://example.com/a.pmtiles");
    expect((style.sources.pm as any).url).toBe("pmtiles://https://example.com/a.pmtiles");
  });

  it("畸形 sources 根字段与原始值条目不抛错，仍保留合法 PMTiles 源改写", () => {
    const nullStyle: any = { version: 8, sources: null, layers: [] };
    const nullResult = rewritePmtilesSources(nullStyle, "native");
    expect(nullResult.urls).toEqual([]);
    expect(nullResult.style).toBe(nullStyle);
    for (const sources of [[], "bad-root"]) {
      expect(rewritePmtilesSources({ version: 8, sources, layers: [] } as any, "raw").urls).toEqual([]);
    }
    const mixed: any = {
      version: 8,
      sources: {
        bad: 123,
        empty: null,
        pm: { type: "vector", url: "https://example.com/a.pmtiles" },
      },
      layers: [],
    };
    const result = rewritePmtilesSources(mixed, "native");
    expect(result.urls).toEqual(["https://example.com/a.pmtiles"]);
    expect((result.style.sources as any).bad).toBe(123);
    expect((result.style.sources as any).pm.url).toBe("pmtiles://https://example.com/a.pmtiles");
  });

  it("源 ID 为 __proto__ 时改写仍作为自有属性保留", () => {
    const style: any = {
      version: 8,
      sources: { other: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
      layers: [],
    };
    Object.defineProperty(style.sources, "__proto__", {
      value: { type: "vector", url: "https://example.com/p.pmtiles" },
      enumerable: true,
      writable: true,
      configurable: true,
    });
    const result = rewritePmtilesSources(style, "native");
    expect(Object.prototype.hasOwnProperty.call(result.style.sources, "__proto__")).toBe(true);
    expect((result.style.sources as any)["__proto__"].url).toBe("pmtiles://https://example.com/p.pmtiles");
    expect((Object.getPrototypeOf(result.style.sources)).url).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(style.sources, "__proto__")).toBe(true);
  });

  it("已符合目标形式时返回原样式引用，且普通源不收集 URL", () => {
    const style = makeStyle("pmtiles://https://example.com/a.pmtiles");
    const result = rewritePmtilesSources(style, "native");
    expect(result.urls).toEqual(["https://example.com/a.pmtiles"]);
    expect(result.style).toBe(style);
    expect(rewritePmtilesSources(makeStyle("https://example.com/t.json"), "raw")).toEqual({
      style: expect.any(Object),
      urls: [],
    });
  });
});

describe("buildPmtilesTileJson", () => {
  it("按 PMTiles header/metadata 生成 TileJSON，并保留归档 query", () => {
    const json = buildPmtilesTileJson(
      "https://example.com/a.pmtiles?token=abc",
      {
        tileType: 1,
        minLon: 11,
        minLat: 43,
        maxLon: 12,
        maxLat: 44,
        centerLon: 11.5,
        centerLat: 43.5,
        centerZoom: 3,
        minZoom: 0,
        maxZoom: 15,
      },
      {
        name: "Mock PMTiles",
        attribution: "Mock attribution",
        vector_layers: [{ id: "earth" }],
      },
    );
    expect(json.tiles).toEqual([
      "https://example.com/a.pmtiles/{z}/{x}/{y}.mvt?token=abc",
    ]);
    expect(json.bounds).toEqual([11, 43, 12, 44]);
    expect(json.center).toEqual([11.5, 43.5, 3]);
    expect(json.minzoom).toBe(0);
    expect(json.maxzoom).toBe(15);
    expect(json.vector_layers).toEqual([{ id: "earth" }]);
    expect(json.name).toBe("Mock PMTiles");
    expect(json.attribution).toBe("Mock attribution");
  });
});

describe("matchPmtilesRequest", () => {
  const urls = ["https://example.com/tiles/a.pmtiles"];

  it("匹配归档地址与瓦片地址（可带扩展名和 query）", () => {
    expect(matchPmtilesRequest("https://example.com/tiles/a.pmtiles", urls)).toEqual({
      rawUrl: "https://example.com/tiles/a.pmtiles",
      kind: "tilejson",
    });
    expect(
      matchPmtilesRequest("https://example.com/tiles/a.pmtiles/3/4/5.mvt?x=1", urls),
    ).toEqual({
      rawUrl: "https://example.com/tiles/a.pmtiles",
      kind: "tile",
      z: 3,
      x: 4,
      y: 5,
    });
    expect(
      matchPmtilesRequest("https://example.com/tiles/a.pmtiles/3/4/5", urls),
    ).toEqual({
      rawUrl: "https://example.com/tiles/a.pmtiles",
      kind: "tile",
      z: 3,
      x: 4,
      y: 5,
    });
  });

  it("不匹配其它域名、路径或不完整瓦片地址", () => {
    expect(matchPmtilesRequest("https://other.com/tiles/a.pmtiles", urls)).toBeNull();
    expect(matchPmtilesRequest("https://example.com/tiles/a.pmtiles/3/4", urls)).toBeNull();
    expect(matchPmtilesRequest("https://example.com/tiles/b.pmtiles", urls)).toBeNull();
  });
});

describe("PmtilesEndpoint", () => {
  it("默认通过 PMTiles 读取归档并缓存 TileJSON", async () => {
    const endpoint = new PmtilesEndpoint("https://example.com/endpoint.pmtiles");
    const first = await endpoint.getTileJson();
    const second = await endpoint.getTileJson();
    expect(first).toBe(second);
    expect(archiveMock.constructors).toEqual(["https://example.com/endpoint.pmtiles"]);
    expect(archiveMock.header).toHaveBeenCalledTimes(1);
    expect(archiveMock.metadata).toHaveBeenCalledTimes(1);

    const tileJsonResponse = await endpoint.getTileJsonResponse();
    expect(tileJsonResponse.status).toBe(200);
    expect(tileJsonResponse.headers.get("content-type")).toBe("application/json");
    const body = await tileJsonResponse.json();
    expect(body.vector_layers[0].id).toBe("earth");

    const tileResponse = await endpoint.getTileResponse(1, 2, 3);
    expect(tileResponse.headers.get("content-type")).toBe("application/vnd.mapbox-vector-tile");
    const bytes = new Uint8Array(await tileResponse.arrayBuffer());
    expect([...bytes]).toEqual([1, 2, 3]);
  });

  it("支持注入自定义归档实现，并在无瓦片时返回空 200 响应", async () => {
    const archive = {
      getHeader: vi.fn(async () => ({ tileType: 1, minZoom: 0, maxZoom: 2 })),
      getMetadata: vi.fn(async () => ({})),
      getZxy: vi.fn(async () => undefined),
    };
    const endpoint = new PmtilesEndpoint("https://example.com/empty.pmtiles", archive);
    const response = await endpoint.getTileResponse(0, 0, 0);
    expect(response.status).toBe(200);
    expect((await response.arrayBuffer()).byteLength).toBe(0);
    expect(archive.getZxy).toHaveBeenCalledWith(0, 0, 0, undefined);
  });
});
