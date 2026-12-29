import { getPmtilesArchiveUrl, getPmtilesEndpoint } from "./pmtiles";
import type { PmtilesTileJson } from "./pmtiles";

/**
 * Mapbox GL JS 1.13 运行时扩展：
 * 1.13 没有 addProtocol / tile provider 扩展点，且瓦片在 Worker 中直接 fetch，
 * 主线程 fetch 拦截无法覆盖。这里利用 1.13 导出的 `Style.getSourceType/setSourceType`
 * 对 "vector" 源类型做一层薄封装：
 * - 普通 vector 源（非 .pmtiles）完全委托给内置 VectorTileSource；
 * - PMTiles 源在主线程通过 PMTiles 读取归档头、TileJSON 与瓦片字节，再把已加载的
 *   `params.data` 交给内置 worker 解析 MVT，避免 Worker 直连无法识别的 .pmtiles 地址。
 * - 两个 1.13 fork 的 worker 能力并不一致：1.13 fork 的 worker 支持预加载的
 *   `params.data`，而 webgl2 fork 的 worker 仍会 fetch `params.request.url`。
 *   为此同时为瓦片字节创建 Blob URL 作为 `request.url`，让不支持预加载的 worker
 *   也能取到正确的 MVT 字节；请求完成或取消时立即回收 Blob URL。
 */

export interface Mapbox113StyleCtor {
  getSourceType?(name: string): any;
  setSourceType?(name: string, sourceType: any): void;
}

const patchedStyleCtors = new WeakSet<object>();

function toArrayBuffer(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (data instanceof ArrayBuffer) return data;
  if (ArrayBuffer.isView(data)) {
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  }
  return data as unknown as ArrayBuffer;
}

function createTileBlobUrl(rawData: ArrayBuffer): { url: string; revoke: () => void } | undefined {
  if (typeof URL === "undefined" || typeof Blob === "undefined") return undefined;
  if (typeof URL.createObjectURL !== "function" || typeof URL.revokeObjectURL !== "function") {
    return undefined;
  }
  const url = URL.createObjectURL(new Blob([rawData], { type: "application/vnd.mapbox-vector-tile" }));
  return { url, revoke: () => URL.revokeObjectURL(url) };
}

function canonicalArchiveUrl(raw: string): string {
  const base =
    typeof window !== "undefined" && window.location?.href
      ? window.location.href
      : "http://localhost/";
  try {
    return new URL(raw, base).href;
  } catch {
    return raw;
  }
}

/** 把 PMTiles 支持包装进内置 vector 源类型；非 PMTiles 源行为与内置实现一致。 */
export function createPmtilesVectorTileSource(BaseVectorTileSource: any): any {
  if (typeof BaseVectorTileSource !== "function") {
    throw new Error("Mapbox GL JS 1.13 vector source constructor is unavailable");
  }
  return class PmtilesVectorTileSource extends BaseVectorTileSource {
    private readonly pmtilesUrl: string | undefined;

    constructor(id: string, options: any, dispatcher: any, eventedParent: any) {
      super(id, options, dispatcher, eventedParent);
      const archive = getPmtilesArchiveUrl(options?.url);
      this.pmtilesUrl = archive ? canonicalArchiveUrl(archive) : undefined;
    }

    load(): void {
      if (!this.pmtilesUrl) return super.load();
      const rawUrl = this.pmtilesUrl;
      this._loaded = false;
      this.fire("dataloading", { dataType: "source" });
      let cancelled = false;
      this._tileJSONRequest = {
        cancel: () => {
          cancelled = true;
        },
      };
      void getPmtilesEndpoint(rawUrl)
        .getTileJson()
        .then((tileJson: PmtilesTileJson) => {
          if (cancelled) return;
          this._tileJSONRequest = null;
          this._loaded = true;
          this.tiles = tileJson.tiles;
          if (typeof tileJson.minzoom === "number") this.minzoom = tileJson.minzoom;
          if (typeof tileJson.maxzoom === "number") this.maxzoom = tileJson.maxzoom;
          if (tileJson.scheme) this.scheme = tileJson.scheme;
          if (typeof tileJson.attribution === "string") this.attribution = tileJson.attribution;
          if (Array.isArray(tileJson.bounds)) this.bounds = tileJson.bounds;
          if (Array.isArray(tileJson.vector_layers)) {
            this.vectorLayers = tileJson.vector_layers;
            this.vectorLayerIds = tileJson.vector_layers
              .map((layer: any) => layer?.id)
              .filter((id: unknown): id is string => typeof id === "string");
          }
          const options = this._options ?? {};
          if (typeof options.minzoom === "number") this.minzoom = options.minzoom;
          if (typeof options.maxzoom === "number") this.maxzoom = options.maxzoom;
          if (typeof options.attribution === "string") this.attribution = options.attribution;
          if (Array.isArray(options.bounds)) this.bounds = options.bounds;
          this.fire("data", { dataType: "source", sourceDataType: "metadata" });
          this.fire("data", { dataType: "source", sourceDataType: "content" });
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          this._tileJSONRequest = null;
          this._loaded = true;
          this.fire("error", { error });
        });
    }

    loadTile(tile: any, callback: (error?: unknown) => void): void {
      if (!this.pmtilesUrl) return super.loadTile(tile, callback);
      const rawUrl = this.pmtilesUrl;
      const canonical = tile.tileID.canonical;
      const params: any = {
        request: { url: rawUrl, collectResourceTiming: false },
        data: undefined,
        uid: tile.uid,
        tileID: tile.tileID,
        zoom: tile.tileID.overscaledZ,
        tileSize: this.tileSize * tile.tileID.overscaleFactor(),
        type: "vector",
        source: this.id,
        pixelRatio: (typeof window !== "undefined" && window.devicePixelRatio) || 1,
        showCollisionBoxes: this.map?.showCollisionBoxes,
        promoteId: this.promoteId,
      };

      let blobUrl: { url: string; revoke: () => void } | undefined;
      const revokeBlob = (): void => {
        blobUrl?.revoke();
        blobUrl = undefined;
      };

      const done = (err: any, data: any): void => {
        delete tile.request;
        revokeBlob();
        if (tile.aborted) {
          callback(undefined);
          return;
        }
        if (err && err.status !== 404) {
          callback(err);
          return;
        }
        if (data && data.resourceTiming) tile.resourceTiming = data.resourceTiming;
        if (this.map?._refreshExpiredTiles && data) tile.setExpiryData(data);
        tile.loadVectorData(data, this.map?.painter);
        callback(undefined);
        if (tile.reloadCallback) {
          const reload = tile.reloadCallback;
          tile.reloadCallback = null;
          this.loadTile(tile, reload);
        }
      };

      if (!tile.actor || tile.state === "expired") {
        tile.actor = this.dispatcher.getActor();
        const controller = new AbortController();
        let aborted = false;
        let actorRequest: { cancel?: () => void } | undefined;
        tile.request = {
          cancel: () => {
            aborted = true;
            controller.abort();
            revokeBlob();
            actorRequest?.cancel?.();
          },
        };
        void getPmtilesEndpoint(rawUrl)
          .getTileResult(canonical.z, canonical.x, canonical.y, controller.signal)
          .then((result) => {
            if (aborted || tile.aborted) return;
            if (!result) {
              done(null, undefined);
              return;
            }
            const rawData = toArrayBuffer(result.data);
            params.data = {
              rawData,
              ...(result.cacheControl ? { cacheControl: result.cacheControl } : {}),
              ...(result.expires ? { expires: result.expires } : {}),
            };
            // 不支持 params.data 预加载的 worker（如 webgl2 fork）会回退到 fetch request.url；
            // 这里用 Blob URL 托管瓦片字节，保证它们不会直连 .pmtiles/{z}/{x}/{y}。
            blobUrl = createTileBlobUrl(rawData);
            if (blobUrl) params.request = { url: blobUrl.url, collectResourceTiming: false };
            if (!tile.actor) {
              revokeBlob();
              done(null, undefined);
              return;
            }
            actorRequest = tile.actor.send("loadTile", params, done);
          })
          .catch((error: unknown) => {
            if (aborted || tile.aborted) return;
            revokeBlob();
            delete tile.request;
            callback(error);
          });
      } else if (tile.state === "loading") {
        tile.reloadCallback = callback;
      } else {
        tile.request = tile.actor.send("reloadTile", params, done);
      }
    }
  };
}

/**
 * 在 Mapbox GL JS 1.13 运行时上安装 PMTiles 源支持。
 * 返回值表示当前运行时是否具备所需的 Style sourceType 扩展点。
 */
export function installMapbox113PmtilesSource(styleCtor: Mapbox113StyleCtor | undefined): boolean {
  if (
    !styleCtor ||
    typeof styleCtor.getSourceType !== "function" ||
    typeof styleCtor.setSourceType !== "function"
  ) {
    return false;
  }
  if (patchedStyleCtors.has(styleCtor as object)) return true;
  const base = styleCtor.getSourceType("vector");
  if (typeof base !== "function") return false;
  const Base = base;
  const PmtilesSource = createPmtilesVectorTileSource(Base);
  styleCtor.setSourceType("vector", PmtilesSource);
  patchedStyleCtors.add(styleCtor as object);
  return true;
}