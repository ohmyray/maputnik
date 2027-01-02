import { replaceAccessTokens } from "./style";
import { isPmtilesSourceUrl } from "./source";
import { isPlainObject } from "./helpers";
import type { SourceWithLayers, StyleSpecificationWithId } from "./types";

function setOwnValue<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

export type VectorLayerCatalog = {
  layers: string[];
  fields: Record<string, string[]>;
};

function normalizeVectorLayers(json: any): VectorLayerCatalog {
  const layers: string[] = [];
  const fields: Record<string, string[]> = {};
  if (!json || !Array.isArray(json.vector_layers)) {
    return { layers, fields };
  }
  for (const layer of json.vector_layers) {
    const id = layer?.id;
    if (typeof id !== "string") continue;
    layers.push(id);
    const layerFields = layer?.fields && typeof layer.fields === "object"
      ? Object.keys(layer.fields).filter((name): name is string => typeof name === "string")
      : [];
    setOwnValue(fields, id, layerFields);
  }
  return { layers, fields };
}

/** 从 TileJSON 响应中提取 vector_layers 的目录（id 列表 + 每层字段）。 */
export async function fetchVectorLayerCatalog(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VectorLayerCatalog> {
  const response = await fetchImpl(url, { mode: "cors" });
  const json: any = await response.json();
  return normalizeVectorLayers(json);
}

/** 从 TileJSON 响应中提取 vector_layers 的 id 列表。 */
export async function fetchVectorLayerIds(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  return (await fetchVectorLayerCatalog(url, fetchImpl)).layers;
}

/**
 * 为样式里的每个 source 构建 `{ ...source, layers, fields }`：
 * 矢量瓦片源会请求其 TileJSON 并读取 vector_layers，其它源（或请求失败时）保持空目录。
 */
export async function fetchSourceCatalog(
  style: StyleSpecificationWithId,
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, SourceWithLayers>> {
  const sourceList: Record<string, SourceWithLayers> = {};

  // 与地图预览一致：解析 metadata 中的访问令牌（含 Stadia 的 api_key 查询参数），
  // 只用于抓取 TileJSON，不修改传入样式。
  let resolvedStyle: StyleSpecificationWithId = style;
  try {
    resolvedStyle = replaceAccessTokens(style, { allowFallback: true }) as StyleSpecificationWithId;
  } catch (err) {
    console.warn("Failed to replaceAccessTokens: ", err);
  }

  if (!isPlainObject(style.sources)) return sourceList;

  for (const key of Object.keys(style.sources)) {
    const source = style.sources[key] as any;
    if (!isPlainObject(source)) continue;

    if (source.type !== "vector" || typeof source.url !== "string") {
      setOwnValue(sourceList, key, { ...source, layers: [], fields: {}, catalogLoaded: true });
      continue;
    }

    let layers: string[] = [];
    let fields: Record<string, string[]> = {};
    let catalogLoaded = false;
    const resolvedSources = isPlainObject(resolvedStyle.sources) ? resolvedStyle.sources : {};
    const resolvedSource = resolvedSources[key] as any;
    const url = typeof resolvedSource?.url === "string" ? resolvedSource.url : source.url;

    if (isPmtilesSourceUrl(url)) {
      // 与 React 版一致：通过 PMTiles 读取 TileJSON（vector_layers）用于 source-layer / 字段补全
      try {
        const { PMTiles } = await import("pmtiles");
        const archiveUrl = url.startsWith("pmtiles://") ? url.substring("pmtiles://".length) : url;
        const json = await new PMTiles(archiveUrl).getTileJson("");
        const catalog = normalizeVectorLayers(json);
        layers = catalog.layers;
        fields = catalog.fields;
        catalogLoaded = true;
      } catch (err) {
        console.error(`Failed to process PMTiles source for url: '${url}', ${err}`);
      }
      setOwnValue(sourceList, key, { ...source, layers, fields, catalogLoaded });
      continue;
    }

    try {
      const catalog = await fetchVectorLayerCatalog(url, fetchImpl);
      layers = catalog.layers;
      fields = catalog.fields;
      catalogLoaded = true;
    } catch (err) {
      console.error(`Failed to process source for url: '${url}', ${err}`);
    }
    setOwnValue(sourceList, key, { ...source, layers, fields, catalogLoaded });
  }

  return sourceList;
}

/** 取某个图层可用的属性名（用于过滤器字段补全）：优先按 source-layer，其次合并整个 source。 */
export function getLayerPropertyNames(
  catalog: Record<string, SourceWithLayers> | undefined,
  sourceId: string | undefined,
  sourceLayer?: string,
): string[] {
  if (!catalog || !sourceId || !Object.prototype.hasOwnProperty.call(catalog, sourceId)) return [];
  const entry = catalog[sourceId];
  if (!entry?.fields) return [];
  if (sourceLayer && Object.prototype.hasOwnProperty.call(entry.fields, sourceLayer)) {
    const ownFields = entry.fields[sourceLayer];
    if (Array.isArray(ownFields)) return ownFields.slice();
  }
  const names = new Set<string>();
  for (const list of Object.values(entry.fields)) {
    for (const name of list) names.add(name);
  }
  return [...names];
}