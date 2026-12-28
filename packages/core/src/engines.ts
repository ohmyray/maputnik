/**
 * 渲染引擎（引擎家族 + 版本）目录与解析：
 * 纯数据与函数，供 core / cordis / map / vue-ui 共享，
 * 不依赖任何地图引擎或 UI 框架。
 */

/** 支持的渲染器家族：MapLibre GL JS（默认）、Mapbox GL JS、OpenLayers（实验）。 */
export type MapRendererFamily = "mlgljs" | "mapboxgl" | "ol";

export interface MapEngineOption {
  /** 稳定引擎 id（例如 `mapboxgl`、`mapboxgl-1.13`、`ol`）。 */
  id: string;
  /** 渲染器家族（对应 `metadata["maputnik:renderer"]` 的主值）。 */
  renderer: MapRendererFamily;
  /** 写入 `metadata["maputnik:renderer_version"]` 的规范版本标识。 */
  version: string;
  /** 该版本对应的实际运行时版本（用于界面展示与文档）。 */
  runtimeVersion: string;
  /** 默认展示名称。 */
  label: string;
  /** 是否强制要求 Mapbox 访问令牌（Mapbox GL JS v2+）。 */
  requiresAccessToken: boolean;
}

export const MAPBOXGL_3_ENGINE_ID = "mapboxgl";
export const MAPBOXGL_1_13_ENGINE_ID = "mapboxgl-1.13";
export const MAPBOXGL_1_13_WEBGL2_ENGINE_ID = "mapboxgl-1.13-webgl2";

/** 内置引擎版本目录（当前 npm 依赖版本 + 本地 Mapbox GL JS 1.13 fork / WebGL2 fork）。 */
export const MAP_ENGINE_CATALOG: readonly MapEngineOption[] = [
  {
    id: "mlgljs",
    renderer: "mlgljs",
    version: "6",
    runtimeVersion: "6.23.1",
    label: "MapLibre GL JS 6.23.1",
    requiresAccessToken: false,
  },
  {
    id: MAPBOXGL_3_ENGINE_ID,
    renderer: "mapboxgl",
    version: "3",
    runtimeVersion: "3.37.1",
    label: "Mapbox GL JS 3.37.1 (npm)",
    requiresAccessToken: true,
  },
  {
    id: MAPBOXGL_1_13_ENGINE_ID,
    renderer: "mapboxgl",
    version: "1.13",
    runtimeVersion: "1.13.3",
    label: "Mapbox GL JS 1.13.3 (local fork)",
    requiresAccessToken: false,
  },
  {
    id: MAPBOXGL_1_13_WEBGL2_ENGINE_ID,
    renderer: "mapboxgl",
    version: "1.13-webgl2",
    runtimeVersion: "1.13.3",
    label: "Mapbox GL JS 1.13.3 WebGL2 (local fork)",
    requiresAccessToken: false,
  },
  {
    id: "ol",
    renderer: "ol",
    version: "10",
    runtimeVersion: "10.11.0",
    label: "OpenLayers 10.11.0 (experimental)",
    requiresAccessToken: false,
  },
];

function defaultEngineForRenderer(renderer: MapRendererFamily): MapEngineOption {
  const engine = MAP_ENGINE_CATALOG.find(option => option.renderer === renderer);
  if (!engine) {
    // 目录始终包含 mlgljs，这里仅作为类型收窄兜底
    return MAP_ENGINE_CATALOG[0];
  }
  return engine;
}

function parseRendererValue(raw: unknown): { renderer: MapRendererFamily; inlineVersion?: string } {
  if (typeof raw !== "string") return { renderer: "mlgljs" };
  const trimmed = raw.trim();
  if (!trimmed) return { renderer: "mlgljs" };
  if (trimmed === "ol") return { renderer: "ol" };
  if (trimmed === "mlgljs") return { renderer: "mlgljs" };
  const mapboxMatch = /^mapboxgl(?:[-@](.+))?$/.exec(trimmed);
  if (mapboxMatch) {
    return { renderer: "mapboxgl", inlineVersion: mapboxMatch[1] };
  }
  return { renderer: "mlgljs" };
}

/** 从样式 metadata 读取渲染器家族；未知值或缺省回退 `mlgljs`。 */
export function rendererFromMetadata(metadata: unknown): MapRendererFamily {
  return parseRendererValue((metadata as Record<string, unknown> | undefined)?.["maputnik:renderer"]).renderer;
}

/**
 * 规范化版本字符串为内置引擎版本标识：
 * - Mapbox GL JS：`1` / `1.13` / `1.13.2` / `1.13.3` → `1.13`（本地 fork）；
 *   `1.13-webgl2` / `1.13.3-webgl2` / `webgl2` → `1.13-webgl2`（WebGL2 fork）；
 *   `3` / `3.x` → `3`（npm 3.x）
 * - MapLibre GL JS → `6`；OpenLayers → `10`
 * 缺省或无法识别的版本回退到该渲染器的默认版本。
 */
export function normalizeEngineVersion(renderer: MapRendererFamily, rawVersion?: unknown): string {
  const raw = typeof rawVersion === "number"
    ? String(rawVersion)
    : typeof rawVersion === "string"
      ? rawVersion.trim()
      : "";
  if (renderer === "mapboxgl") {
    const normalized = raw.toLowerCase().replace(/[\s_]+/g, "-");
    if (
      normalized === "webgl2"
      || normalized === "1-webgl2"
      || /^1(?:\.13(?:\.\d+)?)?-(?:webgl2|webgl-2)$/.test(normalized)
    ) {
      return "1.13-webgl2";
    }
    if (raw && /^1(?:$|\.|x)/i.test(raw)) return "1.13";
    return "3";
  }
  if (renderer === "ol") return "10";
  return "6";
}

/** 列出某个渲染器家族下可选的引擎版本，默认版本排在首位。 */
export function enginesForRenderer(renderer: unknown): readonly MapEngineOption[] {
  const parsed = typeof renderer === "string" ? parseRendererValue(renderer).renderer : "mlgljs";
  return MAP_ENGINE_CATALOG.filter(option => option.renderer === parsed);
}

/**
 * 从样式 metadata 解析具体引擎（家族 + 版本）。
 * 版本来源优先级：`maputnik:renderer` 内的内联后缀（如 `mapboxgl@1.13` / `mapboxgl-1.13`）
 * > `metadata["maputnik:renderer_version"]` > 调用方提供的默认版本（如 MapService 配置）。
 */
export function engineFromMetadata(metadata: unknown, fallbackVersion?: string): MapEngineOption {
  const meta = (metadata ?? {}) as Record<string, unknown>;
  const parsed = parseRendererValue(meta["maputnik:renderer"]);
  if (parsed.renderer === "mapboxgl") {
    const version = normalizeEngineVersion(
      "mapboxgl",
      parsed.inlineVersion ?? meta["maputnik:renderer_version"] ?? fallbackVersion,
    );
    return MAP_ENGINE_CATALOG.find(option => option.renderer === "mapboxgl" && option.version === version)
      ?? defaultEngineForRenderer("mapboxgl");
  }
  return defaultEngineForRenderer(parsed.renderer);
}