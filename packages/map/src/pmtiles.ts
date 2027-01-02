import { PMTiles } from "pmtiles";
import { isPlainObject } from "@maputnik/core";
import type { StyleSpecificationWithId } from "@maputnik/core";

/**
 * PMTiles 跨引擎桥接：
 * - MapLibre 原生支持 pmtiles:// 协议；
 * - Mapbox GL JS v3 原生支持原始 .pmtiles URL（内置 pmtiles tile provider）；
 * - Mapbox GL JS 1.13 fork 没有协议/provider 扩展点，通过 Style 的 sourceType 扩展点
 *   包装内置 vector 源，在主线程用 PMTiles 读取归档（见 mapbox113-pmtiles.ts）；
 * - OpenLayers 通过 ol-mapbox-style 的 transformRequest 返回合成 Response。
 */

export interface PmtilesArchiveLike {
  getHeader(): Promise<any>;
  getMetadata(): Promise<any>;
  getZxy(
    z: number,
    x: number,
    y: number,
    signal?: AbortSignal,
  ): Promise<{ data: Uint8Array | ArrayBuffer; cacheControl?: string; expires?: string } | undefined>;
}

export interface PmtilesTileJson {
  tilejson: string;
  scheme: "xyz";
  tiles: string[];
  vector_layers?: any[];
  attribution?: string;
  description?: string;
  name?: string;
  version?: string;
  bounds?: [number, number, number, number];
  center?: [number, number, number];
  minzoom?: number;
  maxzoom?: number;
  [key: string]: unknown;
}

export type PmtilesStyleMode = "native" | "raw";

export interface RewrittenPmtilesStyle {
  style: StyleSpecificationWithId;
  urls: string[];
}

export type PmtilesRequestMatch =
  | { rawUrl: string; kind: "tilejson" }
  | { rawUrl: string; kind: "tile"; z: number; x: number; y: number };

function baseHref(): string {
  const location = (globalThis as any).window?.location;
  if (location && typeof location.href === "string") return location.href;
  return "http://localhost/";
}

function resolveUrl(url: string): string {
  try {
    return new URL(url, baseHref()).href;
  } catch {
    return url;
  }
}

function parseUrl(url: string): URL | null {
  try {
    return new URL(url, baseHref());
  } catch {
    return null;
  }
}

/**
 * 识别 pmtiles:// 协议或路径以 .pmtiles 结尾的源 URL，返回去掉协议后的归档地址。
 */
export function getPmtilesArchiveUrl(url: unknown): string | undefined {
  if (typeof url !== "string" || !url) return undefined;
  if (url.startsWith("pmtiles://")) {
    const rest = url.slice("pmtiles://".length);
    return rest || undefined;
  }
  const parsed = parseUrl(url);
  if (parsed && parsed.pathname.toLowerCase().endsWith(".pmtiles")) return url;
  const clean = url.split(/[?#]/)[0]?.toLowerCase() ?? "";
  return clean.endsWith(".pmtiles") ? url : undefined;
}

/**
 * 把样式中的 PMTiles 源改写为指定引擎要求的 URL 形式：
 * - native：MapLibre 使用 pmtiles://<绝对地址>
 * - raw：Mapbox v3 / 1.13 / OpenLayers 使用原始 https://...pmtiles 地址
 * 返回新样式（无 PMTiles 源时返回原样式引用）以及所有归档的绝对地址。
 */
export function rewritePmtilesSources(
  style: StyleSpecificationWithId,
  mode: PmtilesStyleMode,
): RewrittenPmtilesStyle {
  const sources = (isPlainObject(style.sources) ? style.sources : {}) as Record<string, any>;
  const urls: string[] = [];
  let nextSources: Record<string, any> | undefined;

  for (const [id, source] of Object.entries(sources)) {
    if (!isPlainObject(source)) continue;
    const archiveUrl = getPmtilesArchiveUrl(source.url);
    if (!archiveUrl) continue;
    const canonical = resolveUrl(archiveUrl);
    urls.push(canonical);
    const targetUrl = mode === "native" ? `pmtiles://${canonical}` : canonical;
    if (source.url !== targetUrl) {
      if (!nextSources) nextSources = { ...sources };
      Object.defineProperty(nextSources, id, { value: { ...source, url: targetUrl }, enumerable: true, writable: true, configurable: true });
    }
  }

  return {
    style: nextSources ? ({ ...style, sources: nextSources } as StyleSpecificationWithId) : style,
    urls,
  };
}

/** 根据 PMTiles header/metadata 合成 TileJSON（字段与 PMTiles.getTileJson 对齐）。 */
export function buildPmtilesTileJson(
  rawUrl: string,
  header: any,
  metadata: any,
): PmtilesTileJson {
  const parsed = parseUrl(rawUrl);
  const baseTemplate = parsed
    ? `${parsed.origin}${parsed.pathname}/{z}/{x}/{y}`
    : `${rawUrl}/{z}/{x}/{y}`;
  const search = parsed ? parsed.search : "";
  const isVector = header?.tileType === 1;
  const tiles = isVector
    ? [`${baseTemplate}.mvt${search}`]
    : [`${baseTemplate}${search}`];
  const tileJson: PmtilesTileJson = {
    tilejson: "3.0.0",
    scheme: "xyz",
    tiles,
  };
  if (Array.isArray(metadata?.vector_layers)) tileJson.vector_layers = metadata.vector_layers;
  if (typeof metadata?.attribution === "string") tileJson.attribution = metadata.attribution;
  if (typeof metadata?.description === "string") tileJson.description = metadata.description;
  if (typeof metadata?.name === "string") tileJson.name = metadata.name;
  if (typeof metadata?.version === "string") tileJson.version = metadata.version;
  if (
    typeof header?.minLon === "number" &&
    typeof header?.minLat === "number" &&
    typeof header?.maxLon === "number" &&
    typeof header?.maxLat === "number"
  ) {
    tileJson.bounds = [header.minLon, header.minLat, header.maxLon, header.maxLat];
  }
  if (
    typeof header?.centerLon === "number" &&
    typeof header?.centerLat === "number" &&
    typeof header?.centerZoom === "number"
  ) {
    tileJson.center = [header.centerLon, header.centerLat, header.centerZoom];
  }
  if (typeof header?.minZoom === "number") tileJson.minzoom = header.minZoom;
  if (typeof header?.maxZoom === "number") tileJson.maxzoom = header.maxZoom;
  return tileJson;
}

/** 单个 PMTiles 归档的响应生成器，缓存 TileJSON 结果。 */
export class PmtilesEndpoint {
  private tileJsonPromise: Promise<PmtilesTileJson> | undefined;
  private readonly archive: PmtilesArchiveLike;

  constructor(
    readonly rawUrl: string,
    archive?: PmtilesArchiveLike,
  ) {
    this.archive = archive ?? new PMTiles(rawUrl);
  }

  async getTileJson(): Promise<PmtilesTileJson> {
    if (!this.tileJsonPromise) {
      this.tileJsonPromise = Promise.all([
        this.archive.getHeader(),
        this.archive.getMetadata(),
      ]).then(([header, metadata]) => buildPmtilesTileJson(this.rawUrl, header, metadata));
      // 失败后允许下次请求重试读取归档头
      void this.tileJsonPromise.catch(() => {
        this.tileJsonPromise = undefined;
      });
    }
    return this.tileJsonPromise;
  }

  async getTileJsonResponse(): Promise<Response> {
    const tileJson = await this.getTileJson();
    return new Response(JSON.stringify(tileJson), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  async getTileResult(
    z: number,
    x: number,
    y: number,
    signal?: AbortSignal,
  ): Promise<{ data: Uint8Array | ArrayBuffer; cacheControl?: string; expires?: string } | undefined> {
    return this.archive.getZxy(z, x, y, signal);
  }

  async getTileResponse(
    z: number,
    x: number,
    y: number,
    signal?: AbortSignal,
  ): Promise<Response> {
    const result = await this.getTileResult(z, x, y, signal);
    const headers: Record<string, string> = {
      "Content-Type": "application/vnd.mapbox-vector-tile",
    };
    if (result?.cacheControl) headers["Cache-Control"] = result.cacheControl;
    if (result?.expires) headers["Expires"] = result.expires;
    return new Response((result?.data ?? new Uint8Array(0)) as BodyInit, {
      status: 200,
      headers,
    });
  }
}

const endpoints = new Map<string, PmtilesEndpoint>();

export function getPmtilesEndpoint(rawUrl: string): PmtilesEndpoint {
  let endpoint = endpoints.get(rawUrl);
  if (!endpoint) {
    endpoint = new PmtilesEndpoint(rawUrl);
    endpoints.set(rawUrl, endpoint);
  }
  return endpoint;
}

/** 仅用于测试：清空归档端点缓存。 */
export function clearPmtilesEndpoints(): void {
  endpoints.clear();
}

/**
 * 在已登记的 PMTiles 归档列表中匹配请求：
 * 归档地址本身 -> TileJSON；归档地址/{z}/{x}/{y}(.ext) -> 瓦片。
 */
export function matchPmtilesRequest(
  requestUrl: string,
  rawUrls: Iterable<string>,
): PmtilesRequestMatch | null {
  const req = parseUrl(requestUrl);
  if (!req) return null;
  for (const rawUrl of rawUrls) {
    const base = parseUrl(rawUrl);
    if (!base) continue;
    if (req.origin !== base.origin) continue;
    if (req.pathname === base.pathname) {
      return { rawUrl, kind: "tilejson" };
    }
    if (!req.pathname.startsWith(`${base.pathname}/`)) continue;
    const rest = req.pathname.slice(base.pathname.length + 1);
    const match = /^(\d+)\/(\d+)\/(\d+)(?:\.[A-Za-z0-9]+)?$/.exec(rest);
    if (match) {
      return {
        rawUrl,
        kind: "tile",
        z: Number(match[1]),
        x: Number(match[2]),
        y: Number(match[3]),
      };
    }
  }
  return null;
}

/**
 * 尝试用合成 Response 满足 PMTiles 相关的 TileJSON/瓦片请求。
 * 不匹配时返回 undefined，由调用方继续走原始 fetch / 请求路径。
 */
export function pmtilesResponseForUrl(
  requestUrl: string,
  rawUrls: Iterable<string>,
  signal?: AbortSignal,
): Promise<Response> | undefined {
  const match = matchPmtilesRequest(requestUrl, rawUrls);
  if (!match) return undefined;
  const endpoint = getPmtilesEndpoint(match.rawUrl);
  return match.kind === "tilejson"
    ? endpoint.getTileJsonResponse()
    : endpoint.getTileResponse(match.z, match.x, match.y, signal);
}
