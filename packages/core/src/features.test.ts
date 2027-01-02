import { describe, expect, it, vi } from "vitest";
import {
  PUBLIC_SOURCES,
  PUBLIC_STYLES,
  addSource,
  changeSource,
  createDefaultSource,
  createEmptyStyle,
  createExportHtml,
  deleteSource,
  downloadGlyphsMetadata,
  downloadSpriteMetadata,
  ensureStyleValidity,
  exportBaseName,
  fetchSourceCatalog,
  formatGlobalStateValue,
  getGlobalStateVariables,
  getLayerPropertyNames,
  glyphsMetadataUrl,
  parseGlobalStateValue,
  serializeExportStyle,
  setGlobalStateVariables,
  setStyleMetadataProperty,
  setStyleProperty,
  setStyleSectionProperty,
  sourceEditorMode,
  spriteSources,
  validateStyle,
} from "./index";

function jsonResponse(body: unknown, ok = true) {
  return { ok, json: async () => body } as unknown as Response;
}

describe("样式根属性与全局变量", () => {
  it("setStyleProperty / setStyleSectionProperty / setStyleMetadataProperty 不修改入参并可删除字段", () => {
    const style = createEmptyStyle();
    const named = setStyleProperty(style, "name", "My Style");
    expect(named.name).toBe("My Style");
    expect(style.name).toBeUndefined();
    expect("name" in setStyleProperty(named, "name", undefined)).toBe(false);

    const withLight = setStyleSectionProperty(named, "light", "intensity", 0.5);
    expect((withLight as any).light).toEqual({ intensity: 0.5 });
    expect((withLight as any).light).not.toBe((named as any).light);
    expect((setStyleSectionProperty(withLight, "light", "intensity", undefined) as any).light).toEqual({});

    const withMeta = setStyleMetadataProperty(named, "maputnik:renderer", "mlgljs");
    expect((withMeta.metadata as any)["maputnik:renderer"]).toBe("mlgljs");
    expect((setStyleMetadataProperty(withMeta, "maputnik:renderer", undefined) as any).metadata).toBeUndefined();
  });

  it("畸形根分区/metadata/state 编辑时重建干净对象，不展开下标垃圾键", () => {
    const sections = ["light", "terrain", "sky", "transition", "projection"] as const;
    for (const bad of ["bad", ["bad"], 123, null] as const) {
      const malformed = { ...createEmptyStyle(), metadata: bad, state: bad, light: bad } as any;
      for (const section of sections) {
        const next = setStyleSectionProperty(malformed, section, "updated", 1) as any;
        expect(next[section]).toEqual({ updated: 1 });
        expect(next[section]["0"]).toBeUndefined();
      }
      expect(malformed.light).toBe(bad);
      const withMeta = setStyleMetadataProperty(malformed, "maputnik:renderer", "mlgljs") as any;
      expect(withMeta.metadata).toEqual({ "maputnik:renderer": "mlgljs" });
      expect(withMeta.metadata["0"]).toBeUndefined();
      expect(malformed.metadata).toBe(bad);
      expect((setStyleMetadataProperty(malformed, "maputnik:renderer", undefined) as any).metadata).toBeUndefined();
      // 根 state 畸形时不能把字符串字符或数组元素展开成伪变量
      expect(getGlobalStateVariables(malformed)).toEqual([]);
    }
    const validMeta = { ...createEmptyStyle(), metadata: { keep: 1, "maputnik:renderer": "ol" } } as any;
    expect((setStyleMetadataProperty(validMeta, "maputnik:renderer", undefined) as any).metadata).toEqual({ keep: 1 });
  });

  it("全局状态条目畸形时跳过无效条目，重建时移除", () => {
    const style = {
      ...createEmptyStyle(),
      state: { good: { default: 1 }, badString: "bad", badNull: null, badNumber: 2, badArray: ["x"] },
    } as any;
    expect(getGlobalStateVariables(style)).toEqual([{ key: "good", value: 1 }]);
    const next = setGlobalStateVariables(style, [...getGlobalStateVariables(style), { key: "added", value: true }]);
    expect((next as any).state).toEqual({ good: { default: 1 }, added: { default: true } });
    expect(Object.keys((next as any).state)).toEqual(["good", "added"]);
  });

  it("全局状态变量读写与值解析", () => {
    const vars = [
      { key: "primary", value: "#ff0000" },
      { key: "level", value: 3 },
      { key: " ", value: "ignored" },
    ];
    const style = setGlobalStateVariables(createEmptyStyle(), vars);
    expect((style as any).state).toEqual({ primary: { default: "#ff0000" }, level: { default: 3 } });
    expect(getGlobalStateVariables(style)).toEqual([
      { key: "primary", value: "#ff0000" },
      { key: "level", value: 3 },
    ]);
    expect(setGlobalStateVariables(style, [])).not.toHaveProperty("state");
    expect(formatGlobalStateValue("plain")).toBe("plain");
    expect(formatGlobalStateValue(5)).toBe("5");
    // 可被 JSON.parse 解析的字符串加引号展示，避免与数字/布尔值混淆
    expect(formatGlobalStateValue("123")).toBe('"123"');
    expect(formatGlobalStateValue("true")).toBe('"true"');
    expect(parseGlobalStateValue(formatGlobalStateValue("123"))).toBe("123");
    expect(parseGlobalStateValue("true")).toBe(true);
    expect(parseGlobalStateValue("not-json")).toBe("not-json");
  });

  it("全局状态变量可保留 __proto__ 等原型属性名且不污染原型", () => {
    const style = setGlobalStateVariables(createEmptyStyle(), [
      { key: "__proto__", value: { marker: 1 } },
      { key: "constructor", value: 2 },
    ]);
    const state = (style as any).state;
    expect(Object.getPrototypeOf(state)).toBe(Object.prototype);
    expect(Object.prototype.hasOwnProperty.call(state, "__proto__")).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(state, "constructor")).toBe(true);
    expect(getGlobalStateVariables(style)).toEqual([
      { key: "__proto__", value: { marker: 1 } },
      { key: "constructor", value: 2 },
    ]);
    expect(JSON.parse(JSON.stringify(style)).state).toEqual({
      ["__proto__"]: { default: { marker: 1 } },
      constructor: { default: 2 },
    });
  });
});

describe("数据源管理与编辑模式", () => {
  it("addSource / changeSource / deleteSource", () => {
    const style = createEmptyStyle();
    const added = addSource(style, "vec", { type: "vector", url: "https://example.com/tiles.json" } as any);
    expect((added.sources as any).vec.url).toBe("https://example.com/tiles.json");
    expect(style.sources).toEqual({});
    const changed = changeSource(added, "vec", { type: "vector", url: "https://example.com/v2.json" } as any);
    expect((changed.sources as any).vec.url).toBe("https://example.com/v2.json");
    const removed = deleteSource(changed, "vec");
    expect(removed.sources).toEqual({});
    expect((changed.sources as any).vec).toBeTruthy();
  });

  it("畸形 sources 根字段下增删改 source 可恢复为合法对象且不抛错", () => {
    const nullSources = ensureStyleValidity({
      version: 8, id: "null-sources", sources: null, layers: [],
    } as any);
    expect(deleteSource(nullSources, "x").sources).toEqual({});
    const fixed = addSource(nullSources, "fresh", { type: "vector", url: "https://example.com/t.json" } as any);
    expect(Object.keys(fixed.sources)).toEqual(["fresh"]);
    expect(nullSources.sources).toBeNull();

    const arraySources = ensureStyleValidity({
      version: 8, id: "array-sources", sources: [{ type: "geojson", data: {} }] as any, layers: [],
    } as any);
    const changed = changeSource(arraySources, "fresh", { type: "geojson", data: {} } as any);
    expect(Object.keys(changed.sources)).toEqual(["fresh"]);
    expect((changed.sources as any)["0"]).toBeUndefined();
    expect(sourceEditorMode(null as any)).toBeNull();
    expect(sourceEditorMode(123 as any)).toBeNull();
    expect(sourceEditorMode([] as any)).toBeNull();
  });

  it("sourceEditorMode 识别所有源码编辑器模式", () => {
    expect(sourceEditorMode({ type: "vector", url: "https://x/t.json" } as any)).toBe("tilejson_vector");
    expect(sourceEditorMode({ type: "vector", tiles: ["https://x/{z}/{x}/{y}.pbf"] } as any)).toBe("tile_vector");
    expect(sourceEditorMode({ type: "vector", url: "pmtiles://https://x/a.pmtiles" } as any)).toBe("pmtiles_vector");
    expect(sourceEditorMode({ type: "vector", url: "https://x/a.pmtiles" } as any)).toBe("pmtiles_vector");
    expect(sourceEditorMode({ type: "raster", tiles: ["a"] } as any)).toBe("tile_raster");
    expect(sourceEditorMode({ type: "raster", url: "a" } as any)).toBe("tilejson_raster");
    expect(sourceEditorMode({ type: "raster-dem", tiles: ["a"] } as any)).toBe("tilexyz_raster-dem");
    expect(sourceEditorMode({ type: "raster-dem", url: "a" } as any)).toBe("tilejson_raster-dem");
    expect(sourceEditorMode({ type: "geojson", data: "https://x/a.geojson" } as any)).toBe("geojson_url");
    expect(sourceEditorMode({ type: "geojson", data: { type: "FeatureCollection", features: [] } } as any)).toBe("geojson_json");
    expect(sourceEditorMode({ type: "image", url: "a", coordinates: [] } as any)).toBe("image");
    expect(sourceEditorMode({ type: "video", urls: [], coordinates: [] } as any)).toBe("video");
    expect(sourceEditorMode({ type: "geojson", data: "" } as any)).toBe("geojson_json");
    expect(sourceEditorMode({ type: "geojson", data: "   " } as any)).toBe("geojson_json");
  });

  it("createDefaultSource 为各种模式生成合法默认源", () => {
    for (const mode of ["geojson_json", "geojson_url", "tilejson_vector", "tile_vector", "tilejson_raster", "tile_raster", "tilejson_raster-dem", "tilexyz_raster-dem", "pmtiles_vector", "image", "video"] as const) {
      const source = createDefaultSource(mode, "http:");
      expect(sourceEditorMode(source)).toBeTruthy();
      if (mode !== "geojson_json") expect(JSON.stringify(source)).toContain("http://localhost:3000");
      const style = createEmptyStyle();
      style.sources = { source };
      expect(validateStyle(style).validationErrors, mode).toEqual([]);
    }
    expect(sourceEditorMode(createDefaultSource("geojson_json", "http:"))).toBe("geojson_json");
    expect((createDefaultSource("tile_vector") as any).type).toBe("vector");
    expect((createDefaultSource("tile_raster") as any).tileSize).toBe(512);
    expect(createDefaultSource("tilexyz_raster-dem", "http:")).not.toHaveProperty("scheme");
  });

  it("createDefaultSource 切换模式只继承同类字段，不泄漏 url/tiles 等无关字段", () => {
    const prev = {
      type: "vector",
      url: "https://example.com/tiles.json",
      tiles: ["https://example.com/{z}/{x}/{y}.pbf"],
      minzoom: 3,
      maxzoom: 11,
      scheme: "tms",
      tileSize: 256,
      cluster: true,
    };
    expect(createDefaultSource("geojson_json", "https:", prev)).toEqual({
      type: "geojson",
      data: "",
      cluster: true,
    });
    expect(createDefaultSource("geojson_url", "https:", prev)).toEqual({
      type: "geojson",
      data: "https://localhost:3000/geojson.json",
    });
    expect(createDefaultSource("pmtiles_vector", "https:", prev)).toEqual({
      type: "vector",
      url: "https://localhost:3000/file.pmtiles",
    });
    expect(createDefaultSource("tilejson_vector", "https:", prev)).toEqual({
      type: "vector",
      url: "https://example.com/tiles.json",
    });
    expect(createDefaultSource("tilejson_vector", "https:", { type: "raster", tiles: ["a"] } as any)).toEqual({
      type: "vector",
      url: "https://localhost:3000/tilejson.json",
    });
    expect(createDefaultSource("tile_vector", "https:", prev)).toEqual({
      type: "vector",
      tiles: ["https://example.com/{z}/{x}/{y}.pbf"],
      minzoom: 3,
      maxzoom: 11,
      scheme: "tms",
    });
    expect(createDefaultSource("tile_vector", "https:", { type: "vector", url: "https://example.com/x.json" } as any)).toEqual({
      type: "vector",
      tiles: ["https://localhost:3000/{x}/{y}/{z}.pbf"],
      minzoom: 0,
      maxzoom: 14,
      scheme: "xyz",
    });
    expect(createDefaultSource("tile_raster", "https:", { type: "vector", url: "https://example.com/x.json" } as any)).toEqual({
      type: "raster",
      tiles: ["https://localhost:3000/{x}/{y}/{z}.png"],
      minzoom: 0,
      maxzoom: 14,
      scheme: "xyz",
      tileSize: 512,
    });
    expect(createDefaultSource("tile_raster", "https:", { ...prev, scheme: "tms" } as any)).toMatchObject({
      tiles: prev.tiles,
      minzoom: 3,
      maxzoom: 11,
      scheme: "tms",
      tileSize: 256,
    });
    expect(createDefaultSource("tilejson_raster", "https:", prev)).toEqual({
      type: "raster",
      url: "https://example.com/tiles.json",
    });
    expect(createDefaultSource("tilejson_raster-dem", "https:", prev)).toEqual({
      type: "raster-dem",
      url: "https://example.com/tiles.json",
    });
    expect(createDefaultSource("tilexyz_raster-dem", "https:", prev)).toEqual({
      type: "raster-dem",
      tiles: prev.tiles,
      minzoom: 3,
      maxzoom: 11,
      tileSize: 256,
    });
    expect(createDefaultSource("image", "https:", prev)).toEqual({
      type: "image",
      url: "https://localhost:3000/image.png",
      coordinates: [[0, 0], [0, 0], [0, 0], [0, 0]],
    });
    expect(createDefaultSource("video", "https:", prev)).toEqual({
      type: "video",
      urls: ["https://localhost:3000/movie.mp4"],
      coordinates: [[0, 0], [0, 0], [0, 0], [0, 0]],
    });
  });
});

describe("源目录字段与过滤器补全", () => {
  it("fetchSourceCatalog 同时解析 vector_layers 的 id 与 fields", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({
      vector_layers: [
        { id: "water", fields: { class: "String", name: "String" } },
        { id: "road", fields: { type: "String" } },
      ],
    }));
    const style = createEmptyStyle();
    style.sources = { vec: { type: "vector", url: "https://example.com/tiles.json" } } as any;
    style.sources.plain = { type: "geojson", data: { type: "FeatureCollection", features: [] } } as any;

    const catalog = await fetchSourceCatalog(style, fetchMock as unknown as typeof fetch);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(catalog.vec.layers).toEqual(["water", "road"]);
    expect(catalog.vec.fields).toEqual({ water: ["class", "name"], road: ["type"] });
    expect(catalog.vec.catalogLoaded).toBe(true);
    expect(catalog.plain.layers).toEqual([]);
    expect(getLayerPropertyNames(catalog, "vec", "water")).toEqual(["class", "name"]);
    expect(getLayerPropertyNames(catalog, "vec", "missing")).toEqual(["class", "name", "type"]);
    expect(getLayerPropertyNames(catalog, "missing")).toEqual([]);
  });

  it("vector_layers 与数据源 ID 为 prototype 同名键时仍可安全读取目录", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({
      vector_layers: [
        { id: "constructor", fields: { class: "String" } },
        { id: "toString", fields: { label: "String" } },
        { id: "__proto__", fields: { secret: "String" } },
      ],
    }));
    const style = createEmptyStyle();
    style.sources = {} as any;
    Object.defineProperty(style.sources, "__proto__", {
      value: { type: "vector", url: "https://example.com/proto.json" },
      enumerable: true,
      writable: true,
      configurable: true,
    });

    const catalog = await fetchSourceCatalog(style, fetchMock as unknown as typeof fetch);
    expect(Object.prototype.hasOwnProperty.call(catalog, "__proto__")).toBe(true);
    const entry = catalog["__proto__"];
    expect(entry.layers).toEqual(["constructor", "toString", "__proto__"]);
    expect(entry.catalogLoaded).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(entry.fields, "__proto__")).toBe(true);
    expect(entry.fields!.__proto__).toEqual(["secret"]);
    expect(entry.fields!.constructor).toEqual(["class"]);
    expect(entry.fields!.toString).toEqual(["label"]);
    expect(getLayerPropertyNames(catalog, "__proto__", "constructor")).toEqual(["class"]);
    expect(getLayerPropertyNames(catalog, "__proto__", "toString")).toEqual(["label"]);
    expect(getLayerPropertyNames(catalog, "__proto__", "__proto__")).toEqual(["secret"]);
    expect(getLayerPropertyNames(catalog, "__proto__", "missing")).toEqual(["class", "label", "secret"]);
    expect(getLayerPropertyNames(catalog, "toString", "constructor")).toEqual([]);
  });
});

describe("字体与精灵 metadata 抓取", () => {
  it("glyphsMetadataUrl 兼容 fontstacks.json 与路径替换", () => {
    expect(glyphsMetadataUrl("https://fonts.example.com/font/{fontstack}/{range}.pbf"))
      .toBe("https://fonts.example.com/font.json");
    expect(glyphsMetadataUrl("https://fonts.example.com/{fontstack}/{range}.pbf"))
      .toBe("https://fonts.example.com/fontstacks.json");
    expect(glyphsMetadataUrl("https://fonts.example.com/{fontstack}/{range}"))
      .toBe("https://fonts.example.com/.json");
    expect(glyphsMetadataUrl("")).toBeNull();
  });

  it("downloadGlyphsMetadata 去重并容错", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(["A", "B", "A", 3]));
    expect(await downloadGlyphsMetadata("https://x/font/{fontstack}/{range}.pbf", fetchMock as any))
      .toEqual(["A", "B"]);
    const failMock = vi.fn(async () => jsonResponse(null, false));
    expect(await downloadGlyphsMetadata("https://x/font/{fontstack}/{range}.pbf", failMock as any)).toEqual([]);
    expect(await downloadGlyphsMetadata("", fetchMock as any)).toEqual([]);
  });

  it("downloadSpriteMetadata 解析 @2x 优先、校验字段并生成 id", async () => {
    const urlCalls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      urlCalls.push(url);
      if (url.endsWith("a@2x.json")) {
        return jsonResponse({ invalid: { x: 0, y: 0, width: 0, height: 1, pixelRatio: 1 } });
      }
      if (url.endsWith("a.json")) {
        return jsonResponse({ airport: { x: 0, y: 0, width: 20, height: 20, pixelRatio: 2 } });
      }
      if (url.endsWith("b@2x.json")) return jsonResponse(null, false);
      if (url.endsWith("b.json")) {
        return jsonResponse({ park: { x: 1, y: 2, width: 10, height: 12, pixelRatio: 1, sdf: true } });
      }
      return jsonResponse(null, false);
    });
    const sprites = await downloadSpriteMetadata([
      { id: "default", url: "https://x/sprites/a" },
      { id: "extra", url: "https://x/sprites/b" },
    ], fetchMock as any);
    expect(sprites).toEqual([
      { id: "airport", x: 0, y: 0, width: 20, height: 20, pixelRatio: 2, imageUrl: "https://x/sprites/a.png" },
      { id: "extra:park", x: 1, y: 2, width: 10, height: 12, pixelRatio: 1, sdf: true, imageUrl: "https://x/sprites/b.png" },
    ]);
    expect(urlCalls).toContain("https://x/sprites/a@2x.json");
    expect(spriteSources("https://x/s")).toEqual([{ id: "default", url: "https://x/s" }]);
    expect(spriteSources(undefined)).toEqual([]);
  });
});

describe("导出与公共配置", () => {
  it("serializeExportStyle 规整 tokens、createExportHtml 生成独立 HTML", () => {
    const style = createEmptyStyle();
    style.name = "My Demo Style!";
    style.metadata = { "maputnik:renderer": "mlgljs", "maputnik:openmaptiles_access_token": "secret-token" } as any;
    style.sources = { openmaptiles: { type: "vector", url: "https://api.maptiler.com/tiles.json?key={key}" } } as any;
    const text = serializeExportStyle(style);
    expect(text).toContain("https://api.maptiler.com/tiles.json?key=secret-token");
    expect(text).not.toContain("maputnik:openmaptiles_access_token");
    expect(exportBaseName(style)).toBe("my_demo_style");
    expect(exportBaseName(createEmptyStyle())).toBeTruthy();
    const html = createExportHtml(style, { maplibreVersion: "6.0.0" });
    expect(html).toContain("<title>My Demo Style!</title>");
    expect(html).toContain("maplibre-gl@6.0.0/dist/maplibre-gl.mjs");
    expect(html).toContain("new NavigationControl()");
    // 跨平台文件名：移除 / \ : ? 等非法字符，并处理 Windows 保留设备名
    style.name = "报告 A/B: v2?";
    expect(exportBaseName(style)).toBe("报告_ab_v2");
    style.name = "CON";
    expect(exportBaseName(style)).toBe("_con");
    style.name = "NUL";
    expect(exportBaseName(style)).toBe("_nul");
    style.name = "";
    (style as any).id = "bad/id:1";
    expect(exportBaseName(style)).toBe("badid1");
  });

  it("createExportHtml 转义样式内容中的 </script>，避免提前闭合内联脚本", () => {
    const style = createEmptyStyle();
    style.name = "Demo </script><script>alert(1)</script>";
    const html = createExportHtml(style);
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain("<title>Demo &lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>");
    expect(html).toContain("\\u003c/script>\\u003cscript>alert(1)\\u003c/script>");
    const start = html.indexOf("style: ") + "style: ".length;
    const end = html.indexOf(",\n    });", start);
    expect(JSON.parse(html.slice(start, end)).name).toBe(style.name);
  });

  it("畸形样式名导出时回退到 ID / 默认标题且不抛错", () => {
    for (const bad of [{ x: 1 }, 123, ["a", "b"], null] as any[]) {
      const style = { ...createEmptyStyle(), id: "bad/id:1", name: bad } as any;
      expect(exportBaseName(style)).toBe("badid1");
      expect(JSON.parse(serializeExportStyle(style)).name).toEqual(bad);
      expect(createExportHtml(style)).toContain("<title>Map</title>");
      const idless = { ...createEmptyStyle(), id: undefined, name: bad } as any;
      expect(exportBaseName(idless)).toBe("style");
    }
    const objectId = { ...createEmptyStyle(), id: { x: 1 }, name: ["a", "b"] } as any;
    expect(exportBaseName(objectId)).toBe("style");
  });

  it("公共样式与公共源配置包含上游条目", () => {
    expect(PUBLIC_STYLES.length).toBeGreaterThan(10);
    expect(PUBLIC_STYLES[0].id).toBe("0-empty-style");
    expect(Object.keys(PUBLIC_SOURCES)).toContain("openmaptiles");
  });
});