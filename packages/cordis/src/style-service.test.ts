import { afterEach, describe, expect, it, vi } from "vitest";
import { Context } from "cordis";
import { SpecService, StyleService, sourceCatalogPlugin } from "./index";
import type { IStyleStore, StyleSpecificationWithId } from "@maputnik/core";
import { createEmptyStyle, ensureStyleValidity } from "@maputnik/core";

function makeStyle(layers: any[] = [], sources: any = {}): StyleSpecificationWithId {
  return ensureStyleValidity({ version: 8, id: "test-style", sources, layers } as any);
}

function makeCtx(options: { initialStyle?: StyleSpecificationWithId; store?: IStyleStore } = {}) {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, {
    initialStyle: options.initialStyle ?? makeStyle(),
    store: options.store,
  });
  return ctx;
}

const demoStyle = () =>
  makeStyle(
    [
      { id: "bg", type: "background", paint: { "background-color": "#f0f0f0" } },
      { id: "water", type: "fill", source: "vec", "source-layer": "water", paint: { "fill-color": "#00f" } },
    ],
    { vec: { type: "vector", url: "https://example.com/tiles.json" } },
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("StyleService（Cordis 服务）", () => {
  it("初始化时规整样式并校验，初始选中第 0 个图层", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    expect(ctx.style.style.id).toBe("test-style");
    expect(ctx.style.layers).toHaveLength(2);
    expect(ctx.style.selectedLayerIndex).toBe(0);
    expect(ctx.style.errors).toEqual([]);
    expect(ctx.style.dirtyStyle).toBeUndefined();
    expect(ctx.style.canUndo).toBe(false);
    expect(ctx.style.canRedo).toBe(false);
    expect(Object.keys(ctx.style.sourceCatalog)).toEqual(["vec"]);
  });

  it("updateStyle 派发事件、记录历史并委托 store 保存", () => {
    const saved: StyleSpecificationWithId[] = [];
    const store: IStyleStore = {
      getLatestStyle: async () => createEmptyStyle(),
      save: (style) => {
        saved.push(style);
        return style;
      },
    };
    const ctx = makeCtx({ initialStyle: demoStyle(), store });
    const changed = vi.fn();
    const history = vi.fn();
    ctx.on("style/changed", changed);
    ctx.on("style/history", history);

    ctx.style.changeLayerProperty(1, "paint", "fill-color", "#ff0000");
    expect((ctx.style.layers[1] as any).paint["fill-color"]).toBe("#ff0000");
    expect(ctx.style.canUndo).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    const payload = changed.mock.calls[0][0];
    expect(payload.style.layers[1].paint["fill-color"]).toBe("#ff0000");
    expect(payload.selectedLayerIndex).toBe(0);
    expect(history).toHaveBeenLastCalledWith({ canUndo: true, canRedo: false });
    expect(saved.at(-1)).toBe(ctx.style.style);
  });

  it("校验错误映射到图层，并生成剔除非法属性的 dirtyStyle", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.changeLayerProperty(1, "paint", "fill-color", 123);
    expect(ctx.style.errors.length).toBeGreaterThan(0);
    expect(ctx.style.getLayerErrors(1)["paint.fill-color"]).toBeTruthy();
    expect(ctx.style.dirtyStyle).toBeTruthy();
    expect((ctx.style.dirtyStyle!.layers[1] as any).paint).not.toHaveProperty("fill-color");
    expect((ctx.style.style.layers[1] as any).paint["fill-color"]).toBe(123);
  });

  it("撤销 / 重做与 redo 分支清理", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    const infos = vi.fn();
    ctx.on("style/infos", infos);
    expect(ctx.style.undo()).toBe(false);

    ctx.style.addLayer("background"); // 新增第 3 个图层
    expect(ctx.style.layers).toHaveLength(3);
    expect(ctx.style.selectedLayerIndex).toBe(2);

    expect(ctx.style.undo()).toBe(true);
    expect(ctx.style.layers).toHaveLength(2);
    expect(ctx.style.canRedo).toBe(true);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(infos).toHaveBeenCalled();
    expect(ctx.style.infos.length).toBeGreaterThan(0);
    expect(ctx.style.infos.every(message => message.startsWith("Undo "))).toBe(true);

    expect(ctx.style.redo()).toBe(true);
    expect(ctx.style.layers).toHaveLength(3);
    expect(ctx.style.infos.every(message => message.startsWith("Redo "))).toBe(true);

    ctx.style.undo();
    ctx.style.renameLayer(0, "bg-renamed");
    expect(ctx.style.canRedo).toBe(false);
    expect(ctx.style.layers[0].id).toBe("bg-renamed");
  });

  it("addLayer 自动选择可用 source 与第一个 vector_layer 并选中新图层", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.setSourceCatalog({ vec: { type: "vector", url: "https://example.com/tiles.json", layers: ["water", "road"] } });

    const idx = ctx.style.addLayer("fill");
    expect(idx).toBe(2);
    expect(ctx.style.selectedLayerIndex).toBe(2);
    expect(ctx.style.layers[2]).toMatchObject({ id: "new-fill", type: "fill", source: "vec", "source-layer": "water" });

    // heatmap 也能从 vector 源自动带入首个 source-layer（style-spec 要求 vector 图层必须提供）
    const heatIdx = ctx.style.addLayer("heatmap");
    expect(ctx.style.layers[heatIdx]).toMatchObject({
      id: "new-heatmap",
      type: "heatmap",
      source: "vec",
      "source-layer": "water",
    });

    const bgIdx = ctx.style.addLayer("background");
    expect(ctx.style.layers[bgIdx]).toEqual({ id: "new-background", type: "background" });
  });

  it("duplicateLayer 在目标 id 已存在时继续生成唯一副本 id 并选中副本", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.selectLayer(1);
    expect(ctx.style.duplicateLayer(1)).toBe(1); // water-copy
    const idx = ctx.style.duplicateLayer(2); // 再次复制原始 water
    expect(idx).toBe(2);
    expect(ctx.style.selectedLayerIndex).toBe(2);
    expect(ctx.style.layers.map(l => l.id)).toEqual(["bg", "water-copy", "water-copy-2", "water"]);
    expect(ctx.style.errors).toEqual([]);
  });

  it("removeLayer / duplicateLayer / renameLayer / toggleLayerVisibility / changeLayerType", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.selectLayer(1);

    const dupIdx = ctx.style.duplicateLayer(1);
    expect(dupIdx).toBe(1);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(ctx.style.layers.map(l => l.id)).toEqual(["bg", "water-copy", "water"]);

    ctx.style.renameLayer(1, "water-2");
    expect(ctx.style.layers[1].id).toBe("water-2");

    ctx.style.toggleLayerVisibility(1);
    expect((ctx.style.layers[1] as any).layout.visibility).toBe("none");

    ctx.style.changeLayerType(1, "line");
    expect(ctx.style.layers[1].type).toBe("line");
    expect((ctx.style.layers[1] as any).paint).not.toHaveProperty("fill-color");

    ctx.style.removeLayer(1);
    expect(ctx.style.layers.map(l => l.id)).toEqual(["bg", "water"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);

    ctx.style.removeLayer(0);
    ctx.style.removeLayer(0);
    expect(ctx.style.layers).toHaveLength(0);
    expect(ctx.style.selectedLayerIndex).toBe(-1);
  });

  it("moveLayer 移动选中图层时同步更新索引", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.selectLayer(0);
    const selectSpy = vi.fn();
    ctx.on("style/selection", selectSpy);

    ctx.style.moveLayer({ oldIndex: 0, newIndex: 1 });
    expect(ctx.style.layers.map(l => l.id)).toEqual(["water", "bg"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(selectSpy).toHaveBeenCalledWith(1);

    ctx.style.moveLayer({ oldIndex: 1, newIndex: 0 });
    expect(ctx.style.layers.map(l => l.id)).toEqual(["bg", "water"]);
    expect(ctx.style.selectedLayerIndex).toBe(0);
  });

  it("moveLayer 移动其他图层跨过选中项时仍选中同一图层", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.addLayer("background", { id: "bg-2" });
    expect(ctx.style.layers.map(l => l.id)).toEqual(["bg", "water", "bg-2"]);
    ctx.style.selectLayer(1); // water
    const selectSpy = vi.fn();
    ctx.on("style/selection", selectSpy);

    // 把前面的图层拖到选中项之后：选中项应左移并保持同一图层
    ctx.style.moveLayer({ oldIndex: 0, newIndex: 2 });
    expect(ctx.style.layers.map(l => l.id)).toEqual(["water", "bg-2", "bg"]);
    expect(ctx.style.selectedLayerIndex).toBe(0);
    expect(ctx.style.selectedLayer?.id).toBe("water");
    expect(selectSpy).toHaveBeenLastCalledWith(0);

    // 把后面的图层拖到选中项之前：选中项应右移并保持同一图层
    ctx.style.moveLayer({ oldIndex: 2, newIndex: 0 });
    expect(ctx.style.layers.map(l => l.id)).toEqual(["bg", "water", "bg-2"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(ctx.style.selectedLayer?.id).toBe("water");

    // 移动非选中图层但不跨越选中项：选中索引不变，也不额外派发选中事件
    selectSpy.mockClear();
    ctx.style.moveLayer({ oldIndex: 2, newIndex: 2 });
    ctx.style.moveLayer({ oldIndex: 0, newIndex: 0 });
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(ctx.style.selectedLayer?.id).toBe("water");
    expect(selectSpy).not.toHaveBeenCalled();

    // 选中项在末尾且位于移动区间内时同步前移一位
    ctx.style.selectLayer(2);
    ctx.style.moveLayer({ oldIndex: 0, newIndex: 2 });
    expect(ctx.style.layers.map(l => l.id)).toEqual(["water", "bg-2", "bg"]);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(ctx.style.selectedLayer?.id).toBe("bg-2");
  });

  it("selectLayer / selectLayerById 校验范围并派发选中事件", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    const selectSpy = vi.fn();
    ctx.on("style/selection", selectSpy);

    expect(ctx.style.selectionRevision).toBe(0);
    ctx.style.selectLayer(1);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(ctx.style.selectedLayer?.id).toBe("water");
    expect(ctx.style.selectionRevision).toBe(1);

    // 重复选中同一图层不增加 revision
    ctx.style.selectLayer(1);
    expect(ctx.style.selectionRevision).toBe(1);

    ctx.style.selectLayer(99);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(ctx.style.selectionRevision).toBe(1);

    expect(ctx.style.selectLayerById("bg")).toBe(true);
    expect(ctx.style.selectedLayerIndex).toBe(0);
    expect(ctx.style.selectionRevision).toBe(2);
    expect(ctx.style.selectLayerById("nope")).toBe(false);
    expect(selectSpy).toHaveBeenCalledTimes(2);

    ctx.style.selectLayer(null);
    expect(ctx.style.selectedLayerIndex).toBe(-1);
    expect(ctx.style.selectionRevision).toBe(3);
  });

  it("changeLayerFilter 写入 / 删除 filter", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.changeLayerFilter(1, ["==", "class", "water"]);
    expect((ctx.style.layers[1] as any).filter).toEqual(["==", "class", "water"]);
    ctx.style.changeLayerFilter(1, undefined);
    expect(ctx.style.layers[1]).not.toHaveProperty("filter");
  });

  it("load 规整样式、重置历史与选中索引", () => {
    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.style.addLayer("background");
    expect(ctx.style.canUndo).toBe(true);

    const loaded = makeStyle([{ id: "only", type: "background" }]);
    loaded.id = "";
    delete (loaded as any).id;
    ctx.style.load(loaded);
    expect(ctx.style.layers).toHaveLength(1);
    expect(ctx.style.selectedLayerIndex).toBe(0);
    expect(ctx.style.canUndo).toBe(false);
    expect(ctx.style.style.id).toBeTruthy();
    expect((ctx.style.style.metadata as any)["maputnik:renderer"]).toBe("mlgljs");
  });
});

describe("畸形根 layers 容错", () => {
  it("根级 layers 为 null/对象/原始值时保留原样式、不崩溃，并在新增图层后恢复", () => {
    for (const layers of [null, { id: "bad" }, "oops", 123]) {
      const ctx = makeCtx({
        initialStyle: ensureStyleValidity({
          version: 8,
          id: "bad-layers",
          sources: {},
          layers,
        } as any),
      });
      expect((ctx.style.style as any).layers).toEqual(layers);
      expect(ctx.style.layers).toEqual([]);
      expect(ctx.style.selectedLayer).toBeUndefined();
      expect(ctx.style.selectedLayerIndex).toBe(-1);
      expect(ctx.style.errors.some(error => error.message.startsWith("layers:"))).toBe(true);
      expect(ctx.style.dirtyStyle!.layers).toEqual([]);

      // 选择/删除/复制/移动等图层命令对畸形根结构均为安全空操作
      expect(() => ctx.style.selectLayer(0)).not.toThrow();
      expect(() => ctx.style.removeLayer(0)).not.toThrow();
      expect(ctx.style.duplicateLayer(0)).toBe(-1);
      expect(() => ctx.style.moveLayer({ oldIndex: 0, newIndex: 1 })).not.toThrow();
      expect(ctx.style.selectedLayerIndex).toBe(-1);

      ctx.style.addLayer("background", { id: "recovered-bg" });
      expect(ctx.style.style.layers).toHaveLength(1);
      expect(ctx.style.style.layers[0]).toMatchObject({ id: "recovered-bg", type: "background" });
      expect(ctx.style.selectedLayerIndex).toBe(0);
      expect(ctx.style.errors).toEqual([]);
      expect(ctx.style.dirtyStyle).toBeUndefined();

      // 撤销回畸形根 layers 时仍可安全读取
      expect(ctx.style.undo()).toBe(true);
      expect((ctx.style.style as any).layers).toEqual(layers);
      expect(ctx.style.layers).toEqual([]);
      expect(ctx.style.selectedLayerIndex).toBe(-1);
    }
  });

  it("selectLayerById 跳过缺失 id 的畸形图层条目", () => {
    const ctx = makeCtx({
      initialStyle: makeStyle([null, { id: "bg", type: "background" }]),
    });
    expect(ctx.style.selectLayerById("bg")).toBe(true);
    expect(ctx.style.selectedLayerIndex).toBe(1);
    expect(ctx.style.selectLayerById("missing")).toBe(false);
  });
});

describe("SpecService（Cordis 服务）", () => {
  it("查询属性规范并通过 setFonts / setSprites 更新动态枚举", () => {
    const ctx = makeCtx();
    const changed = vi.fn();
    ctx.on("spec/changed", changed);

    expect(ctx.spec.getFieldSpec("fill", "fill-color").type).toBe("color");
    expect(ctx.spec.getGroupName("fill", "fill-color")).toBe("paint");

    ctx.spec.setFonts(["Open Sans Regular"]);
    ctx.spec.setSprites(["airport"]);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(ctx.spec.getFieldSpec("symbol", "text-font").values).toEqual(["Open Sans Regular"]);
    expect(ctx.spec.getFieldSpec("symbol", "icon-image").values).toEqual(["airport"]);
    expect(ctx.style.getFieldSpec("symbol", "text-font").values).toEqual(["Open Sans Regular"]);
  });
});

describe("sourceCatalogPlugin", () => {
  it("在 source 变化时抓取 vector_layers，并在无关编辑时跳过重复请求", async () => {
    const fetchMock = vi.fn(async () => ({
      json: async () => ({ vector_layers: [{ id: "water" }, { id: "road" }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const ctx = makeCtx({ initialStyle: demoStyle() });
    ctx.plugin(sourceCatalogPlugin);
    await vi.waitFor(() => {
      expect(ctx.style.sourceCatalog.vec.layers).toEqual(["water", "road"]);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 与 source 无关的编辑不应再次抓取
    ctx.style.changeLayerProperty(1, "paint", "fill-color", "#123456");
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 修改 sources 才触发重新抓取
    ctx.style.updateStyle({
      ...ctx.style.style,
      sources: {
        ...ctx.style.style.sources,
        vec2: { type: "vector", url: "https://example.com/other.json" } as any,
      },
    });
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(Object.keys(ctx.style.sourceCatalog)).toEqual(["vec", "vec2"]);
  });
});

describe("畸形根 version 与根级字段容错", () => {
  it("保留非法 version 与根字段原值，同时生成可渲染 dirtyStyle", () => {
    const ctx = makeCtx({
      initialStyle: ensureStyleValidity({
        version: 9,
        id: "bad-version-fields",
        center: ["bad", "bad"],
        zoom: "bad",
        light: { position: "bad", color: "#fff" },
        transition: { duration: "bad" },
        sources: {},
        layers: [{ id: "bg", type: "background" }],
      } as any),
    });
    expect((ctx.style.style as any).version).toBe(9);
    expect(ctx.style.errors.some(error => error.message.startsWith("version:"))).toBe(true);
    expect(ctx.style.errors.some(error => error.message.startsWith("center"))).toBe(true);
    expect(ctx.style.dirtyStyle).toBeTruthy();
    expect(ctx.style.dirtyStyle!.version).toBe(8);
    expect(ctx.style.dirtyStyle).not.toHaveProperty("center");
    expect(ctx.style.dirtyStyle).not.toHaveProperty("zoom");
    expect(ctx.style.dirtyStyle).not.toHaveProperty("light");
    expect(ctx.style.dirtyStyle).not.toHaveProperty("transition");
    expect(ctx.style.dirtyStyle!.layers.map(layer => layer.id)).toEqual(["bg"]);

    // 在代码编辑器/设置中修正 version 与根字段后错误清空、dirtyStyle 消失
    ctx.style.setStyleProperty("version", 8);
    ctx.style.setStyleProperty("center", [113.3, 23.127]);
    ctx.style.setStyleProperty("zoom", 12);
    ctx.style.setStyleProperty("light", { color: "#ffffff" });
    ctx.style.setStyleProperty("transition", { duration: 300 });
    expect(ctx.style.errors).toEqual([]);
    expect(ctx.style.dirtyStyle).toBeUndefined();
  });
});

describe("畸形 sources 容错", () => {
  it("StyleService 保留畸形 sources、生成可渲染 dirtyStyle，并在新增 source 后恢复合法", () => {
    const ctx = makeCtx({
      initialStyle: makeStyle([{ id: "bg", type: "background" }], null),
    });
    expect(ctx.style.style.sources).toBeNull();
    expect(ctx.style.errors.length).toBeGreaterThan(0);
    expect(ctx.style.dirtyStyle!.sources).toEqual({});
    expect(ctx.style.dirtyStyle!.layers.map(layer => layer.id)).toEqual(["bg"]);
    expect(ctx.style.sourceCatalog).toEqual({});

    const mixed = makeCtx({
      initialStyle: makeStyle(
        [{ id: "bg", type: "background" }],
        { bad: 123, geo: { type: "geojson", data: {} } },
      ),
    });
    expect(Object.keys(mixed.style.sourceCatalog)).toEqual(["geo"]);
    expect(mixed.style.errors.some(error => error.message.startsWith("sources.bad:"))).toBe(true);

    ctx.style.addSource("fixed", { type: "vector", url: "https://example.com/t.json" } as any);
    expect(ctx.style.style.sources).toEqual({
      fixed: { type: "vector", url: "https://example.com/t.json" },
    });
    expect(ctx.style.errors).toEqual([]);
    expect(ctx.style.dirtyStyle).toBeUndefined();
  });

  it("sourceCatalogPlugin 在畸形 sources 下不抛错，修复后正常抓取", async () => {
    const fetchMock = vi.fn(async () => ({
      json: async () => ({ vector_layers: [{ id: "water" }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const ctx = makeCtx({
      initialStyle: makeStyle([{ id: "bg", type: "background" }], null),
    });
    expect(() => ctx.plugin(sourceCatalogPlugin)).not.toThrow();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(ctx.style.sourceCatalog).toEqual({});

    ctx.style.addSource("vec", { type: "vector", url: "https://example.com/t.json" } as any);
    await vi.waitFor(() => {
      expect(ctx.style.sourceCatalog.vec.layers).toEqual(["water"]);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("https://example.com/t.json", { mode: "cors" });
  });
});

describe("sourceCatalog 原型同名键合并", () => {
  it("保留 constructor / toString / __proto__ 等源与图层字段目录，不污染原型", () => {
    const ctx = makeCtx({
      initialStyle: makeStyle(
        [
          { id: "bg", type: "background", paint: { "background-color": "#f0f0f0" } },
          { id: "water", type: "fill", source: "vec", "source-layer": "toString", paint: { "fill-color": "#00f" } },
        ],
        { vec: { type: "vector", url: "https://example.com/tiles.json" } },
      ),
    });
    ctx.style.setSourceCatalog({
      vec: {
        type: "vector",
        url: "https://example.com/tiles.json",
        layers: ["constructor", "toString", "__proto__"],
        fields: {
          constructor: ["class"],
          toString: ["label"],
          ["__proto__"]: ["secret"],
        } as any,
        catalogLoaded: true,
      },
    });
    const first = ctx.style.sourceCatalog.vec.fields!;
    expect(Object.prototype.hasOwnProperty.call(first, "__proto__")).toBe(true);
    expect(first["__proto__"]).toEqual(["secret"]);
    expect(first.constructor).toEqual(["class"]);
    expect(first.toString).toEqual(["label"]);

    ctx.style.setMapSourceCatalog({
      vec: {
        layers: ["toString", "water"],
        fields: {
          toString: ["kind"],
          water: ["name"],
        } as any,
      },
    });
    const merged = ctx.style.sourceCatalog.vec.fields!;
    expect(merged["__proto__"]).toEqual(["secret"]);
    expect(merged.constructor).toEqual(["class"]);
    expect(merged.toString).toEqual(["label", "kind"]);
    expect(merged.water).toEqual(["name"]);
    expect(({} as any).name).toBeUndefined();
    expect(({} as any).secret).toBeUndefined();
    expect(ctx.style.getFilterProperties(1)).toEqual(["label", "kind"]);
  });
});
