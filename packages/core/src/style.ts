import { derefLayers } from "@maplibre/maplibre-gl-style-spec";
import type { SourceSpecification, StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import { tokens } from "./tokens";
import { isPlainObject } from "./helpers";
import type { StyleLayer, StyleSpecificationWithId } from "./types";

function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

function ensureHasId(style: StyleSpecification & { id?: string }): StyleSpecificationWithId {
  if (!("id" in style) || !style.id) {
    style.id = generateId();
  }
  return style as StyleSpecificationWithId;
}

function ensureHasNoInteractive(style: StyleSpecificationWithId) {
  // 根级 layers 不是数组时保留原始畸形值，交给 style-spec 校验与界面空列表兜底，
  // 不在这里静默改写为 []，否则会掩盖用户样式中的真实结构错误。
  if (!Array.isArray(style.layers)) return style;
  const changedLayers = style.layers.map((layer) => {
    // 畸形样式（例如手写 JSON 或外部 URL 样式）可能包含 null / 原始值图层条目；
    // 保留原样交给校验与界面展示，避免直接展开成空对象或崩溃。
    if (!layer || typeof layer !== "object" || Array.isArray(layer)) return layer;
    const changedLayer: Record<string, any> = { ...layer };
    delete changedLayer.interactive;
    return changedLayer;
  });

  return {
    ...style,
    layers: changedLayers,
  } as StyleSpecificationWithId;
}

function ensureHasNoRefs(style: StyleSpecificationWithId) {
  if (!Array.isArray(style.layers)) return style;
  const layers = style.layers;
  try {
    return {
      ...style,
      layers: derefLayers(layers),
    } as StyleSpecificationWithId;
  } catch {
    // style-spec 的 derefLayers 假设每个条目都是对象；遇到畸形条目时保留原始列表，
    // 让校验错误与界面容错逻辑处理，而不是丢失整份样式。
    return {
      ...style,
      layers: layers.slice(),
    } as unknown as StyleSpecificationWithId;
  }
}

/** 获取样式中的图层列表；根级 `layers` 缺失或不是数组时返回空列表，避免界面/渲染器崩溃。 */
export function getStyleLayers(style: { layers?: unknown } | null | undefined): StyleLayer[] {
  return style && Array.isArray(style.layers) ? style.layers as StyleLayer[] : [];
}

/** 规整样式：补 id、去掉 `interactive` 字段、展开 `ref` 图层。 */
export function ensureStyleValidity(style: StyleSpecification): StyleSpecificationWithId {
  return ensureHasNoInteractive(ensureHasNoRefs(ensureHasId(style)));
}

/** 始终可用的安全空样式（无法恢复或获取样式时使用）。 */
export function createEmptyStyle(): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    sources: {},
    layers: [],
  });
}

export const emptyStyle: StyleSpecificationWithId = createEmptyStyle();

export function getAccessToken(
  sourceName: string,
  mapStyle: StyleSpecification,
  opts: { allowFallback?: boolean } = {},
): string | undefined {
  const metadata = isPlainObject(mapStyle.metadata) ? mapStyle.metadata : {};
  const raw = metadata[`maputnik:${sourceName}_access_token`];
  // 令牌必须是字符串；畸形对象/数组/数字不能拼接进 URL 变成 [object Object]。
  const accessToken = typeof raw === "string" ? raw : undefined;

  if (opts.allowFallback && !accessToken) {
    return tokens[sourceName];
  }

  return accessToken;
}

/** 给 URL 追加或替换 Stadia 的 `api_key` 查询参数（保留已有查询串，重复调用保持幂等）。 */
function appendApiKey(url: string, accessToken: string): string {
  if (/[?&]api_key=/.test(url)) {
    return url.replace(/([?&]api_key=)[^&#]*/, `$1${accessToken}`);
  }
  return `${url}${url.includes("?") ? "&" : "?"}api_key=${accessToken}`;
}

function replaceSourceAccessToken(
  mapStyle: StyleSpecification,
  sourceName: string,
  opts: { allowFallback?: boolean } = {},
): StyleSpecification {
  if (!isPlainObject(mapStyle.sources)) return mapStyle;
  const source = mapStyle.sources[sourceName];
  if (!isPlainObject(source)) return mapStyle;
  if (!("url" in source) || !source.url || typeof source.url !== "string") return mapStyle;

  let authSourceName = sourceName;
  if (sourceName === "thunderforest_transport" || sourceName === "thunderforest_outdoors") {
    authSourceName = "thunderforest";
  } else if (("url" in source) && source.url?.match(/\.stadiamaps\.com/)) {
    authSourceName = "stadia";
  } else if (("url" in source) && source.url?.match(/\.locationiq\.com/)) {
    authSourceName = "locationiq";
  }

  const accessToken = getAccessToken(authSourceName, mapStyle, opts);
  if (!accessToken) {
    return mapStyle;
  }

  let sourceUrl: string;
  if (authSourceName === "stadia") {
    sourceUrl = appendApiKey(source.url, accessToken);
  } else {
    sourceUrl = source.url.replace("{key}", accessToken);
  }

  return {
    ...mapStyle,
    sources: {
      ...mapStyle.sources,
      [sourceName]: {
        ...source,
        url: sourceUrl,
      } as SourceSpecification,
    },
  };
}

/** 导出/请求前把 metadata 中的访问令牌写入 source/glyphs URL。 */
export function replaceAccessTokens(
  mapStyle: StyleSpecification,
  opts: { allowFallback?: boolean } = {},
): StyleSpecification {
  let changedStyle = mapStyle;

  if (isPlainObject(mapStyle.sources)) {
    Object.keys(mapStyle.sources).forEach((sourceName) => {
      changedStyle = replaceSourceAccessToken(changedStyle, sourceName, opts);
    });
  }

  if (
    typeof mapStyle.glyphs === "string" &&
    (mapStyle.glyphs.match(/\.tilehosting\.com/) || mapStyle.glyphs.match(/\.maptiler\.com/))
  ) {
    const newAccessToken = getAccessToken("openmaptiles", mapStyle, opts);
    if (newAccessToken) {
      changedStyle = {
        ...changedStyle,
        glyphs: mapStyle.glyphs.replace("{key}", newAccessToken),
      };
    }
  }

  return changedStyle;
}

/** 导出样式时剥离 metadata 中保存的访问令牌。 */
export function stripAccessTokens(mapStyle: StyleSpecification): StyleSpecification {
  if (mapStyle.metadata !== undefined && !isPlainObject(mapStyle.metadata)) return mapStyle;
  const changedMetadata = {
    ...(mapStyle.metadata ?? {}),
  };
  delete changedMetadata["maputnik:openmaptiles_access_token"];
  delete changedMetadata["maputnik:thunderforest_access_token"];
  delete changedMetadata["maputnik:stadia_access_token"];
  delete changedMetadata["maputnik:locationiq_access_token"];
  return {
    ...mapStyle,
    metadata: changedMetadata,
  };
}

/**
 * 在渲染/请求某个 URL 前，为需要 `{key}` 的域名补上访问令牌（从 App.tsx 抽出的纯逻辑）。
 */
export function setFetchAccessToken(url: string, mapStyle: StyleSpecification): string {
  const matchesTilehosting = url.match(/\.tilehosting\.com/);
  const matchesMaptiler = url.match(/\.maptiler\.com/);
  const matchesThunderforest = url.match(/\.thunderforest\.com/);
  const matchesLocationIQ = url.match(/\.locationiq\.com/);
  if (matchesTilehosting || matchesMaptiler) {
    const accessToken = getAccessToken("openmaptiles", mapStyle, { allowFallback: true });
    if (accessToken) {
      return url.replace("{key}", accessToken);
    }
  } else if (matchesThunderforest) {
    const accessToken = getAccessToken("thunderforest", mapStyle, { allowFallback: true });
    if (accessToken) {
      return url.replace("{key}", accessToken);
    }
  } else if (matchesLocationIQ) {
    const accessToken = getAccessToken("locationiq", mapStyle, { allowFallback: true });
    if (accessToken) {
      return url.replace("{key}", accessToken);
    }
  }
  return url;
}

/**
 * 返回把样式里带 `{key}` 的 glyphs / sprite / source URL 补全访问令牌后的副本
 * （对应 App.tsx onStyleChanged 中对新样式的预处理）。
 */
export function applyFetchAccessTokens(
  mapStyle: StyleSpecificationWithId,
): StyleSpecificationWithId {
  const newStyle: StyleSpecificationWithId = isPlainObject(mapStyle.sources)
    ? { ...mapStyle, sources: { ...mapStyle.sources } }
    : { ...mapStyle };

  if (newStyle.glyphs && typeof newStyle.glyphs === "string") {
    newStyle.glyphs = setFetchAccessToken(newStyle.glyphs, newStyle);
  }

  if (newStyle.sprite && typeof newStyle.sprite === "string") {
    newStyle.sprite = setFetchAccessToken(newStyle.sprite, newStyle);
  }

  if (isPlainObject(newStyle.sources)) {
    for (const [sourceId, source] of Object.entries(newStyle.sources)) {
      if (isPlainObject(source) && typeof source.url === "string") {
        (newStyle.sources as Record<string, any>)[sourceId] = {
          ...source,
          url: setFetchAccessToken(source.url, newStyle),
        };
      }
    }
  }

  return newStyle;
}

/** 为缺少 `maputnik:renderer` 的样式补上默认渲染器（对应 App.tsx setDefaultValues）。 */
export function setDefaultValues(styleObj: StyleSpecificationWithId): StyleSpecificationWithId {
  // 根 metadata 为畸形值（字符串/数组/数字/null）时保留原样，不能展开下标伪造 metadata。
  if (styleObj.metadata !== undefined && !isPlainObject(styleObj.metadata)) return styleObj;
  const metadata = (styleObj.metadata ?? {}) as Record<string, any>;
  if (metadata["maputnik:renderer"] === undefined) {
    return {
      ...styleObj,
      metadata: {
        ...metadata,
        "maputnik:renderer": "mlgljs",
      },
    };
  }
  return styleObj;
}

export { generateId };