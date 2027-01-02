import { describe, expect, it, vi } from "vitest";
import {
  applyFetchAccessTokens,
  createEmptyStyle,
  ensureStyleValidity,
  getStyleLayers,
  getAccessToken,
  replaceAccessTokens,
  setDefaultValues,
  setFetchAccessToken,
  stripAccessTokens,
} from "./style";
import { fetchSourceCatalog } from "./sources";
import { RevisionStore } from "./revisions";
import { MemoryStyleStore, LocalStorageStyleStore } from "./store";

describe("style 纯逻辑", () => {
  it("ensureStyleValidity 补 id、移除 interactive、展开 ref 图层", () => {
    const style = ensureStyleValidity({
      version: 8,
      sources: {},
      layers: [
        { id: "base", type: "background" },
        { id: "ref-layer", ref: "base" } as any,
      ],
    });
    expect(style.id).toBeTruthy();
    expect(style.layers.every(l => !("interactive" in l))).toBe(true);
    expect(style.layers[1].type).toBe("background");
    expect(style.layers[1].id).toBe("ref-layer");
  });

  it("ensureStyleValidity 保留畸形图层条目，不因 null/原始值丢弃整份样式", () => {
    const style: any = ensureStyleValidity({
      version: 8,
      id: "malformed",
      sources: {},
      layers: [
        null,
        { type: "background" },
        "oops",
        { id: "ok", type: "background", interactive: true },
      ],
    } as any);
    expect(style.id).toBe("malformed");
    expect(style.layers).toHaveLength(4);
    expect(style.layers[0]).toBeNull();
    expect(style.layers[1]).toEqual({ type: "background" });
    expect(style.layers[2]).toBe("oops");
    expect(style.layers[3]).toEqual({ id: "ok", type: "background" });
  });

  it("ensureStyleValidity 保留根级非数组 layers，不静默改写成空数组", () => {
    for (const layers of [null, { a: 1 }, "oops", 123, undefined]) {
      const raw: any = { version: 8, id: "bad-layers-root", sources: {} };
      if (layers !== undefined) raw.layers = layers;
      const style: any = ensureStyleValidity(raw);
      if (layers === undefined) {
        expect(Object.prototype.hasOwnProperty.call(style, "layers")).toBe(false);
      } else {
        expect(style.layers).toEqual(layers);
      }
    }
    expect(getStyleLayers({ layers: null })).toEqual([]);
    expect(getStyleLayers({ layers: "bad" })).toEqual([]);
    expect(getStyleLayers(undefined)).toEqual([]);
    const validLayer = { id: "bg", type: "background" } as any;
    expect(getStyleLayers({ layers: [validLayer] })).toEqual([validLayer]);
  });

  it("createEmptyStyle 返回带 id 的空样式", () => {
    const style = createEmptyStyle();
    expect(style.version).toBe(8);
    expect(style.layers).toEqual([]);
    expect(style.id).toBeTruthy();
  });

  it("setFetchAccessToken 为 maptiler/tilehosting URL 补 token", () => {
    const style = {
      version: 8 as const,
      sources: {},
      layers: [],
      metadata: { "maputnik:openmaptiles_access_token": "meta-token" },
    };
    expect(setFetchAccessToken("https://api.maptiler.com/x/{key}?a=1", style)).toBe(
      "https://api.maptiler.com/x/meta-token?a=1",
    );
    expect(setFetchAccessToken("https://example.com/x", style)).toBe("https://example.com/x");
  });

  it("applyFetchAccessTokens 处理 sources / glyphs / sprite", () => {
    const style = ensureStyleValidity({
      version: 8,
      id: "s",
      glyphs: "https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key={key}",
      sprite: "https://api.maptiler.com/sprite?key={key}",
      sources: {
        openmaptiles: { type: "vector", url: "https://api.maptiler.com/tiles/v3/tiles.json?key={key}" },
        plain: { type: "geojson", data: {} },
      },
      layers: [],
      metadata: { "maputnik:openmaptiles_access_token": "TOKEN" },
    } as any);

    const next = applyFetchAccessTokens(style);
    expect(next.glyphs).toContain("key=TOKEN");
    expect(next.sprite).toContain("key=TOKEN");
    expect((next.sources.openmaptiles as any).url).toContain("key=TOKEN");
    // 不修改原对象
    expect(style.glyphs).toContain("{key}");
  });

  it("applyFetchAccessTokens 保留畸形 sources 并跳过无效条目", () => {
    const style = ensureStyleValidity({
      version: 8,
      id: "s",
      sources: {
        good: { type: "vector", url: "https://api.maptiler.com/tiles/{key}.json" },
        bad: 123,
        empty: null,
      },
      layers: [],
      metadata: { "maputnik:openmaptiles_access_token": "TOKEN" },
    } as any);
    const next = applyFetchAccessTokens(style);
    expect((next.sources as any).good.url).toContain("TOKEN");
    expect((next.sources as any).bad).toBe(123);
    expect((next.sources as any).empty).toBeNull();

    const nullSources = applyFetchAccessTokens(ensureStyleValidity({
      version: 8, id: "null-sources", sources: null, layers: [],
    } as any));
    expect(nullSources.sources).toBeNull();
    const arraySources = applyFetchAccessTokens(ensureStyleValidity({
      version: 8, id: "array-sources", sources: [], layers: [],
    } as any));
    expect(arraySources.sources).toEqual([]);
    const missingSources = applyFetchAccessTokens(ensureStyleValidity({
      version: 8, id: "missing-sources", layers: [],
    } as any));
    expect(Object.prototype.hasOwnProperty.call(missingSources, "sources")).toBe(false);
  });

  it("replaceAccessTokens / stripAccessTokens 对畸形根字段不抛错且不掩盖错误", () => {
    const nullSources = {
      version: 8, id: "s", sources: null, glyphs: 123, metadata: null, layers: [],
    } as any;
    expect(() => replaceAccessTokens(nullSources, { allowFallback: true })).not.toThrow();
    expect(replaceAccessTokens(nullSources, { allowFallback: true })).toBe(nullSources);
    expect(() => stripAccessTokens(nullSources)).not.toThrow();
    expect(stripAccessTokens(nullSources).metadata).toBeNull();

    const mixed = {
      version: 8,
      id: "s",
      sources: {
        bad: 123,
        good: { type: "vector", url: "https://tiles.stadiamaps.com/x.json" },
      },
      glyphs: "https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key={key}",
      layers: [],
      metadata: { "maputnik:stadia_access_token": "STADIA", "maputnik:openmaptiles_access_token": "OMT" },
    } as any;
    const replaced = replaceAccessTokens(mixed, { allowFallback: true });
    expect((replaced.sources as any).bad).toBe(123);
    expect((replaced.sources as any).good.url).toContain("api_key=STADIA");
    expect(replaced.glyphs).toContain("key=OMT");
    const stripped = stripAccessTokens(replaced) as any;
    expect(stripped.metadata["maputnik:stadia_access_token"]).toBeUndefined();
  });

  it("replaceAccessTokens / stripAccessTokens / getAccessToken", () => {
    const style = ensureStyleValidity({
      version: 8,
      id: "s",
      sources: {
        stadia: { type: "vector", url: "https://tiles.stadiamaps.com/x.json" },
        openmaptiles: { type: "vector", url: "https://example.com/{key}.json" },
      },
      layers: [],
      metadata: {
        "maputnik:stadia_access_token": "STADIA",
        "maputnik:openmaptiles_access_token": "OMT",
      },
    } as any);
    expect(getAccessToken("openmaptiles", style)).toBe("OMT");
    expect(getAccessToken("thunderforest", style, { allowFallback: true })).toBeTruthy();

    const replaced = replaceAccessTokens(style, { allowFallback: true });
    expect((replaced.sources.stadia as any).url).toBe("https://tiles.stadiamaps.com/x.json?api_key=STADIA");
    expect((replaced.sources.openmaptiles as any).url).toBe("https://example.com/OMT.json");

    // 重复调用不重复追加 api_key
    const replacedAgain = replaceAccessTokens(replaced, { allowFallback: true });
    expect((replacedAgain.sources.stadia as any).url).toBe("https://tiles.stadiamaps.com/x.json?api_key=STADIA");

    const stripped = stripAccessTokens(replaced) as any;
    expect(stripped.metadata["maputnik:stadia_access_token"]).toBeUndefined();
    expect(stripped.metadata["maputnik:openmaptiles_access_token"]).toBeUndefined();
  });

  it("replaceAccessTokens 正确拼接已有查询串的 Stadia URL，并替换旧 api_key", () => {
    const style = ensureStyleValidity({
      version: 8,
      id: "s",
      sources: {
        stadia_query: { type: "vector", url: "https://tiles.stadiamaps.com/data/openmaptiles.json?style=outdoors" },
        stadia_old_key: { type: "vector", url: "https://tiles.stadiamaps.com/data/openmaptiles.json?api_key=OLD&style=outdoors" },
      },
      layers: [],
      metadata: { "maputnik:stadia_access_token": "NEW" },
    } as any);

    const replaced = replaceAccessTokens(style, { allowFallback: true });
    expect((replaced.sources.stadia_query as any).url).toBe(
      "https://tiles.stadiamaps.com/data/openmaptiles.json?style=outdoors&api_key=NEW",
    );
    expect((replaced.sources.stadia_old_key as any).url).toBe(
      "https://tiles.stadiamaps.com/data/openmaptiles.json?api_key=NEW&style=outdoors",
    );
  });

  it("setDefaultValues 补默认渲染器", () => {
    const style = createEmptyStyle();
    expect((setDefaultValues(style).metadata as any)["maputnik:renderer"]).toBe("mlgljs");
    const existing = { ...createEmptyStyle(), metadata: { "maputnik:renderer": "ol", keep: 1 } };
    expect(setDefaultValues(existing)).toBe(existing);
    expect(setDefaultValues(existing).metadata).toEqual({ "maputnik:renderer": "ol", keep: 1 });
  });

  it("setDefaultValues / getAccessToken 保留畸形 metadata，不展开字符串或数组下标", () => {
    for (const bad of ["bad", ["bad"], 123, null] as const) {
      const style = { ...createEmptyStyle(), metadata: bad } as any;
      expect(setDefaultValues(style)).toBe(style);
      expect((setDefaultValues(style) as any).metadata).toBe(bad);
      expect(getAccessToken("openmaptiles", style)).toBeUndefined();
      expect(getAccessToken("thunderforest", style, { allowFallback: true })).toBeTruthy();
    }
    const malformedToken = {
      ...createEmptyStyle(),
      metadata: { "maputnik:openmaptiles_access_token": { x: 1 }, "maputnik:thunderforest_access_token": ["bad"] },
    } as any;
    expect(getAccessToken("openmaptiles", malformedToken)).toBeUndefined();
    expect(getAccessToken("thunderforest", malformedToken)).toBeUndefined();
    expect(getAccessToken("openmaptiles", malformedToken, { allowFallback: true })).toBeTruthy();
  });
});

describe("RevisionStore", () => {
  it("undo / redo / addRevision 丢弃 redo 分支", () => {
    const a = { ...createEmptyStyle(), id: "a" };
    const b = { ...createEmptyStyle(), id: "b" };
    const c = { ...createEmptyStyle(), id: "c" };
    const store = new RevisionStore([a]);
    expect(store.canUndo).toBe(false);
    store.addRevision(b);
    store.addRevision(c);
    expect(store.canUndo).toBe(true);
    expect(store.canRedo).toBe(false);
    expect(store.undo().id).toBe("b");
    expect(store.canRedo).toBe(true);
    expect(store.redo().id).toBe("c");

    store.undo();
    store.addRevision({ ...c, id: "d" });
    expect(store.canRedo).toBe(false);
    expect(store.current.id).toBe("d");
    expect(store.revisions.map(r => r.id)).toEqual(["a", "b", "d"]);

    store.reset(a);
    expect(store.revisions).toHaveLength(1);
    expect(store.canUndo).toBe(false);
  });
});

describe("fetchSourceCatalog", () => {
  it("读取矢量源的 vector_layers，非矢量源保持空列表", async () => {
    const style = ensureStyleValidity({
      version: 8,
      id: "s",
      sources: {
        vec: { type: "vector", url: "https://example.com/tiles.json" },
        geo: { type: "geojson", data: {} },
        broken: { type: "vector", url: "https://example.com/broken.json" },
      },
      layers: [],
    } as any);

    const fakeFetch = (async (url: string) => {
      if (url.includes("broken")) throw new Error("network down");
      return {
        json: async () => ({ vector_layers: [{ id: "water" }, { id: "road" }] }),
      };
    }) as unknown as typeof fetch;

    const catalog = await fetchSourceCatalog(style, fakeFetch);
    expect(catalog.vec.layers).toEqual(["water", "road"]);
    expect(catalog.geo.layers).toEqual([]);
    expect(catalog.broken.layers).toEqual([]);
  });

  it("抓取矢量源 TileJSON 时解析 metadata 访问令牌（含 Stadia api_key），且不修改原样式", async () => {
    const style = ensureStyleValidity({
      version: 8,
      id: "s",
      sources: {
        stadia_outdoors: { type: "vector", url: "https://tiles.stadiamaps.com/data/openmaptiles.json" },
        thunderforest_transport: { type: "vector", url: "https://tile.thunderforest.com/thunderforest.transport-v2.json?apikey={key}" },
        locationiq: { type: "vector", url: "https://tiles.locationiq.com/v3/pbf/tiles.json?key={key}" },
      },
      layers: [],
      metadata: {
        "maputnik:stadia_access_token": "stadia-test-token",
        "maputnik:thunderforest_access_token": "tf-token",
        "maputnik:locationiq_access_token": "liq-token",
      },
    } as any);
    const urls: string[] = [];
    const fakeFetch = (async (url: string) => {
      urls.push(url);
      return { json: async () => ({ vector_layers: [{ id: "water" }] }) };
    }) as unknown as typeof fetch;

    const catalog = await fetchSourceCatalog(style, fakeFetch);
    expect(urls).toContain("https://tiles.stadiamaps.com/data/openmaptiles.json?api_key=stadia-test-token");
    expect(urls).toContain("https://tile.thunderforest.com/thunderforest.transport-v2.json?apikey=tf-token");
    expect(urls).toContain("https://tiles.locationiq.com/v3/pbf/tiles.json?key=liq-token");
    expect(catalog.stadia_outdoors.layers).toEqual(["water"]);
    expect((style.sources.stadia_outdoors as any).url).toBe("https://tiles.stadiamaps.com/data/openmaptiles.json");
  });

  it("畸形 sources 与原始值条目直接跳过，不请求、不抛错", async () => {
    const fetchMock = vi.fn();
    for (const sources of [null, [], undefined]) {
      const raw: any = { version: 8, id: "s", layers: [] };
      if (sources !== undefined) raw.sources = sources;
      const style = ensureStyleValidity(raw);
      const catalog = await fetchSourceCatalog(style, fetchMock as unknown as typeof fetch);
      expect(catalog).toEqual({});
    }
    const mixed = ensureStyleValidity({
      version: 8,
      id: "s",
      sources: {
        good: { type: "geojson", data: {} },
        badNumber: 123,
        badNull: null,
        badArray: [],
      },
      layers: [],
    } as any);
    const catalog = await fetchSourceCatalog(mixed, fetchMock as unknown as typeof fetch);
    expect(Object.keys(catalog)).toEqual(["good"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("样式存储", () => {
  it("MemoryStyleStore 返回副本", async () => {
    const store = new MemoryStyleStore();
    const saved = await store.getLatestStyle();
    expect(saved.version).toBe(8);
    store.save({ ...saved, name: "hello" });
    expect((await store.getLatestStyle()).name).toBe("hello");
  });

  it("LocalStorageStyleStore 读写与损坏回退", async () => {
    const data = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      clear: () => data.clear(),
      key: () => null,
      get length() { return data.size; },
    } as Storage;

    const store = new LocalStorageStyleStore(fakeStorage, "test-key");
    expect(await store.getStoredStyle()).toBeNull();
    const empty = await store.getLatestStyle();
    expect(empty.layers).toEqual([]);

    store.save({ ...empty, name: "persisted" });
    const restored = await store.getLatestStyle();
    expect(restored.name).toBe("persisted");
    expect(restored.id).toBeTruthy();

    // 空白样式（layers: []）属于有效持久化内容，不得被当作“无样式”回退
    store.save(createEmptyStyle());
    const storedBlank = await store.getStoredStyle();
    expect(storedBlank).not.toBeNull();
    expect(storedBlank!.layers).toEqual([]);

    fakeStorage.setItem("test-key", "{not json");
    expect(await store.getStoredStyle()).toBeNull();
    expect((await store.getLatestStyle()).layers).toEqual([]);

    // 含 null 条目等畸形样式不再触发 derefLayers 崩溃而回退空样式
    fakeStorage.setItem("test-key", JSON.stringify({
      version: 8,
      id: "restored-malformed",
      sources: {},
      layers: [null, { id: "ok", type: "background" }],
    }));
    const malformed = await store.getLatestStyle();
    expect(malformed.id).toBe("restored-malformed");
    expect(malformed.layers).toHaveLength(2);
    expect(malformed.layers[0]).toBeNull();
    expect((malformed.layers[1] as any).id).toBe("ok");

    // 根级 version 缺失 / null / 字符串 / 非 8 数字 / 对象时也保留原值交给校验，不回退演示样式
    for (const version of [undefined, null, "8", 9, 0, { bad: 1 }]) {
      const raw: any = {
        id: "bad-version",
        sources: {},
        layers: [{ id: "bg", type: "background" }],
      };
      if (version !== undefined) raw.version = version;
      fakeStorage.setItem("test-key", JSON.stringify(raw));
      const restoredVersion = await store.getStoredStyle();
      expect(restoredVersion).not.toBeNull();
      expect(restoredVersion!.id).toBe("bad-version");
      if (version === undefined) {
        expect(Object.prototype.hasOwnProperty.call(restoredVersion, "version")).toBe(false);
      } else {
        expect((restoredVersion as any).version).toEqual(version);
      }
      expect(restoredVersion!.layers.map(layer => layer.id)).toEqual(["bg"]);
    }
    // 明显的非样式对象仍回退为空样式
    for (const invalid of [{}, { foo: 1 }, [], null, "bad", 123]) {
      fakeStorage.setItem("test-key", JSON.stringify(invalid));
      expect(await store.getStoredStyle()).toBeNull();
    }

    // 根级 layers 为 null / 对象 / 原始值 / 缺失时保留畸形值交给校验，不回退演示样式
    for (const layers of [null, { bad: 1 }, "oops", 123, undefined]) {
      const raw: any = { version: 8, id: "bad-layers", sources: {} };
      if (layers !== undefined) raw.layers = layers;
      fakeStorage.setItem("test-key", JSON.stringify(raw));
      const restoredBad = await store.getStoredStyle();
      expect(restoredBad).not.toBeNull();
      expect(restoredBad!.id).toBe("bad-layers");
      if (layers === undefined) {
        expect(Object.prototype.hasOwnProperty.call(restoredBad, "layers")).toBe(false);
      } else {
        expect((restoredBad as any).layers).toEqual(layers);
      }
    }
  });
});