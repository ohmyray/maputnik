import { describe, expect, it, vi } from "vitest";
import { Context } from "cordis";
import { SpecService, StyleService, assetCatalogPlugin } from "./index";
import type { StyleSpecificationWithId } from "@maputnik/core";
import { ensureStyleValidity } from "@maputnik/core";

function makeStyle(): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "test-style",
    sources: { vec: { type: "vector", url: "https://example.com/tiles.json" } as any },
    layers: [{ id: "water", type: "fill", source: "vec", "source-layer": "water" } as any],
  } as any);
}

function makeCtx() {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: makeStyle() });
  return ctx;
}

function jsonResponse(body: unknown, ok = true) {
  return { ok, json: async () => body } as unknown as Response;
}

describe("StyleService 根属性、数据源与过滤器字段", () => {
  it("根属性、子对象、metadata 修改都进入历史并可撤销", () => {
    const ctx = makeCtx();
    ctx.style.setStyleProperty("name", "Renamed");
    ctx.style.setStyleSectionProperty("light", "intensity", 0.4);
    ctx.style.setStyleSectionProperty("projection", "type", "globe");
    ctx.style.setStyleMetadataProperty("maputnik:openmaptiles_access_token", "abc");
    expect(ctx.style.style.name).toBe("Renamed");
    expect((ctx.style.style as any).light).toEqual({ intensity: 0.4 });
    expect((ctx.style.style as any).projection).toEqual({ type: "globe" });
    expect((ctx.style.style.metadata as any)["maputnik:openmaptiles_access_token"]).toBe("abc");

    ctx.style.setStyleProperty("name", undefined);
    expect("name" in ctx.style.style).toBe(false);
    ctx.style.undo();
    expect(ctx.style.style.name).toBe("Renamed");
  });

  it("数据源增删改通过统一提交流程", () => {
    const ctx = makeCtx();
    ctx.style.addSource("geo", { type: "geojson", data: { type: "FeatureCollection", features: [] } } as any);
    expect(Object.keys(ctx.style.style.sources)).toEqual(["vec", "geo"]);
    ctx.style.changeSource("geo", { type: "geojson", data: "https://example.com/a.geojson" } as any);
    expect((ctx.style.style.sources as any).geo.data).toBe("https://example.com/a.geojson");
    ctx.style.deleteSource("geo");
    expect(Object.keys(ctx.style.style.sources)).toEqual(["vec"]);
    expect(ctx.style.canUndo).toBe(true);
  });

  it("全局状态变量读写", () => {
    const ctx = makeCtx();
    expect(ctx.style.getGlobalStateVariables()).toEqual([]);
    ctx.style.setGlobalStateVariables([{ key: "primary", value: "#fff" }]);
    expect((ctx.style.style as any).state).toEqual({ primary: { default: "#fff" } });
    expect(ctx.style.getGlobalStateVariables()).toEqual([{ key: "primary", value: "#fff" }]);
    ctx.style.setGlobalStateVariables([]);
    expect("state" in ctx.style.style).toBe(false);
  });

  it("sourceCatalog 携带 fields，getFilterProperties 按 source-layer 补全", () => {
    const ctx = makeCtx();
    ctx.style.setSourceCatalog({
      vec: {
        ...(ctx.style.style.sources.vec as any),
        layers: ["water", "road"],
        fields: { water: ["class", "name"], road: ["kind"] },
        catalogLoaded: true,
      },
    });
    expect(ctx.style.sourceCatalog.vec.fields).toEqual({ water: ["class", "name"], road: ["kind"] });
    expect(ctx.style.getFilterProperties(0)).toEqual(["class", "name"]);
  });

  it("sourceCatalog 合并 TileJSON 目录与地图运行时探测目录，可独立清空", () => {
    const ctx = makeCtx();
    const changed = vi.fn();
    ctx.on("style/sources", changed);
    ctx.style.setSourceCatalog({
      vec: {
        ...(ctx.style.style.sources.vec as any),
        layers: ["water"],
        fields: { water: ["name"] },
        catalogLoaded: true,
      },
    });
    ctx.style.setMapSourceCatalog({
      vec: {
        layers: ["water", "road"],
        fields: { water: ["name", "class"], road: ["kind"] },
      },
    });
    expect(changed).toHaveBeenCalledTimes(2);
    expect(ctx.style.sourceCatalog.vec.layers).toEqual(["water", "road"]);
    expect(ctx.style.sourceCatalog.vec.fields).toEqual({
      water: ["name", "class"],
      road: ["kind"],
    });
    // 相同内容不重复派发事件
    ctx.style.setMapSourceCatalog({
      vec: {
        layers: ["water", "road"],
        fields: { water: ["name", "class"], road: ["kind"] },
      },
    });
    expect(changed).toHaveBeenCalledTimes(2);

    ctx.style.setMapSourceCatalog({});
    expect(changed).toHaveBeenCalledTimes(3);
    expect(ctx.style.sourceCatalog.vec.layers).toEqual(["water"]);
    expect(ctx.style.sourceCatalog.vec.fields).toEqual({ water: ["name"] });
  });
});

describe("SpecService 精灵目录", () => {
  it("setSpriteCatalog 同时更新枚举与预览目录", () => {
    const ctx = makeCtx();
    const changed = vi.fn();
    ctx.on("spec/changed", changed);
    ctx.spec.setSpriteCatalog([
      { id: "airport", x: 0, y: 0, width: 10, height: 10, pixelRatio: 1, imageUrl: "https://x/a.png" },
    ]);
    expect(ctx.spec.spriteCatalog).toHaveLength(1);
    expect(ctx.spec.sprites).toEqual(["airport"]);
    expect(ctx.spec.getFieldSpec("symbol", "icon-image").values).toEqual(["airport"]);
    expect(changed).toHaveBeenCalledTimes(1);
    ctx.spec.setSprites(["custom"]);
    expect(ctx.spec.spriteCatalog).toEqual([]);
    expect(ctx.spec.sprites).toEqual(["custom"]);
  });
});

describe("assetCatalogPlugin", () => {
  it("按 glyphs / sprite 抓取字体与精灵目录，并在未变化时跳过", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("https://fonts.example.com/")) return jsonResponse(["Open Sans Regular", "Noto Sans"]);
      if (url.endsWith("sprite@2x.json")) return jsonResponse(null, false);
      if (url.endsWith("sprite.json")) {
        return jsonResponse({ airport: { x: 0, y: 0, width: 12, height: 12, pixelRatio: 1 } });
      }
      return jsonResponse(null, false);
    });
    const ctx = makeCtx();
    ctx.style.updateStyle({
      ...ctx.style.style,
      glyphs: "https://fonts.example.com/font/{fontstack}/{range}.pbf",
      sprite: "https://cdn.example.com/sprite",
    }, { addRevision: false });
    ctx.plugin(assetCatalogPlugin, { fetchImpl: fetchMock as unknown as typeof fetch });
    await vi.waitFor(() => {
      expect(ctx.spec.fonts).toEqual(["Open Sans Regular", "Noto Sans"]);
      expect(ctx.spec.sprites).toEqual(["airport"]);
    });
    expect(fetchMock).toHaveBeenCalledTimes(3); // fonts.json + sprite @2x.json + sprite .json
  });

  it("清除 glyphs / sprite 时清空目录；过期请求不会覆盖较新结果", async () => {
    let resolveSlow: (value: Response) => void = () => {};
    const fetchMock = vi.fn((url: string) => {
      if (url.includes("slow")) {
        return new Promise<Response>(resolve => { resolveSlow = resolve; });
      }
      return Promise.resolve(jsonResponse(["Fast Font"]));
    });
    const ctx = makeCtx();
    ctx.style.updateStyle({ ...ctx.style.style, glyphs: "https://slow.example.com/{fontstack}/{range}.pbf" }, { addRevision: false });
    ctx.plugin(assetCatalogPlugin, { fetchImpl: fetchMock as unknown as typeof fetch });
    await Promise.resolve();
    ctx.style.updateStyle({ ...ctx.style.style, glyphs: "https://fast.example.com/{fontstack}/{range}.pbf" }, { addRevision: false });
    await vi.waitFor(() => expect(ctx.spec.fonts).toEqual(["Fast Font"]));
    resolveSlow(jsonResponse(["Stale Font"]));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(ctx.spec.fonts).toEqual(["Fast Font"]);

    ctx.style.updateStyle({ ...ctx.style.style, glyphs: undefined, sprite: undefined }, { addRevision: false });
    await vi.waitFor(() => {
      expect(ctx.spec.fonts).toEqual([]);
      expect(ctx.spec.sprites).toEqual([]);
    });
  });
});