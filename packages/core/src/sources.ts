import { setFetchAccessToken } from "./style";
import type { SourceWithLayers, StyleSpecificationWithId } from "./types";

/**
 * 从 TileJSON 响应中提取 vector_layers 的 id 列表。
 */
export async function fetchVectorLayerIds(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string[]> {
  const response = await fetchImpl(url, { mode: "cors" });
  const json: any = await response.json();
  if (!json || !Array.isArray(json.vector_layers)) {
    return [];
  }
  return json.vector_layers
    .map((layer: any) => layer?.id)
    .filter((id: unknown): id is string => typeof id === "string");
}

/**
 * 为样式里的每个 source 构建 `{ ...source, layers }`：
 * 矢量瓦片源会请求其 TileJSON 并读取 vector_layers，其它源（或请求失败时）layers 为空数组。
 * 对应 React 版 App.tsx 的 fetchSources（这里只处理 HTTP(S) URL，不处理 pmtiles://）。
 */
export async function fetchSourceCatalog(
  style: StyleSpecificationWithId,
  fetchImpl: typeof fetch = fetch,
): Promise<Record<string, SourceWithLayers>> {
  const sourceList: Record<string, SourceWithLayers> = {};

  for (const key of Object.keys(style.sources)) {
    const source = style.sources[key] as any;
    if (!source) continue;

    if (source.type !== "vector" || typeof source.url !== "string") {
      sourceList[key] = { ...source, layers: [] };
      continue;
    }

    let layers: string[] = [];
    let url = source.url;
    try {
      url = setFetchAccessToken(url, style);
    } catch (err) {
      console.warn("Failed to setFetchAccessToken: ", err);
    }

    if (url.startsWith("pmtiles://")) {
      // Vue 版暂不引入 pmtiles 依赖，保留空列表
      sourceList[key] = { ...source, layers };
      continue;
    }

    try {
      layers = await fetchVectorLayerIds(url, fetchImpl);
    } catch (err) {
      console.error(`Failed to process source for url: '${url}', ${err}`);
    }
    sourceList[key] = { ...source, layers };
  }

  return sourceList;
}