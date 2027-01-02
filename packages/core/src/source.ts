import type { SourceSpecification } from "@maplibre/maplibre-gl-style-spec";
import { isPlainObject } from "./helpers";
import type { StyleSpecificationWithId } from "./types";

export type SourceEditorMode =
  | "video"
  | "image"
  | "tilejson_vector"
  | "tile_raster"
  | "tilejson_raster"
  | "tilexyz_raster-dem"
  | "tilejson_raster-dem"
  | "pmtiles_vector"
  | "tile_vector"
  | "geojson_url"
  | "geojson_json";

export const SOURCE_EDITOR_MODES: { mode: SourceEditorMode; label: string }[] = [
  { mode: "geojson_json", label: "GeoJSON (JSON)" },
  { mode: "geojson_url", label: "GeoJSON (URL)" },
  { mode: "tilejson_vector", label: "Vector (TileJSON URL)" },
  { mode: "tile_vector", label: "Vector (Tile URLs)" },
  { mode: "tilejson_raster", label: "Raster (TileJSON URL)" },
  { mode: "tile_raster", label: "Raster (Tile URLs)" },
  { mode: "tilejson_raster-dem", label: "Raster DEM (TileJSON URL)" },
  { mode: "tilexyz_raster-dem", label: "Raster DEM (XYZ URLs)" },
  { mode: "pmtiles_vector", label: "Vector (PMTiles)" },
  { mode: "image", label: "Image" },
  { mode: "video", label: "Video" },
];

/** 判断源 URL 是否为 PMTiles（pmtiles:// 协议或路径以 .pmtiles 结尾的原始地址）。 */
export function isPmtilesSourceUrl(url: unknown): boolean {
  if (typeof url !== "string" || !url) return false;
  if (url.startsWith("pmtiles://")) return true;
  const base = (globalThis as any).window?.location?.href ?? "http://localhost/";
  try {
    const parsed = new URL(url, base);
    if (parsed.pathname.toLowerCase().endsWith(".pmtiles")) return true;
  } catch {
    // 非标准 URL 时继续按字符串判断
  }
  const clean = url.split(/[?#]/)[0]?.toLowerCase() ?? "";
  return clean.endsWith(".pmtiles");
}

export function deleteSource(mapStyle: StyleSpecificationWithId, sourceId: string): StyleSpecificationWithId {
  const remainingSources = isPlainObject(mapStyle.sources) ? { ...mapStyle.sources } : {};
  delete remainingSources[sourceId];
  return {
    ...mapStyle,
    sources: remainingSources,
  };
}

export function addSource(
  mapStyle: StyleSpecificationWithId,
  sourceId: string,
  source: SourceSpecification,
): StyleSpecificationWithId {
  return changeSource(mapStyle, sourceId, source);
}

export function changeSource(
  mapStyle: StyleSpecificationWithId,
  sourceId: string,
  source: SourceSpecification,
): StyleSpecificationWithId {
  const existingSources = isPlainObject(mapStyle.sources) ? mapStyle.sources : {};
  const changedSources = {
    ...existingSources,
    [sourceId]: source,
  };
  return {
    ...mapStyle,
    sources: changedSources,
  };
}

export function sourceEditorMode(source: SourceSpecification): SourceEditorMode | null {
  if (!isPlainObject(source)) return null;
  const src = source as any;
  switch (src.type) {
    case "raster":
      return src.tiles ? "tile_raster" : "tilejson_raster";
    case "raster-dem":
      return src.tiles ? "tilexyz_raster-dem" : "tilejson_raster-dem";
    case "vector":
      if (src.tiles) return "tile_vector";
      if (isPmtilesSourceUrl(src.url)) return "pmtiles_vector";
      return "tilejson_vector";
    case "geojson":
      // 空字符串是新建 geojson_json source 的默认值；若按字符串误判为 geojson_url，
      // 新建卡片会显示 URL 编辑器而无法编辑 GeoJSON 内容。
      return typeof src.data === "string" && src.data.trim() !== "" ? "geojson_url" : "geojson_json";
    case "image":
      return "image";
    case "video":
      return "video";
    default:
      return null;
  }
}

/**
 * 生成指定编辑模式的默认 source。
 *
 * 与 React 版 ModalSources.defaultSource 一致：切换模式时只在同类字段间复用上一份草稿中
 * 有效的值（例如 tilejson_* 复用 url、tile_* 复用 tiles/缩放/scheme、geojson_json 复用
 * cluster），不把无关模式的字段（如 url 与 tiles 混用）带进新 source。
 */
export function createDefaultSource(
  mode: SourceEditorMode,
  protocol = "https:",
  previous: Record<string, any> = {},
): SourceSpecification {
  const base = `${protocol}//localhost:3000`;
  const prev = previous ?? {};
  const prevUrl = typeof prev.url === "string" && prev.url ? prev.url : undefined;
  const prevTiles = Array.isArray(prev.tiles) && prev.tiles.length > 0 ? [...prev.tiles] : undefined;
  const prevMinzoom = typeof prev.minzoom === "number" ? prev.minzoom : undefined;
  const prevMaxzoom = typeof prev.maxzoom === "number" ? prev.maxzoom : undefined;
  const prevScheme = typeof prev.scheme === "string" && prev.scheme ? prev.scheme : undefined;
  const prevTileSize = typeof prev.tileSize === "number" ? prev.tileSize : undefined;
  switch (mode) {
    case "pmtiles_vector":
      return { type: "vector", url: `${base}/file.pmtiles` } as SourceSpecification;
    case "geojson_url":
      return { type: "geojson", data: `${base}/geojson.json` } as SourceSpecification;
    case "geojson_json":
      return { type: "geojson", data: "", cluster: Boolean(prev.cluster) } as SourceSpecification;
    case "tilejson_vector":
      return { type: "vector", url: prevUrl || `${base}/tilejson.json` } as SourceSpecification;
    case "tile_vector":
      return {
        type: "vector",
        tiles: prevTiles || [`${base}/{x}/{y}/{z}.pbf`],
        minzoom: prevMinzoom ?? 0,
        maxzoom: prevMaxzoom ?? 14,
        scheme: prevScheme || "xyz",
      } as SourceSpecification;
    case "tilejson_raster":
      return { type: "raster", url: prevUrl || `${base}/tilejson.json` } as SourceSpecification;
    case "tile_raster":
      return {
        type: "raster",
        tiles: prevTiles || [`${base}/{x}/{y}/{z}.png`],
        minzoom: prevMinzoom ?? 0,
        maxzoom: prevMaxzoom ?? 14,
        scheme: prevScheme || "xyz",
        tileSize: prevTileSize ?? 512,
      } as SourceSpecification;
    case "tilejson_raster-dem":
      return { type: "raster-dem", url: prevUrl || `${base}/tilejson.json` } as SourceSpecification;
    case "tilexyz_raster-dem":
      // style-spec 的 raster-dem source 不支持 scheme 字段；写入 scheme 会导致样式校验失败。
      return {
        type: "raster-dem",
        tiles: prevTiles || [`${base}/{x}/{y}/{z}.png`],
        minzoom: prevMinzoom ?? 0,
        maxzoom: prevMaxzoom ?? 14,
        tileSize: prevTileSize ?? 512,
      } as SourceSpecification;
    case "image":
      return {
        type: "image",
        url: `${base}/image.png`,
        coordinates: [[0, 0], [0, 0], [0, 0], [0, 0]],
      } as unknown as SourceSpecification;
    case "video":
      return {
        type: "video",
        urls: [`${base}/movie.mp4`],
        coordinates: [[0, 0], [0, 0], [0, 0], [0, 0]],
      } as unknown as SourceSpecification;
  }
}

/** 删除 source 时同步清理引用它的图层上的 source 字段（保持图层可编辑，不删除图层本身）。 */
export function detachSourceFromLayers(
  layers: StyleSpecificationWithId["layers"],
  sourceId: string,
): StyleSpecificationWithId["layers"] {
  return layers.map((layer: any) => {
    if (layer?.source !== sourceId) return layer;
    const next = { ...layer };
    delete next.source;
    delete next["source-layer"];
    return next;
  });
}