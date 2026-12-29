// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPmtilesVectorTileSource, installMapbox113PmtilesSource } from "./mapbox113-pmtiles";
import { clearPmtilesEndpoints } from "./pmtiles";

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
    vector_layers: [{ id: "earth" }, { id: "water" }],
  })),
  tile: vi.fn(async (): Promise<{ data: ArrayBuffer | Uint8Array } | undefined> => ({
    data: new Uint8Array([9, 8, 7]),
  })),
}));

vi.mock("pmtiles", () => ({
  PMTiles: class {
    getHeader = archiveMock.header;
    getMetadata = archiveMock.metadata;
    getZxy = archiveMock.tile;
  },
}));

class BaseVectorTileSource {
  id: string;
  type = "vector";
  minzoom = 0;
  maxzoom = 22;
  scheme = "xyz";
  tileSize = 512;
  _loaded = false;
  _options: any;
  _tileJSONRequest: any = null;
  dispatcher: any;
  parent: any;
  events: Array<{ type: string; [key: string]: any }> = [];
  baseLoadCalled = 0;
  baseLoadTileCalled = 0;
  map: any = undefined;
  tiles: string[] = [];
  bounds: any;
  attribution: string | undefined;
  vectorLayers: any;
  vectorLayerIds: string[] | undefined;
  promoteId: any;

  constructor(id: string, options: any, dispatcher: any, eventedParent: any) {
    this.id = id;
    this._options = { type: "vector", ...options };
    this.dispatcher = dispatcher;
    this.parent = eventedParent;
  }

  fire(type: string, properties: Record<string, any> = {}) {
    this.events.push({ type, ...properties });
    return this;
  }

  load() {
    this.baseLoadCalled++;
  }

  loaded() {
    return this._loaded;
  }

  loadTile(_tile: any, _callback: any) {
    this.baseLoadTileCalled++;
  }
}

function makeTile(overrides: Record<string, any> = {}) {
  return {
    uid: 42,
    state: "loading",
    aborted: false,
    actor: undefined,
    tileID: {
      canonical: { z: 2, x: 1, y: 3 },
      overscaledZ: 2,
      overscaleFactor: () => 1,
    },
    loadVectorData: vi.fn(),
    setExpiryData: vi.fn(),
    reloadCallback: undefined as any,
    request: undefined as any,
    ...overrides,
  };
}

beforeEach(() => {
  archiveMock.header.mockClear();
  archiveMock.metadata.mockClear();
  archiveMock.tile.mockReset();
  archiveMock.tile.mockImplementation(async () => ({ data: new Uint8Array([9, 8, 7]) }));
  clearPmtilesEndpoints();
});

describe("installMapbox113PmtilesSource", () => {
  it("无 Style 扩展点时返回 false，不改动任何全局对象", () => {
    expect(installMapbox113PmtilesSource(undefined)).toBe(false);
    expect(installMapbox113PmtilesSource({})).toBe(false);
    expect(installMapbox113PmtilesSource({ getSourceType: () => undefined })).toBe(false);
  });

  it("把 vector 源类型包装为 PMTiles 兼容实现，重复安装幂等", () => {
    const Style = class {
      static types = new Map<string, any>([["vector", BaseVectorTileSource]]);
      static getSourceType(name: string) {
        return this.types.get(name);
      }
      static setSourceType(name: string, type: any) {
        this.types.set(name, type);
      }
    };
    expect(installMapbox113PmtilesSource(Style)).toBe(true);
    const wrapped = Style.getSourceType("vector");
    expect(wrapped).not.toBe(BaseVectorTileSource);
    expect(wrapped.name).toBe("PmtilesVectorTileSource");
    expect(installMapbox113PmtilesSource(Style)).toBe(true);
    expect(Style.getSourceType("vector")).toBe(wrapped);
  });
});

describe("PmtilesVectorTileSource", () => {
  const PmtilesSource = createPmtilesVectorTileSource(BaseVectorTileSource);

  it("非 PMTiles vector 源完全委托给内置实现", () => {
    const source = new PmtilesSource(
      "places",
      { type: "vector", url: "https://example.com/tiles.json" },
      {},
      {},
    );
    source.load();
    expect(source.baseLoadCalled).toBe(1);
    const tile = makeTile();
    source.loadTile(tile, vi.fn());
    expect(source.baseLoadTileCalled).toBe(1);
    expect(archiveMock.header).not.toHaveBeenCalled();
  });

  it("PMTiles 源读取归档 TileJSON 并触发 metadata/content 事件", async () => {
    const source = new PmtilesSource(
      "firenze",
      { type: "vector", url: "https://example.com/firenze.pmtiles", minzoom: 2 },
      {},
      {},
    );
    source.load();
    await vi.waitFor(() => expect(source.loaded()).toBe(true));
    expect(source.tiles).toEqual([
      "https://example.com/firenze.pmtiles/{z}/{x}/{y}.mvt",
    ]);
    expect(source.minzoom).toBe(2);
    expect(source.maxzoom).toBe(15);
    expect(source.bounds).toEqual([11, 43, 12, 44]);
    expect(source.vectorLayerIds).toEqual(["earth", "water"]);
    expect(source.events.map((event: { type: string }) => event.type)).toEqual([
      "dataloading",
      "data",
      "data",
    ]);
    expect(source.events[1]).toMatchObject({ sourceDataType: "metadata" });
    expect(source.events[2]).toMatchObject({ sourceDataType: "content" });
    expect(archiveMock.header).toHaveBeenCalledTimes(1);
  });

  it("PMTiles 瓦片在主线程读取归档并携带 rawData 交给 worker", async () => {
    const source = new PmtilesSource(
      "firenze",
      { type: "vector", url: "https://example.com/firenze-tile.pmtiles" },
      {},
      {},
    );
    source.load();
    await vi.waitFor(() => expect(source.loaded()).toBe(true));
    source.map = { showCollisionBoxes: false, painter: { style: {} }, _refreshExpiredTiles: true };
    const sent: Array<{ type: string; params: any; done: any }> = [];
    const actor = {
      send: vi.fn((type: string, params: any, done: any) => {
        sent.push({ type, params, done });
        return { cancel: vi.fn() };
      }),
    };
    source.dispatcher = { getActor: () => actor };
    const tile = makeTile();
    const callback = vi.fn();
    source.loadTile(tile, callback);
    await vi.waitFor(() => expect(actor.send).toHaveBeenCalledTimes(1));
    expect(sent[0].type).toBe("loadTile");
    expect(sent[0].params.type).toBe("vector");
    expect(sent[0].params.source).toBe("firenze");
    expect(sent[0].params.tileID.canonical).toEqual({ z: 2, x: 1, y: 3 });
    expect(sent[0].params.data.rawData).toBeInstanceOf(ArrayBuffer);
    expect([...new Uint8Array(sent[0].params.data.rawData)]).toEqual([9, 8, 7]);
    expect(archiveMock.tile).toHaveBeenCalledWith(2, 1, 3, expect.any(AbortSignal));

    const workerData = { buckets: {}, collisionBoxArray: null, featureIndex: null, rawTileData: new ArrayBuffer(0) };
    sent[0].done(null, workerData);
    expect(tile.loadVectorData).toHaveBeenCalledWith(workerData, source.map.painter);
    expect(callback).toHaveBeenCalledWith(undefined);
  });

  it("为瓦片同时提供 Blob URL 回退，并在 worker 完成后回收", async () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const createObjectURL = vi.fn(() => "blob:mock-tile");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    try {
      const source = new PmtilesSource(
        "firenze",
        { type: "vector", url: "https://example.com/firenze-blob.pmtiles" },
        {},
        {},
      );
      source.load();
      await vi.waitFor(() => expect(source.loaded()).toBe(true));
      source.map = { showCollisionBoxes: false, painter: {}, _refreshExpiredTiles: true };
      const sent: Array<{ params: any; done: any }> = [];
      const actor = {
        send: vi.fn((_type: string, params: any, done: any) => {
          sent.push({ params, done });
          return { cancel: vi.fn() };
        }),
      };
      source.dispatcher = { getActor: () => actor };
      const tile = makeTile();
      source.loadTile(tile, vi.fn());
      await vi.waitFor(() => expect(actor.send).toHaveBeenCalledTimes(1));
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(sent[0].params.request.url).toBe("blob:mock-tile");
      expect(sent[0].params.data.rawData).toBeInstanceOf(ArrayBuffer);
      sent[0].done(null, undefined);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-tile");
    } finally {
      Object.assign(URL, {
        createObjectURL: originalCreate,
        revokeObjectURL: originalRevoke,
      });
    }
  });

  it("取消瓦片请求时回收 Blob URL 并中止 worker 请求", async () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:mock-cancel"),
      revokeObjectURL: vi.fn(),
    });
    try {
      const source = new PmtilesSource(
        "firenze",
        { type: "vector", url: "https://example.com/firenze-blob-cancel.pmtiles" },
        {},
        {},
      );
      source.load();
      await vi.waitFor(() => expect(source.loaded()).toBe(true));
      source.map = { showCollisionBoxes: false, painter: {}, _refreshExpiredTiles: true };
      const cancel = vi.fn();
      const actor = {
        send: vi.fn(() => ({ cancel })),
      };
      source.dispatcher = { getActor: () => actor };
      const tile = makeTile();
      source.loadTile(tile, vi.fn());
      await vi.waitFor(() => expect(actor.send).toHaveBeenCalledTimes(1));
      tile.request.cancel();
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-cancel");
    } finally {
      Object.assign(URL, {
        createObjectURL: originalCreate,
        revokeObjectURL: originalRevoke,
      });
    }
  });

  it("缺失的 PMTiles 瓦片按空瓦片完成，不发起 worker 请求", async () => {
    archiveMock.tile.mockImplementation(async () => undefined);
    const source = new PmtilesSource(
      "firenze",
      { type: "vector", url: "https://example.com/firenze-missing.pmtiles" },
      {},
      {},
    );
    source.load();
    await vi.waitFor(() => expect(source.loaded()).toBe(true));
    source.map = { showCollisionBoxes: false, painter: {}, _refreshExpiredTiles: true };
    const actor = { send: vi.fn() };
    source.dispatcher = { getActor: () => actor };
    const tile = makeTile();
    const callback = vi.fn();
    source.loadTile(tile, callback);
    await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(undefined));
    expect(actor.send).not.toHaveBeenCalled();
    expect(tile.loadVectorData).toHaveBeenCalledWith(undefined, source.map.painter);
  });

  it("已加载 tile 使用 reloadTile 复用 worker 解析结果，不重新读取归档", async () => {
    const source = new PmtilesSource(
      "firenze",
      { type: "vector", url: "https://example.com/firenze-reload.pmtiles" },
      {},
      {},
    );
    source.load();
    await vi.waitFor(() => expect(source.loaded()).toBe(true));
    const actor = {
      send: vi.fn((_type: string, _params: any, done: any) => {
        done(null, undefined);
        return { cancel: vi.fn() };
      }),
    };
    source.dispatcher = { getActor: () => actor };
    const tile = makeTile({ actor, state: "loaded" });
    tile.loadVectorData = vi.fn();
    source.map = { showCollisionBoxes: false, painter: {}, _refreshExpiredTiles: false };
    source.loadTile(tile, vi.fn());
    expect(actor.send).toHaveBeenCalledWith("reloadTile", expect.any(Object), expect.any(Function));
    expect(archiveMock.tile).not.toHaveBeenCalled();
  });

  it("归档读取失败时触发 error 事件", async () => {
    archiveMock.header.mockImplementationOnce(async () => {
      throw new Error("archive broken");
    });
    const source = new PmtilesSource(
      "broken",
      { type: "vector", url: "https://example.com/broken.pmtiles" },
      {},
      {},
    );
    source.load();
    await vi.waitFor(() => expect(source.events.some((event: { type: string }) => event.type === "error")).toBe(true));
    expect(source.loaded()).toBe(true);
    expect(source.events.at(-1)?.error).toBeInstanceOf(Error);
  });
});
