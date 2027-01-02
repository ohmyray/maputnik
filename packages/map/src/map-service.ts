import { Service } from "cordis";
import type { Context } from "cordis";
import * as maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import type {
  AnimationOptions,
  ControlPosition,
  EaseToOptions,
  FitBoundsOptions,
  FlyToOptions,
  IControl,
  JumpToOptions,
  LngLatBoundsLike,
  LngLatLike,
  Map as MaplibreMap,
  MapOptions,
  NavigationControlOptions,
  PointLike,
  QueryRenderedFeaturesOptions,
} from "maplibre-gl";
import type {
  Map as MapboxMap,
  MapOptions as MapboxMapOptions,
  NavigationControlOptions as MapboxNavigationControlOptions,
} from "mapbox-gl/esm";
import type {} from "@maputnik/cordis";
import type { MapEngineOption, MapRendererFamily, StyleSpecificationWithId } from "@maputnik/core";
import {
  MAPBOXGL_1_13_ENGINE_ID,
  MAPBOXGL_1_13_WEBGL2_ENGINE_ID,
  MAP_ENGINE_CATALOG,
  createEmptyStyle,
  engineFromMetadata,
  isPlainObject,
  rendererFromMetadata,
  replaceAccessTokens,
} from "@maputnik/core";
import {
  buildPreviewStyle,
  createEmptyPreviewStyleIdMap,
  remapPreviewStyleIds,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
} from "./preview-style";
import type { PreviewStyleIdMap } from "./preview-style";
import { buildInspectStyle, normalizeInspectLayerId } from "./inspect";
import { ZoomControl } from "./zoom-control";
import { OpenLayersBackend } from "./openlayers-backend";
import { rewritePmtilesSources } from "./pmtiles";
import type { RewrittenPmtilesStyle } from "./pmtiles";
import { installMapbox113PmtilesSource } from "./mapbox113-pmtiles";
import type { OpenLayersBackendLike, OpenLayersCallbacks } from "./openlayers-backend";
import type {
  MapBounds,
  MapDebugOptions,
  MapFeatureEvent,
  MapFeatureInfo,
  MapLngLat,
  MapMode,
  MapModeEvent,
  MapPoint,
  MapQueryGeometry,
  MapQueryPoint,
  MapSearchResult,
  MapSourceAnalysis,
  MapViewState,
} from "./types";

/** 可注入的地图实例工厂，默认使用 `maplibre-gl` 的 `Map`；测试可替换为假实现。 */
export type MapFactory = (options: MapOptions) => MaplibreMap | Promise<MaplibreMap>;

/** 支持的渲染器：MapLibre GL JS（默认）、Mapbox GL JS、OpenLayers（实验）。 */
export type MapRenderer = MapRendererFamily;

/** MapLibre 与 Mapbox GL 共享的底层 GL 地图实例联合类型。 */
export type GlMap = MaplibreMap | MapboxMap;

/** Mapbox GL 运行时模块（按需动态加载，测试可注入假实现）。 */
export interface MapboxGlRuntime {
  Map: new (options: MapboxMapOptions) => MapboxMap;
  NavigationControl: new (options?: MapboxNavigationControlOptions) => unknown;
  /** Mapbox GL JS 1.13 运行时导出的 Style 类（用于注册 PMTiles vector 源封装） */
  Style?: {
    getSourceType?(name: string): any;
    setSourceType?(name: string, sourceType: any): void;
  };
  version?: string;
}

/** 加载 Mapbox GL 运行时模块的工厂（默认动态 import `mapbox-gl/esm` 或加载本地 fork 脚本）。 */
export type MapboxGlLoader = () => Promise<MapboxGlRuntime>;

/** 本地脚本版 Mapbox GL JS 引擎（如 1.13 fork / WebGL2 fork）配置。 */
export interface MapboxGlScriptEngineOptions {
  /** UMD 脚本地址；默认使用内置地址（相对文档基准 URL 解析），可指定任意自托管构建 */
  scriptUrl?: string;
  /** 样式地址；提供时在激活该引擎期间挂载 `<link data-maputnik-engine="...">`，切换/卸载时移除 */
  cssUrl?: string;
  /** 自定义运行时加载器（测试或替换构建时使用） */
  loader?: MapboxGlLoader;
  /** 传给 Map 的额外初始化选项（与 mapboxMapOptions 合并，后者优先；WebGL2 fork 默认 `useWebGL2: true`） */
  mapOptions?: Record<string, unknown>;
}

/** 地理编码搜索提供者（默认使用 Nominatim），测试或私有部署可注入。 */
export type MapSearchProvider = (query: string) => Promise<MapSearchResult[]>;

export interface MapServiceConfig {
  /** 自定义地图工厂（测试或替换 MapLibre 引擎时使用） */
  createMap?: MapFactory;
  /** 自定义 Mapbox GL 3.x（npm）运行时加载器（测试或替换 Mapbox 引擎时使用） */
  loadMapboxGl?: MapboxGlLoader;
  /** 按引擎 id 覆盖本地脚本引擎配置（如 `mapboxgl-1.13`、`mapboxgl-1.13-webgl2` 的脚本/样式/加载器/Map 选项） */
  mapboxGlEngines?: Record<string, MapboxGlScriptEngineOptions>;
  /** Mapbox GL JS 默认引擎版本（样式 metadata `maputnik:renderer_version` 缺省时使用，例如 `1.13` / `1.13-webgl2`） */
  rendererVersion?: string;
  /** 自定义 OpenLayers 后端工厂（测试或替换 OpenLayers 引擎时使用） */
  createOpenLayersBackend?: (callbacks: OpenLayersCallbacks) => OpenLayersBackendLike;
  /** 传给 MapLibre Map 的额外初始化选项 */
  mapOptions?: Partial<MapOptions>;
  /** 传给 Mapbox GL Map 的额外初始化选项 */
  mapboxMapOptions?: Partial<MapboxMapOptions>;
  /**
   * 地图内置控件、交互提示与 OpenLayers 覆盖层的本地化文案工厂（如 MapLibre/Mapbox `locale` 选项）；
   * 返回值与显式传入的 `mapOptions.locale` / `mapboxMapOptions.locale` 合并，后者优先。
   */
  controlLocale?: () => Record<string, string>;
  /** Mapbox GL 访问令牌回退值；样式 metadata `maputnik:mapbox_access_token` 优先 */
  mapboxAccessToken?: string;
  /** 空样式预览时的背景层颜色 */
  previewBackgroundColor?: string;
  /** 样式里没有 center 时的默认中心点 */
  center?: MapLngLat;
  /** 样式里没有 zoom 时的默认缩放级别 */
  zoom?: number;
  /** 鼠标移动时是否查询要素并派发 `map/hover`（默认 true） */
  queryHoverFeatures?: boolean;
  /** 初始工作模式（默认 map；inspect 为检查器模式） */
  mode?: MapMode;
  /** 初始调试选项（瓦片边界、碰撞框、过绘制检查、最大缩放） */
  debugOptions?: MapDebugOptions;
  /** 自定义地理编码搜索实现 */
  searchProvider?: MapSearchProvider;
  /**
   * 运行时矢量图层/字段探测的最短间隔（毫秒，默认 5000，与 React 版 LayerWatcher 一致）；
   * 设为 0 可关闭节流（测试用）。
   */
  sourceAnalysisThrottleMs?: number;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 从样式 metadata 读取渲染器家族，默认 mlgljs；识别 mapboxgl（含版本化写法）与 ol 实验渲染器。 */
export function rendererFromStyle(style: StyleSpecificationWithId): MapRenderer {
  return rendererFromMetadata((style as any)?.metadata);
}

/** 从样式 metadata 解析具体引擎（家族 + 版本），支持 `maputnik:renderer_version` 与 `mapboxgl@1.13` 等写法。 */
export function engineFromStyle(style: StyleSpecificationWithId, fallbackVersion?: string): MapEngineOption {
  return engineFromMetadata((style as any)?.metadata, fallbackVersion);
}

/** 缺少 Mapbox 访问令牌时统一使用的错误标记（界面层据此展示本地化指引）。 */
export const MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR = "MAPBOX_ACCESS_TOKEN_REQUIRED";

/** 从样式 metadata 读取 Mapbox 访问令牌（`maputnik:mapbox_access_token`）。 */
export function mapboxTokenFromStyle(style: StyleSpecificationWithId): string | undefined {
  const token = (style as any)?.metadata?.["maputnik:mapbox_access_token"];
  if (typeof token !== "string") return undefined;
  const trimmed = token.trim();
  return trimmed ? trimmed : undefined;
}

function transformRequestUrl(url: string): { url: string } {
  let nextUrl = url;
  if (nextUrl.startsWith("/") && typeof window !== "undefined" && window.location) {
    nextUrl = `${window.location.origin}${nextUrl}`;
  }
  return { url: nextUrl };
}

/** 只取会影响矢量图层探测结果的 source 定义字段，避免每次编辑都序列化内联 GeoJSON。 */
function styleSourceSignature(style: StyleSpecificationWithId): string {
  const sources = isPlainObject(style?.sources) ? style.sources : {};
  return JSON.stringify(
    Object.entries(sources).map(([sourceId, source]) => [
      sourceId,
      isPlainObject(source) ? source.type : null,
      isPlainObject(source) ? source.url ?? null : null,
      isPlainObject(source) ? source.tiles ?? null : null,
    ]),
  );
}

function emptySourceAnalysis(): MapSourceAnalysis {
  return { sources: {}, fields: {} };
}

async function defaultLoadMapboxGl(): Promise<MapboxGlRuntime> {
  const mod = await import("mapbox-gl/esm");
  return {
    Map: mod.Map as unknown as MapboxGlRuntime["Map"],
    NavigationControl: mod.NavigationControl as unknown as MapboxGlRuntime["NavigationControl"],
  };
}

/**
 * Mapbox GL JS 3.x 的样式规范使用 `projection: { name }`（且不支持 MapLibre 的
 * `vertical-perspective`），而 MapLibre 样式使用 `projection: { type }`。直接传入
 * `{ type }` 会让 Mapbox 内部样式校验在读取 `valueSpec.expression` 时抛出未捕获的
 * TypeError；这里在挂载 / setStyle 前做兼容转换，1.13 fork 不认识 projection 根属性时直接省略。
 */
const MAPBOXGL_PROJECTION_NAMES = new Set([
  "albers",
  "equalEarth",
  "equirectangular",
  "lambertConformalConic",
  "mercator",
  "naturalEarth",
  "winkelTripel",
  "globe",
]);

function rewriteProjectionForMapbox(style: StyleSpecificationWithId, legacyScriptEngine: boolean): StyleSpecificationWithId {
  const projection = (style as any).projection;
  if (!projection || typeof projection !== "object" || Array.isArray(projection)) return style;
  const { type, name, ...rest } = projection as Record<string, unknown>;
  const resolvedName = typeof name === "string" && name
    ? name
    : (typeof type === "string" && type ? type : undefined);
  if (legacyScriptEngine || !resolvedName || !MAPBOXGL_PROJECTION_NAMES.has(resolvedName)) {
    const { projection: _omitted, ...withoutProjection } = style as any;
    return withoutProjection as StyleSpecificationWithId;
  }
  return { ...(style as any), projection: { ...rest, name: resolvedName } } as StyleSpecificationWithId;
}

function adaptStyleForMapbox(style: StyleSpecificationWithId, engineId: string): RewrittenPmtilesStyle {
  const rewritten = rewritePmtilesSources(style, "raw");
  const legacyScriptEngine = engineId === MAPBOXGL_1_13_ENGINE_ID || engineId === MAPBOXGL_1_13_WEBGL2_ENGINE_ID;
  return {
    ...rewritten,
    style: rewriteProjectionForMapbox(rewritten.style, legacyScriptEngine),
  };
}

export const DEFAULT_MAPBOXGL_113_SCRIPT_URL = "engines/mapbox-gl-1.13/mapbox-gl.js";
export const DEFAULT_MAPBOXGL_113_CSS_URL = "engines/mapbox-gl-1.13/mapbox-gl.css";
export const DEFAULT_MAPBOXGL_113_WEBGL2_SCRIPT_URL = "engines/mapbox-gl-1.13-webgl2/mapbox-gl.js";
export const DEFAULT_MAPBOXGL_113_WEBGL2_CSS_URL = "engines/mapbox-gl-1.13-webgl2/mapbox-gl.css";

interface MapboxScriptEngineDefaults {
  scriptUrl: string;
  mapOptions: Record<string, unknown>;
}

const MAPBOXGL_SCRIPT_ENGINE_DEFAULTS: Record<string, MapboxScriptEngineDefaults> = {
  [MAPBOXGL_1_13_ENGINE_ID]: {
    scriptUrl: DEFAULT_MAPBOXGL_113_SCRIPT_URL,
    mapOptions: {},
  },
  [MAPBOXGL_1_13_WEBGL2_ENGINE_ID]: {
    scriptUrl: DEFAULT_MAPBOXGL_113_WEBGL2_SCRIPT_URL,
    mapOptions: { useWebGL2: true },
  },
};

/** 将相对资源地址按当前文档基准 URL 解析为绝对地址；绝对 URL / data / blob 原样返回。 */
function resolveBrowserUrl(url: string): string {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) return url;
  const base = typeof document !== "undefined" && document.baseURI ? document.baseURI : "http://localhost/";
  try {
    return new URL(url, base).href;
  } catch {
    return url;
  }
}

function mapboxRuntimeFromGlobal(value: any, versionPrefix: string): MapboxGlRuntime | undefined {
  if (!value || typeof value.Map !== "function" || typeof value.NavigationControl !== "function") return undefined;
  if (typeof value.version === "string" && !value.version.startsWith(versionPrefix)) return undefined;
  return {
    Map: value.Map as MapboxGlRuntime["Map"],
    NavigationControl: value.NavigationControl as MapboxGlRuntime["NavigationControl"],
    Style: value.Style as MapboxGlRuntime["Style"],
    version: typeof value.version === "string" ? value.version : undefined,
  };
}

const mapboxGlScriptPromises = new Map<string, Promise<MapboxGlRuntime>>();
let mapboxGlScriptQueue: Promise<unknown> = Promise.resolve();

/**
 * 以 `<script>` 方式按 URL 串行加载 UMD 版 Mapbox GL JS 1.13 本地构建
 * （支持优化 fork / WebGL2 fork 等多个脚本引擎），从 `window.mapboxgl` 取回并快照运行时；
 * 同一 URL 只加载一次，失败后清理缓存允许重试。串行加载可避免两个 UMD 构建同时改写全局 `window.mapboxgl` 时串包。
 */
export function loadMapboxGlScript(
  url = DEFAULT_MAPBOXGL_113_SCRIPT_URL,
  engineId = MAPBOXGL_1_13_ENGINE_ID,
): Promise<MapboxGlRuntime> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error(`Mapbox GL JS 1.13 (${engineId}) can only be loaded in a browser environment`));
  }
  const resolvedUrl = resolveBrowserUrl(url);
  const cached = mapboxGlScriptPromises.get(resolvedUrl);
  if (cached) return cached;
  const win = window as any;

  const load = () => new Promise<MapboxGlRuntime>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = resolvedUrl;
    script.async = true;
    script.dataset.maputnikEngine = engineId;
    script.onload = () => {
      const runtime = mapboxRuntimeFromGlobal(win.mapboxgl, "1.13");
      if (!runtime) {
        mapboxGlScriptPromises.delete(resolvedUrl);
        script.remove();
        reject(new Error(`Mapbox GL JS 1.13 loaded from ${resolvedUrl} but did not expose a 1.13 runtime`));
        return;
      }
      resolve(runtime);
    };
    script.onerror = () => {
      mapboxGlScriptPromises.delete(resolvedUrl);
      script.remove();
      reject(new Error(`Failed to load Mapbox GL JS 1.13 from ${resolvedUrl}`));
    };
    document.head.appendChild(script);
  });
  const promise = mapboxGlScriptQueue.catch(() => undefined).then(load);
  mapboxGlScriptQueue = promise.catch(() => undefined);
  mapboxGlScriptPromises.set(resolvedUrl, promise);
  return promise;
}

/** 兼容旧调用：加载 Mapbox GL JS 1.13 UMD 脚本（默认使用优化 fork 引擎 id）。 */
export function loadMapboxGl113FromScript(
  url = DEFAULT_MAPBOXGL_113_SCRIPT_URL,
  engineId = MAPBOXGL_1_13_ENGINE_ID,
): Promise<MapboxGlRuntime> {
  return loadMapboxGlScript(url, engineId);
}

let pmtilesRegistered = false;
function ensurePmtilesProtocol(): void {
  if (pmtilesRegistered) return;
  pmtilesRegistered = true;
  try {
    const protocol = new Protocol({ metadata: true });
    maplibregl.addProtocol("pmtiles", protocol.tile as any);
  } catch {
    // 重复注册或运行环境不支持时忽略，普通 HTTP 瓦片不受影响
  }
}

/**
 * MapService（`ctx.map`）：把 MapLibre GL / Mapbox GL / OpenLayers 地图的生命周期、
 * 样式同步、相机命令、要素查询与交互事件统一封装为一个 Cordis 服务。
 *
 * 职责边界：
 * - 地图预览样式由 `ctx.style` 的 `style/changed` 事件驱动（有校验错误时使用 dirtyStyle）；
 * - 组件只负责把容器挂载到 `ctx.map.attach(container)`，并通过 `map/view` 等事件同步界面；
 * - 后续地图交互（相机移动、要素拾取、点击/悬停事件、控件等）都通过本服务完成，
 *   底层地图实例保持私有，避免组件或插件绕过 Cordis 层直接操作地图。
 */
function setOwnValue<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

export class MapService extends Service<MapServiceConfig> {
  static inject = ["style"];

  private map: GlMap | undefined;
  private ol: OpenLayersBackendLike | undefined;
  private activeRenderer: MapRenderer | undefined;
  private activeEngineId: string | undefined;
  private mapboxRuntime: MapboxGlRuntime | undefined;
  private mapboxToken: string | undefined;
  private mapboxScriptCssLink: { engineId: string; link: HTMLLinkElement } | undefined;
  private container: HTMLElement | undefined;
  private attachToken = 0;
  private state: MapViewState;
  private mode: MapMode;
  private debugOptions: MapDebugOptions;
  private navControl: IControl | undefined;
  private zoomControl: IControl | undefined;
  private sourceAnalysis: MapSourceAnalysis = emptySourceAnalysis();
  private sourceAnalysisTimer: ReturnType<typeof setTimeout> | undefined;
  private sourceAnalysisLastRunAt = 0;
  private sourceSignature = "";
  private previewIdMap: PreviewStyleIdMap = createEmptyPreviewStyleIdMap();

  constructor(ctx: Context, config: MapServiceConfig = {}) {
    super(ctx, "map", true);
    this.config = config;
    this.mode = config.mode ?? "map";
    this.debugOptions = { ...(config.debugOptions ?? {}) };
    const center = config.center ?? DEFAULT_MAP_CENTER;
    this.state = {
      ready: false,
      zoom: config.zoom ?? DEFAULT_MAP_ZOOM,
      center: [center[0], center[1]],
      bearing: 0,
      pitch: 0,
      bounds: null,
      error: "",
    };

    // 样式变化时自动同步到地图（即使地图尚未挂载也不会出错，挂载时会读取最新样式）
    this.ctx.on("style/changed", () => {
      this.refreshStyle();
    });
    // 选中图层变化时，检查器模式下的高亮层需要刷新
    this.ctx.on("style/selection", () => {
      if (this.mode === "inspect") this.refreshStyle();
    });
  }

  protected stop(): void {
    this.detach();
  }

  /* ------------------------------ 状态读取 ------------------------------ */

  get attached(): boolean {
    return this.map !== undefined || this.ol !== undefined;
  }

  /** 当前挂载的渲染器类型；未挂载时返回 undefined。 */
  get renderer(): MapRenderer | undefined {
    return this.activeRenderer;
  }

  /** 当前挂载的具体引擎（含版本）；未挂载时返回 undefined。 */
  get engine(): MapEngineOption | undefined {
    return this.activeEngineId
      ? MAP_ENGINE_CATALOG.find(option => option.id === this.activeEngineId)
      : undefined;
  }

  get ready(): boolean {
    return this.state.ready;
  }

  get zoom(): number {
    return this.state.zoom;
  }

  get center(): MapLngLat {
    return [this.state.center[0], this.state.center[1]];
  }

  get bearing(): number {
    return this.state.bearing;
  }

  get pitch(): number {
    return this.state.pitch;
  }

  get bounds(): MapBounds | null {
    const bounds = this.state.bounds;
    if (!bounds) return null;
    return [
      [bounds[0][0], bounds[0][1]],
      [bounds[1][0], bounds[1][1]],
    ];
  }

  get error(): string {
    return this.state.error;
  }

  /** 当前地图工作模式：map（普通预览）/ inspect（检查器）。 */
  get mapMode(): MapMode {
    return this.mode;
  }

  get inspectModeEnabled(): boolean {
    return this.mode === "inspect";
  }

  get debug(): MapDebugOptions {
    return { ...this.debugOptions };
  }

  /** 返回当前视图状态的独立副本，便于 Vue 等响应式桥接层持有。 */
  getViewState(): MapViewState {
    return {
      ...this.state,
      center: [this.state.center[0], this.state.center[1]],
      bounds: this.bounds,
    };
  }

  /** 返回运行时从已加载矢量瓦片探测到的目录（source → vector layers / 字段）。 */
  getSourceAnalysis(): MapSourceAnalysis {
    const fields: Record<string, Record<string, string[]>> = {};
    for (const [sourceId, layers] of Object.entries(this.sourceAnalysis.fields)) {
      const copiedFields: Record<string, string[]> = {};
      for (const [layerId, names] of Object.entries(layers)) {
        setOwnValue(copiedFields, layerId, names.slice());
      }
      setOwnValue(fields, sourceId, copiedFields);
    }
    const sources: Record<string, string[]> = {};
    for (const [sourceId, layers] of Object.entries(this.sourceAnalysis.sources)) {
      setOwnValue(sources, sourceId, layers.slice());
    }
    return { sources, fields };
  }

  /* ------------------------------ 样式 ------------------------------ */

  /**
   * 把 metadata 中的访问令牌解析到实际发给渲染器的样式副本（对应 React 版地图组件中的
   * `replaceAccessTokens(mapStyle)`）：MapTiler / Thunderforest / LocationIQ 替换 `{key}` 占位符，
   * Stadia 追加 `api_key` 查询参数。只修改副本，不回写 `ctx.style` 或持久化存储。
   */
  private resolveStyleAccessTokens(style: StyleSpecificationWithId): StyleSpecificationWithId {
    try {
      return replaceAccessTokens(style, { allowFallback: true }) as StyleSpecificationWithId;
    } catch {
      return style;
    }
  }

  /**
   * style-spec 的 `isObjectLiteral()` 在 root `state` / `font-faces` 自身拥有 `constructor`
   * 键时会误判为非普通对象，导致 MapLibre 内部 `validateStyle` 拒绝加载（编辑器侧校验已
   * 在 core `validateStyle` 中规避该误判）。这类样式在传给 MapLibre 时跳过其内部重复校验，
   * 其余普通样式仍保留引擎校验；若显式配置 `mapOptions.validateStyle: false` 则始终跳过。
   */
  private shouldValidatePreviewStyle(style: StyleSpecificationWithId): boolean {
    const configured = (this.config.mapOptions as Record<string, unknown> | undefined)?.validateStyle;
    if (configured === false) return false;
    const hasOwnConstructorMap = (value: unknown): boolean => (
      value !== null
      && typeof value === "object"
      && !Array.isArray(value)
      && Object.prototype.hasOwnProperty.call(value, "constructor")
    );
    return !hasOwnConstructorMap((style as any).state) && !hasOwnConstructorMap((style as any)["font-faces"]);
  }

  private toPreviewSourceId(sourceId: string): string {
    return this.previewIdMap.sourceToPreview.get(sourceId) ?? sourceId;
  }

  private resolveSourceId(previewId: string): string {
    return this.previewIdMap.sourceByPreview.get(previewId) ?? previewId;
  }

  private toPreviewLayerId(layerId: string): string {
    return this.previewIdMap.layerToPreview.get(layerId) ?? layerId;
  }

  private resolveLayerId(previewId: string): string {
    return this.previewIdMap.layerByPreview.get(previewId) ?? previewId;
  }

  /**
   * 实际交给地图引擎（MapLibre / Mapbox / OpenLayers）前，把 source / layer 中与
   * Object.prototype 同名的 ID 换成安全预览 ID 并记录双向映射；公开的
   * getPreviewStyle/getActiveStyle 仍返回原始 ID 的样式。
   */
  private remapStyleForPreview(style: StyleSpecificationWithId): StyleSpecificationWithId {
    const remapped = remapPreviewStyleIds(style);
    this.previewIdMap = remapped.ids;
    return remapped.style;
  }

  private toPreviewQueryOptions<T extends QueryRenderedFeaturesOptions>(options: T | undefined): T | undefined {
    if (!options || options.layers == null || this.previewIdMap.layerToPreview.size === 0) return options;
    const translate = (id: string) => this.toPreviewLayerId(id);
    if (Array.isArray(options.layers)) {
      return { ...options, layers: options.layers.map(translate) };
    }
    if (typeof (options.layers as any)[Symbol.iterator] === "function") {
      return { ...options, layers: Array.from(options.layers as Iterable<string>).map(translate) as any };
    }
    return options;
  }

  /** 基于当前 `ctx.style`（优先 dirtyStyle）生成普通预览样式副本。 */
  getPreviewStyle(style?: StyleSpecificationWithId): StyleSpecificationWithId {
    const styleService = this.ctx.style;
    const source = style ?? styleService?.dirtyStyle ?? styleService?.style ?? createEmptyStyle();
    return buildPreviewStyle(this.resolveStyleAccessTokens(source), this.config.previewBackgroundColor);
  }

  /** 根据当前模式返回真正应用到地图的样式（inspect 时换用检查器配色并高亮选中图层）。 */
  getActiveStyle(style?: StyleSpecificationWithId): StyleSpecificationWithId {
    const styleService = this.ctx.style;
    const source = style ?? styleService?.dirtyStyle ?? styleService?.style ?? createEmptyStyle();
    const tokenized = this.resolveStyleAccessTokens(source);
    if (this.mode === "inspect") {
      return buildInspectStyle(tokenized, styleService?.selectedLayer);
    }
    return buildPreviewStyle(tokenized, this.config.previewBackgroundColor);
  }

  /** 手动把当前样式重新应用到地图（一般由 style/changed 自动触发）。 */
  refreshStyle(): void {
    const style = this.getActiveStyle();
    const nextSourceSignature = styleSourceSignature(style);
    if (this.map && nextSourceSignature !== this.sourceSignature) {
      // 源定义变化时清空旧的运行时探测结果，等待新瓦片加载后重新探测
      this.sourceSignature = nextSourceSignature;
      this.resetSourceAnalysis();
    }
    const targetEngine = engineFromStyle(style, this.config.rendererVersion);
    const targetRenderer = targetEngine.renderer;
    const nextMapboxToken = mapboxTokenFromStyle(style)
      ?? (this.config.mapboxAccessToken?.trim() || undefined);
    if (this.container && !this.map && !this.ol) {
      // 之前因缺少 Mapbox 访问令牌未能挂载：令牌补齐、切换渲染器或切换引擎版本时重新挂载
      const shouldAttach = targetRenderer !== this.activeRenderer
        || targetEngine.id !== this.activeEngineId
        || (targetRenderer === "mapboxgl" && targetEngine.requiresAccessToken && Boolean(nextMapboxToken));
      if (!shouldAttach) return;
      const container = this.container;
      this.detach();
      void this.attach(container);
      return;
    }
    if (
      this.isAttached() &&
      this.container &&
      (targetRenderer !== this.activeRenderer || targetEngine.id !== this.activeEngineId)
    ) {
      // 渲染器或引擎版本切换（对应 React App 中 maputnik:renderer 变化时重新挂载地图组件）
      void this.attach(this.container);
      return;
    }
    if (
      this.map &&
      this.container &&
      this.activeRenderer === "mapboxgl" &&
      targetRenderer === "mapboxgl" &&
      nextMapboxToken !== this.mapboxToken
    ) {
      // 样式里的 Mapbox 访问令牌变化时重新挂载，使 mapbox:// 请求使用新令牌
      const container = this.container;
      this.detach();
      void this.attach(container);
      return;
    }
    if (this.ol) {
      try {
        this.ol.setStyle(this.remapStyleForPreview(style));
        this.clearError();
      } catch (error) {
        this.setError(errorMessage(error));
      }
      return;
    }
    if (!this.map) return;
    try {
      const mappedStyle = this.remapStyleForPreview(style);
      const rewritten = targetRenderer === "mapboxgl"
        ? adaptStyleForMapbox(mappedStyle, targetEngine.id)
        : rewritePmtilesSources(mappedStyle, "native");
      if (targetRenderer === "mapboxgl") {
        (this.map as any).setStyle(rewritten.style as any);
      } else {
        (this.map as any).setStyle(rewritten.style as any, {
          validate: this.shouldValidatePreviewStyle(rewritten.style as unknown as StyleSpecificationWithId),
        });
      }
      this.clearError();
      this.syncMapViewFromEmptyStyle();
    } catch (error) {
      this.setError(errorMessage(error));
    }
  }

  /**
   * 对齐 React 版 App 行为：当样式尚无数据源与图层（新建/空白配置阶段）时，
   * 在样式设置里修改 center/zoom 会立即把当前地图视口跳转到该位置；
   * 非空样式或检查器/OL 渲染器不在此处移动视口。
   */
  private syncMapViewFromEmptyStyle(): void {
    if (!this.map || this.mode === "inspect") return;
    const raw = this.ctx.style?.dirtyStyle ?? this.ctx.style?.style;
    if (!raw) return;
    if ((raw.layers?.length ?? 0) > 0 || (isPlainObject(raw.sources) && Object.keys(raw.sources).length > 0)) return;
    const center = Array.isArray(raw.center) && raw.center.length >= 2
      ? [Number(raw.center[0]), Number(raw.center[1])] as [number, number]
      : undefined;
    const zoom = typeof raw.zoom === "number" ? raw.zoom : undefined;
    if (!center || !Number.isFinite(center[0]) || !Number.isFinite(center[1]) || zoom === undefined || !Number.isFinite(zoom)) return;
    const map = this.map as any;
    if (typeof map.jumpTo === "function") map.jumpTo({ center, zoom });
  }

  private isAttached(): boolean {
    return this.map !== undefined || this.ol !== undefined;
  }

  /* ------------------------------ 检查器与调试 ------------------------------ */

  /** 切换普通预览 / 检查器模式；未挂载时只记录模式，挂载后使用。 */
  setInspectMode(enabled: boolean): this {
    const mode: MapMode = enabled ? "inspect" : "map";
    if (mode === this.mode) return this;
    this.mode = mode;
    this.refreshStyle();
    const event: MapModeEvent = { mode, inspect: enabled };
    this.ctx.emit("map/mode", event);
    return this;
  }

  toggleInspectMode(): this {
    return this.setInspectMode(!this.inspectModeEnabled);
  }

  /** 合并调试选项（showTileBoundaries / showCollisionBoxes / showOverdrawInspector / maxZoom / debugToolbox）。 */
  setDebugOptions(options: Partial<MapDebugOptions>): this {
    const next: MapDebugOptions = { ...this.debugOptions, ...options };
    if ("maxZoom" in options && options.maxZoom === undefined) delete next.maxZoom;
    this.debugOptions = next;
    this.applyDebugOptions();
    this.ctx.emit("map/debug");
    return this;
  }

  private applyDebugOptions(): void {
    if (this.ol) {
      this.ol.setDebugToolbox?.(Boolean(this.debugOptions.debugToolbox));
      return;
    }
    const map = this.map as any;
    if (!map) return;
    map.showTileBoundaries = Boolean(this.debugOptions.showTileBoundaries);
    map.showCollisionBoxes = Boolean(this.debugOptions.showCollisionBoxes);
    map.showOverdrawInspector = Boolean(this.debugOptions.showOverdrawInspector);
    if (typeof map.setMaxZoom === "function") {
      if (typeof this.debugOptions.maxZoom === "number" && Number.isFinite(this.debugOptions.maxZoom)) {
        map.setMaxZoom(this.debugOptions.maxZoom);
      } else {
        map.setMaxZoom(22);
      }
    }
  }

  /** 清除最近一次地图错误（预览面板上的「关闭」按钮调用）。 */
  clearError(): void {
    if (!this.state.error) return;
    this.state = { ...this.state, error: "" };
    this.ctx.emit("map/view", this.getViewState());
  }

  /* ------------------------------ 生命周期 ------------------------------ */

  /**
   * 把地图挂载到指定容器。异步创建地图实例；如果在创建期间调用了 detach，
   * 新实例会立即销毁，不会泄漏。
   */
  async attach(container: HTMLElement): Promise<void> {
    const style = this.getActiveStyle();
    const targetEngine = engineFromStyle(style, this.config.rendererVersion);
    const targetRenderer = targetEngine.renderer;
    if (
      this.isAttached() &&
      this.container === container &&
      this.activeRenderer === targetRenderer &&
      this.activeEngineId === targetEngine.id
    ) return;
    this.detach();
    this.sourceSignature = styleSourceSignature(style);
    const token = ++this.attachToken;
    this.container = container;
    this.activeRenderer = targetRenderer;
    this.activeEngineId = targetEngine.id;

    const preview = style as any;
    const center: MapLngLat = Array.isArray(preview.center) && preview.center.length >= 2
      ? [Number(preview.center[0]), Number(preview.center[1])]
      : (this.config.center ?? DEFAULT_MAP_CENTER);
    const zoom = typeof preview.zoom === "number" ? preview.zoom : (this.config.zoom ?? DEFAULT_MAP_ZOOM);
    const nextMapboxToken = mapboxTokenFromStyle(style)
      ?? (this.config.mapboxAccessToken?.trim() || undefined);

    if (targetRenderer === "ol") {
      const backendRef: { current: OpenLayersBackendLike | undefined } = { current: undefined };
      const callbacks: OpenLayersCallbacks = {
        onReady: () => {
          if (!backendRef.current || this.ol !== backendRef.current) return;
          this.state = { ...this.state, ready: true };
          this.ctx.emit("map/ready", this.getViewState());
        },
        onViewChange: snapshot => {
          if (!backendRef.current || this.ol !== backendRef.current) return;
          this.state = {
            ...this.state,
            zoom: snapshot.zoom,
            center: [snapshot.center[0], snapshot.center[1]],
            bearing: snapshot.bearing,
            pitch: snapshot.pitch ?? 0,
            bounds: snapshot.bounds
              ? [[snapshot.bounds[0][0], snapshot.bounds[0][1]], [snapshot.bounds[1][0], snapshot.bounds[1][1]]]
              : null,
          };
          this.ctx.emit("map/view", this.getViewState());
        },
        onError: error => {
          if (!backendRef.current || this.ol !== backendRef.current) return;
          this.setError(errorMessage(error));
        },
        onFeatureEvent: (type, lngLat, point) => {
          const backend = backendRef.current;
          if (!backend || this.ol !== backend) return;
          const payload: MapFeatureEvent = {
            lngLat,
            point,
            features: backend.queryFeatures(point).map(feature => this.resolvePreviewFeatureInfo(feature)),
          };
          if (type === "click") this.ctx.emit("map/click", payload);
          else if (type === "dblclick") this.ctx.emit("map/dblclick", payload);
          else this.ctx.emit("map/contextmenu", payload);
        },
        onPointerMove: event => {
          const backend = backendRef.current;
          if (!backend || this.ol !== backend) return;
          if (this.config.queryHoverFeatures === false) return;
          if (!event) {
            this.ctx.emit("map/hover", null);
            return;
          }
          this.ctx.emit("map/hover", {
            lngLat: event.lngLat,
            point: event.point,
            features: backend.queryFeatures(event.point).map(feature => this.resolvePreviewFeatureInfo(feature)),
          } satisfies MapFeatureEvent);
        },
      };
      const backend = this.config.createOpenLayersBackend
        ? this.config.createOpenLayersBackend(callbacks)
        : new OpenLayersBackend(callbacks);
      backendRef.current = backend;
      this.ol = backend;
      try {
        const mappedStyle = this.remapStyleForPreview(style);
        await backend.attach(container, mappedStyle, {
          center,
          zoom,
          debugToolbox: Boolean(this.debugOptions.debugToolbox),
          locale: this.config.controlLocale?.(),
        });
      } catch (error) {
        if (token === this.attachToken) {
          if (this.ol === backend) this.ol = undefined;
          this.container = undefined;
          this.activeRenderer = undefined;
          this.activeEngineId = undefined;
          try {
            backend.detach();
          } catch {
            // 忽略失败后清理错误
          }
          this.setError(errorMessage(error));
        }
        return;
      }
      if (token !== this.attachToken || this.ol !== backend) {
        try {
          backend.detach();
        } catch {
          // 忽略过期后端清理错误
        }
        return;
      }
      this.applyDebugOptions();
      return;
    }

    let map: GlMap | undefined;

    if (targetRenderer === "mapboxgl") {
      if (targetEngine.requiresAccessToken && !nextMapboxToken) {
        // Mapbox GL JS v2+ 强制要求访问令牌；缺少时先给出明确提示，待填写令牌后自动挂载
        this.setError(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);
        return;
      }
      const scriptEngine = this.resolveMapboxScriptEngine(targetEngine.id);
      const mappedStyle = this.remapStyleForPreview(style);
      const rewritten = adaptStyleForMapbox(mappedStyle, targetEngine.id);
      const controlLocale = this.config.controlLocale?.();
      const mapOptions: Record<string, any> = {
        ...(scriptEngine?.mapOptions ?? {}),
        ...(this.config.mapboxMapOptions ?? {}),
      };
      if (controlLocale) {
        mapOptions.locale = { ...controlLocale, ...(mapOptions.locale ?? {}) };
      }
      const options = {
        ...mapOptions,
        container,
        style: rewritten.style as unknown as MapboxMapOptions["style"],
        center: center as unknown as MapboxMapOptions["center"],
        zoom,
        hash: (mapOptions as any).hash ?? true,
        transformRequest: (mapOptions as any).transformRequest ?? transformRequestUrl,
        attributionControl: typeof (mapOptions as any).attributionControl === "boolean" ? (mapOptions as any).attributionControl : true,
      } as unknown as MapboxMapOptions;
      if (nextMapboxToken) options.accessToken = nextMapboxToken;
      try {
        let runtime: MapboxGlRuntime;
        if (scriptEngine) {
          if (scriptEngine.cssUrl) {
            this.ensureMapboxScriptStylesheet(scriptEngine.cssUrl, targetEngine.id);
          }
          const loader = scriptEngine.loader
            ?? (() => loadMapboxGlScript(scriptEngine.scriptUrl, targetEngine.id));
          runtime = await loader();
        } else {
          const loader = this.config.loadMapboxGl ?? defaultLoadMapboxGl;
          runtime = await loader();
        }
        if (token !== this.attachToken) return;
        if (scriptEngine) {
          installMapbox113PmtilesSource(runtime.Style);
        }
        map = new runtime.Map(options) as unknown as GlMap;
        // Mapbox GL JS 1.13 把画布的 aria-label 硬编码为英文 "Map"，locale 选项覆盖不到，这里按本地化标题修正
        const localizedMapTitle = (options as any).locale?.["Map.Title"];
        const mapCanvas = typeof (map as any).getCanvas === "function" ? (map as any).getCanvas() : undefined;
        if (typeof localizedMapTitle === "string" && mapCanvas?.setAttribute) {
          mapCanvas.setAttribute("aria-label", localizedMapTitle);
        }
        this.mapboxRuntime = runtime;
        this.mapboxToken = nextMapboxToken;
      } catch (error) {
        if (token === this.attachToken) {
          this.removeMapboxScriptStylesheet();
          this.mapboxRuntime = undefined;
          this.mapboxToken = undefined;
          // 保留容器与目标引擎标识：切换引擎版本/渲染器或补齐令牌后 refreshStyle 可自动恢复
          this.setError(errorMessage(error));
        }
        return;
      }
    } else {
      const mappedStyle = this.remapStyleForPreview(style);
      const rewritten = rewritePmtilesSources(mappedStyle, "native");
      const mapOptions = this.config.mapOptions ?? {};
      const controlLocale = this.config.controlLocale?.();
      const options: MapOptions = {
        ...mapOptions,
        ...(controlLocale ? { locale: { ...controlLocale, ...(mapOptions.locale ?? {}) } } : {}),
        container,
        style: rewritten.style as unknown as MapOptions["style"],
        center: center as unknown as LngLatLike,
        zoom,
        hash: mapOptions.hash ?? true,
        transformRequest: mapOptions.transformRequest ?? transformRequestUrl,
        localIdeographFontFamily: mapOptions.localIdeographFontFamily ?? false,
        attributionControl: mapOptions.attributionControl ?? { compact: true },
        validateStyle: this.shouldValidatePreviewStyle(rewritten.style as unknown as StyleSpecificationWithId),
      };
      try {
        if (this.config.createMap) {
          map = await this.config.createMap(options);
        } else {
          ensurePmtilesProtocol();
          map = new maplibregl.Map(options);
        }
      } catch (error) {
        if (token === this.attachToken) {
          this.container = undefined;
          this.setError(errorMessage(error));
        }
        return;
      }
    }

    if (!map) return;
    if (token !== this.attachToken) {
      try {
        (map as any).remove();
      } catch {
        // 地图从未真正初始化成功时 remove 可能抛错，忽略即可
      }
      return;
    }

    this.map = map;
    this.state = { ...this.state, error: "" };
    this.navControl = undefined;
    this.zoomControl = undefined;
    this.bindMapEvents(map);
    this.applyDebugOptions();
    this.updateView();
  }

  /** 卸载地图并释放当前渲染器资源；可重复调用。 */
  detach(): void {
    this.attachToken++;
    this.removeMapboxScriptStylesheet();
    this.resetSourceAnalysis();
    this.sourceSignature = "";
    this.previewIdMap = createEmptyPreviewStyleIdMap();
    const map = this.map;
    const ol = this.ol;
    const hadState = Boolean(map || ol || this.container || this.state.error);
    this.map = undefined;
    this.ol = undefined;
    this.container = undefined;
    this.activeRenderer = undefined;
    this.activeEngineId = undefined;
    this.mapboxRuntime = undefined;
    this.mapboxToken = undefined;
    this.navControl = undefined;
    this.zoomControl = undefined;
    if (map) {
      try {
        map.remove();
      } catch {
        // 忽略卸载阶段的地图内部错误
      }
    }
    if (ol) {
      try {
        ol.detach();
      } catch {
        // 忽略卸载阶段 OL 内部错误
      }
    }
    this.state = { ...this.state, ready: false, bounds: null, error: "" };
    if (hadState) this.ctx.emit("map/view", this.getViewState());
  }

  /* ------------------------------ 相机命令 ------------------------------ */

  flyTo(options: FlyToOptions): this {
    if (this.ol) this.ol.flyTo(options);
    else (this.map as any)?.flyTo(options);
    return this;
  }

  easeTo(options: EaseToOptions): this {
    if (this.ol) this.ol.easeTo(options);
    else (this.map as any)?.easeTo(options);
    return this;
  }

  jumpTo(options: JumpToOptions): this {
    if (this.ol) this.ol.jumpTo(options);
    else (this.map as any)?.jumpTo(options);
    return this;
  }

  fitBounds(bounds: LngLatBoundsLike, options?: FitBoundsOptions): this {
    if (this.ol) this.ol.fitBounds(bounds, options);
    else (this.map as any)?.fitBounds(bounds, options);
    return this;
  }

  zoomIn(options?: AnimationOptions): this {
    if (this.ol) this.ol.zoomIn(options);
    else (this.map as any)?.zoomIn(options);
    return this;
  }

  zoomOut(options?: AnimationOptions): this {
    if (this.ol) this.ol.zoomOut(options);
    else (this.map as any)?.zoomOut(options);
    return this;
  }

  setZoom(zoom: number): this {
    if (this.ol) this.ol.setZoom(zoom);
    else (this.map as any)?.setZoom(zoom);
    return this;
  }

  setCenter(center: LngLatLike): this {
    if (this.ol) this.ol.setCenter(center);
    else (this.map as any)?.setCenter(center);
    return this;
  }

  setBearing(bearing: number): this {
    if (this.ol) this.ol.setBearing(bearing);
    else (this.map as any)?.setBearing(bearing);
    return this;
  }

  setPitch(pitch: number): this {
    if (this.ol) this.ol.setPitch(pitch);
    else (this.map as any)?.setPitch(pitch);
    return this;
  }

  resetNorth(options?: AnimationOptions): this {
    if (this.ol) this.ol.resetNorth(options);
    else (this.map as any)?.resetNorth(options);
    return this;
  }

  /** 停止当前正在执行的相机动画。 */
  stopAnimation(): this {
    if (this.ol) this.ol.stop();
    else (this.map as any)?.stop();
    return this;
  }

  resize(): this {
    if (this.ol) this.ol.resize();
    else (this.map as any)?.resize();
    return this;
  }

  addControl(control: IControl, position?: ControlPosition): this {
    if (!this.ol) (this.map as any)?.addControl(control, position);
    return this;
  }

  removeControl(control: IControl): this {
    if (!this.ol) (this.map as any)?.removeControl(control);
    return this;
  }

  /** 添加自定义缩放文本控件（对应 React ZoomControl）；未挂载时安全 no-op。 */
  addZoomControl(position: ControlPosition = "top-right", label = "Zoom:"): this {
    if (this.ol) {
      this.ol.addZoomControl?.(position, label);
      return this;
    }
    const map = this.map as any;
    if (!map || typeof map.addControl !== "function") return this;
    if (this.zoomControl) map.removeControl(this.zoomControl);
    const engine = this.activeRenderer === "mapboxgl" ? "mapboxgl" : "maplibregl";
    const control = new ZoomControl(label, engine);
    map.addControl(control, position);
    this.zoomControl = control as unknown as IControl;
    return this;
  }

  removeZoomControl(): this {
    if (this.ol) {
      this.ol.removeZoomControl?.();
      return this;
    }
    const map = this.map as any;
    if (map && this.zoomControl) map.removeControl(this.zoomControl);
    this.zoomControl = undefined;
    return this;
  }

  /** 添加导航控件（缩放文本 + 指北针 + 缩放按钮，默认右上角）；未挂载时安全 no-op。 */
  addNavigationControl(position: ControlPosition = "top-right", options?: NavigationControlOptions, zoomLabel = "Zoom:"): this {
    if (this.ol) {
      this.ol.addNavigationControl?.(position, options, zoomLabel);
      return this;
    }
    const map = this.map as any;
    if (!map || typeof map.addControl !== "function") return this;
    if (this.navControl) map.removeControl(this.navControl);
    this.addZoomControl(position, zoomLabel);
    let control: unknown;
    if (this.activeRenderer === "mapboxgl") {
      if (!this.mapboxRuntime) return this;
      control = new this.mapboxRuntime.NavigationControl({ visualizePitch: true, ...(options ?? {}) });
    } else {
      control = new maplibregl.NavigationControl({ visualizePitch: true, ...(options ?? {}) });
    }
    map.addControl(control, position);
    this.navControl = control as IControl;
    return this;
  }

  removeNavigationControl(): this {
    if (this.ol) {
      this.ol.removeNavigationControl?.();
      return this;
    }
    const map = this.map as any;
    if (map && this.navControl) map.removeControl(this.navControl);
    this.navControl = undefined;
    this.removeZoomControl();
    return this;
  }

  /* ------------------------------ 地理编码搜索 ------------------------------ */

  /** 搜索地点（默认 Nominatim forward geocoding）；空查询或失败时返回 []。 */
  async search(query: string): Promise<MapSearchResult[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    if (this.config.searchProvider) {
      try {
        return await this.config.searchProvider(trimmed);
      } catch {
        return [];
      }
    }
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(trimmed)}&format=geojson&polygon_geojson=1&addressdetails=1`;
      const response = await fetch(url);
      if (!response.ok) return [];
      const json: any = await response.json();
      return parseNominatimResults(json, trimmed);
    } catch {
      return [];
    }
  }

  /** 把搜索结果飞到视野中：有 bbox 时 fitBounds，否则 flyTo 到中心点。 */
  flyToSearchResult(result: MapSearchResult, options?: { padding?: number; zoom?: number }): this {
    if (result.bbox) {
      const [west, south, east, north] = result.bbox;
      return this.fitBounds([[west, south], [east, north]], {
        padding: options?.padding ?? 40,
        maxZoom: 14,
      });
    }
    return this.flyTo({ center: result.center, zoom: options?.zoom ?? 14 });
  }

  /* ------------------------------ 查询与投影 ------------------------------ */

  /** 查询当前渲染出的要素并归一化为 `MapFeatureInfo[]`。 */
  queryFeatures(
    geometryOrOptions?: MapQueryGeometry | QueryRenderedFeaturesOptions,
    options?: QueryRenderedFeaturesOptions,
  ): MapFeatureInfo[] {
    if (this.ol) {
      if (geometryOrOptions === undefined || this.isQueryOptions(geometryOrOptions)) return [];
      const layers = options?.layers != null
        ? Array.from(options.layers as Iterable<string>).map(id => this.toPreviewLayerId(id))
        : undefined;
      return this.ol
        .queryFeatures(geometryOrOptions, layers ? { layers } : undefined)
        .map(feature => this.resolvePreviewFeatureInfo(feature));
    }
    if (!this.map) return [];
    const map = this.map as any;
    try {
      let features: any[];
      if (geometryOrOptions === undefined || this.isQueryOptions(geometryOrOptions)) {
        const queryOptions = this.toPreviewQueryOptions(
          (geometryOrOptions ?? options) as QueryRenderedFeaturesOptions | undefined,
        );
        features = queryOptions
          ? map.queryRenderedFeatures(queryOptions)
          : map.queryRenderedFeatures();
      } else {
        features = map.queryRenderedFeatures(
          this.toMaplibreGeometry(geometryOrOptions),
          this.toPreviewQueryOptions(options),
        );
      }
      return features.map(feature => this.toFeatureInfo(feature));
    } catch {
      return [];
    }
  }

  /**
   * 查询某个 source 中当前已加载的要素（对应 React 版 LayerWatcher 使用的 `querySourceFeatures`）；
   * 仅支持 GL 后端，OpenLayers 或未挂载时返回 []。
   */
  querySourceFeatures(sourceId: string, options?: { sourceLayer?: string }): MapFeatureInfo[] {
    if (!this.map || this.ol) return [];
    try {
      const features = (this.map as any).querySourceFeatures?.(
        this.toPreviewSourceId(sourceId),
        options?.sourceLayer ? { sourceLayer: options.sourceLayer } : undefined,
      ) ?? [];
      return features.map((feature: any) => this.toFeatureInfo(feature));
    } catch {
      return [];
    }
  }

  /** 经纬度 → 屏幕像素坐标；地图未挂载时返回 null。 */
  project(lngLat: LngLatLike): MapPoint | null {
    if (this.ol) return this.ol.project(lngLat);
    if (!this.map) return null;
    const point = (this.map as any).project(lngLat);
    return { x: point.x, y: point.y };
  }

  /** 屏幕像素坐标 → 经纬度；地图未挂载时返回 null。 */
  unproject(point: MapQueryPoint): MapLngLat | null {
    if (this.ol) return this.ol.unproject(point);
    if (!this.map) return null;
    const position = Array.isArray(point) ? point : [point.x, point.y];
    const lngLat = (this.map as any).unproject(position as PointLike);
    return [lngLat.lng, lngLat.lat];
  }

  /* ------------------------------ 运行时矢量图层探测 ------------------------------ */

  private resetSourceAnalysis(): void {
    if (this.sourceAnalysisTimer) {
      clearTimeout(this.sourceAnalysisTimer);
      this.sourceAnalysisTimer = undefined;
    }
    this.sourceAnalysisLastRunAt = 0;
    const hadAnalysis = Object.keys(this.sourceAnalysis.sources).length > 0
      || Object.keys(this.sourceAnalysis.fields).length > 0;
    this.sourceAnalysis = emptySourceAnalysis();
    if (hadAnalysis) this.ctx.emit("map/vectorlayers", this.getSourceAnalysis());
  }

  /** 与 React 版 `lodash.throttle(..., 5000)` 对齐：首次立即探测，间隔内合并到尾部。 */
  private scheduleSourceAnalysis(): void {
    const throttleMs = Math.max(0, this.config.sourceAnalysisThrottleMs ?? 5000);
    if (throttleMs === 0) {
      this.analyzeSourceLayers();
      return;
    }
    const now = Date.now();
    const elapsed = now - this.sourceAnalysisLastRunAt;
    if (elapsed >= throttleMs) {
      this.sourceAnalysisLastRunAt = now;
      this.analyzeSourceLayers();
      return;
    }
    if (this.sourceAnalysisTimer) return;
    this.sourceAnalysisTimer = setTimeout(() => {
      this.sourceAnalysisTimer = undefined;
      this.sourceAnalysisLastRunAt = Date.now();
      this.analyzeSourceLayers();
    }, throttleMs - elapsed);
  }

  private analyzeSourceLayers(): void {
    const map = this.map as any;
    if (!map) return;

    const sources: Record<string, string[]> = {};
    const containers = map.style?.tileManagers ?? map.style?.sourceCaches ?? {};
    for (const previewSourceId of Object.keys(containers)) {
      const container = containers[previewSourceId];
      const source = container?._source ?? container?.getSource?.();
      const ids = source?.vectorLayerIds;
      if (Array.isArray(ids) && ids.length > 0) {
        const sourceId = this.resolveSourceId(previewSourceId);
        setOwnValue(sources, sourceId, [...new Set(ids.map((id: any) => String(id)))]);
      }
    }

    // 部分引擎/测试假实现不暴露内部 source cache：退化为查询已加载要素的 sourceLayer
    if (Object.keys(sources).length === 0 && typeof map.querySourceFeatures === "function") {
      const mapStyleSources = map.getStyle?.()?.sources;
      const styleSources = this.ctx.style?.style?.sources;
      const candidates: Array<{ actualId: string; displayId: string; source: any }> = isPlainObject(mapStyleSources)
        ? Object.entries(mapStyleSources).map(([actualId, source]) => ({
          actualId,
          displayId: this.resolveSourceId(actualId),
          source,
        }))
        : Object.entries((isPlainObject(styleSources) ? styleSources : {}) as Record<string, any>).map(([originalId, source]) => ({
          actualId: this.toPreviewSourceId(originalId),
          displayId: originalId,
          source,
        }));
      for (const { actualId, displayId, source } of candidates) {
        if (source?.type !== "vector" && source?.type !== "geojson") continue;
        try {
          const features: any[] = map.querySourceFeatures(actualId) ?? [];
          const layerIds: string[] = [...new Set<string>(
            features
              .map((feature: any) => feature?.sourceLayer)
              .filter((id: any): id is string => typeof id === "string" && id.length > 0),
          )];
          if (layerIds.length > 0) setOwnValue(sources, displayId, layerIds);
        } catch {
          // 忽略无法查询的 source
        }
      }
    }

    const fields: Record<string, Record<string, string[]>> = {};
    for (const [sourceId, layerIds] of Object.entries(sources)) {
      const actualSourceId = this.toPreviewSourceId(sourceId);
      const sourceFields: Record<string, string[]> = {};
      for (const layerId of layerIds) {
        const propertyNames = new Set<string>();
        try {
          const features = typeof map.querySourceFeatures === "function"
            ? map.querySourceFeatures(actualSourceId, { sourceLayer: layerId }) ?? []
            : [];
          for (const feature of features) {
            for (const name of Object.keys(feature?.properties ?? {})) {
              propertyNames.add(String(name));
            }
          }
        } catch {
          // 忽略单个 source-layer 查询失败
        }
        setOwnValue(sourceFields, layerId, [...propertyNames]);
      }
      setOwnValue(fields, sourceId, sourceFields);
    }

    const next: MapSourceAnalysis = { sources, fields };
    if (JSON.stringify(next) === JSON.stringify(this.sourceAnalysis)) return;
    this.sourceAnalysis = next;
    this.ctx.emit("map/vectorlayers", this.getSourceAnalysis());
  }

  /* ------------------------------ 内部实现 ------------------------------ */

  private isQueryOptions(value: MapQueryGeometry | QueryRenderedFeaturesOptions): value is QueryRenderedFeaturesOptions {
    if (Array.isArray(value)) return false;
    if ("x" in value && "y" in value) return false;
    return "layers" in value || "filter" in value || "availableImages" in value || "validate" in value;
  }

  private toMaplibreGeometry(geometry: MapQueryGeometry): any {
    const toPair = (point: MapQueryPoint): [number, number] =>
      Array.isArray(point) ? [point[0], point[1]] : [point.x, point.y];
    if (Array.isArray(geometry)) {
      if (typeof geometry[0] === "number") return [geometry[0], geometry[1]];
      return [toPair(geometry[0] as MapQueryPoint), toPair(geometry[1] as MapQueryPoint)];
    }
    return [geometry.x, geometry.y];
  }

  private resolveMapboxScriptEngine(engineId: string): {
    scriptUrl: string;
    cssUrl?: string;
    loader?: MapboxGlLoader;
    mapOptions: Record<string, unknown>;
  } | undefined {
    const defaults = MAPBOXGL_SCRIPT_ENGINE_DEFAULTS[engineId];
    const override = this.config.mapboxGlEngines?.[engineId];
    if (!defaults && !override) return undefined;
    return {
      scriptUrl: override?.scriptUrl ?? defaults?.scriptUrl ?? DEFAULT_MAPBOXGL_113_SCRIPT_URL,
      cssUrl: override?.cssUrl,
      loader: override?.loader,
      mapOptions: { ...(defaults?.mapOptions ?? {}), ...(override?.mapOptions ?? {}) },
    };
  }

  private ensureMapboxScriptStylesheet(url: string, engineId: string): void {
    if (typeof document === "undefined" || !document.head) return;
    const resolvedUrl = resolveBrowserUrl(url);
    if (this.mapboxScriptCssLink?.engineId === engineId && this.mapboxScriptCssLink.link.href === resolvedUrl) return;
    this.removeMapboxScriptStylesheet();
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = resolvedUrl;
    link.dataset.maputnikEngine = engineId;
    document.head.appendChild(link);
    this.mapboxScriptCssLink = { engineId, link };
  }

  private removeMapboxScriptStylesheet(): void {
    this.mapboxScriptCssLink?.link.remove();
    this.mapboxScriptCssLink = undefined;
  }

  private setError(message: string): void {
    this.state = { ...this.state, error: message };
    this.ctx.emit("map/view", this.getViewState());
    this.ctx.emit("map/error", message);
  }

  private updateView(): void {
    if (!this.map) return;
    const map = this.map as any;
    try {
      const center = map.getCenter();
      const bounds = map.getBounds();
      const boundsArray = bounds?.toArray?.();
      this.state = {
        ...this.state,
        zoom: map.getZoom(),
        center: [center.lng, center.lat],
        bearing: map.getBearing(),
        pitch: map.getPitch(),
        bounds: boundsArray
          ? [
            [boundsArray[0][0], boundsArray[0][1]],
            [boundsArray[1][0], boundsArray[1][1]],
          ]
          : null,
      };
    } catch (error) {
      this.setError(errorMessage(error));
      return;
    }
    this.ctx.emit("map/view", this.getViewState());
  }

  /** 把 OpenLayers 后端按预览 ID 返回的要素信息还原为用户原始 layer / source ID。 */
  private resolvePreviewFeatureInfo(feature: MapFeatureInfo): MapFeatureInfo {
    return {
      ...feature,
      layerId: normalizeInspectLayerId(this.resolveLayerId(feature.layerId)),
      source: typeof feature.source === "string" ? this.resolveSourceId(feature.source) : feature.source,
    };
  }

  private toFeatureInfo(feature: any): MapFeatureInfo {
    const layer = feature.layer as any;
    const rawLayerId = typeof layer?.id === "string" ? layer.id : "";
    const rawSource = feature.source ?? layer?.source ?? "";
    return {
      id: feature.id,
      layerId: normalizeInspectLayerId(this.resolveLayerId(rawLayerId)),
      layerType: layer?.type,
      source: typeof rawSource === "string" ? this.resolveSourceId(rawSource) : rawSource,
      sourceLayer: feature.sourceLayer ?? layer?.["source-layer"],
      properties: feature.properties ?? {},
      geometry: feature.geometry ?? null,
    };
  }

  private buildFeatureEvent(event: any): MapFeatureEvent {
    const point: MapPoint = { x: event?.point?.x ?? 0, y: event?.point?.y ?? 0 };
    const lngLat: MapLngLat = event?.lngLat
      ? [event.lngLat.lng, event.lngLat.lat]
      : (this.unproject(point) ?? [0, 0]);
    return {
      lngLat,
      point,
      features: this.queryFeatures(point),
    };
  }

  private bindMapEvents(map: GlMap): void {
    const listen = (type: string, listener: (event: any) => void) => {
      (map as any).on(type, listener);
    };

    listen("load", () => {
      if (this.map !== map) return;
      this.state = { ...this.state, ready: true };
      this.updateView();
      this.ctx.emit("map/ready", this.getViewState());
    });

    // 与 React 版 MapMaplibreGl 的 onDataChange 对齐：源瓦片数据到达时探测矢量图层与字段
    listen("data", (event: any) => {
      if (this.map !== map) return;
      if (event?.dataType !== "source" || !event?.tile) return;
      this.scheduleSourceAnalysis();
    });

    listen("error", (event: any) => {
      if (this.map !== map) return;
      const message = event?.error?.message;
      if (typeof message !== "string" || !message) return;
      // Mapbox GL 的令牌缺失/无效错误统一映射为标记，由界面展示本地化指引
      if (this.activeRenderer === "mapboxgl" && /access token/i.test(message) && /mapbox/i.test(message)) {
        this.setError(MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR);
        return;
      }
      this.setError(message);
    });

    for (const type of ["zoom", "moveend", "rotateend", "pitchend", "resize"]) {
      listen(type, () => {
        if (this.map === map) this.updateView();
      });
    }

    const emitFeatureEvent = (type: "click" | "dblclick" | "contextmenu", event: any) => {
      if (this.map !== map) return;
      const payload = this.buildFeatureEvent(event);
      if (type === "click") this.ctx.emit("map/click", payload);
      else if (type === "dblclick") this.ctx.emit("map/dblclick", payload);
      else this.ctx.emit("map/contextmenu", payload);
    };

    listen("click", event => emitFeatureEvent("click", event));
    listen("dblclick", event => emitFeatureEvent("dblclick", event));
    listen("contextmenu", event => emitFeatureEvent("contextmenu", event));

    if (this.config.queryHoverFeatures !== false) {
      listen("mousemove", (event: any) => {
        if (this.map !== map) return;
        this.ctx.emit("map/hover", this.buildFeatureEvent(event));
      });
      listen("mouseout", () => {
        if (this.map !== map) return;
        this.ctx.emit("map/hover", null);
      });
    }
  }
}

/** 解析 Nominatim GeoJSON 结果为统一的 MapSearchResult[]。 */
export function parseNominatimResults(json: any, fallbackName: string): MapSearchResult[] {
  const features = Array.isArray(json?.features) ? json.features : [];
  const results: MapSearchResult[] = [];
  features.forEach((feature: any, index: number) => {
    const properties = feature?.properties ?? {};
    const bbox = Array.isArray(feature?.bbox) && feature.bbox.length >= 4
      ? [Number(feature.bbox[0]), Number(feature.bbox[1]), Number(feature.bbox[2]), Number(feature.bbox[3])] as [number, number, number, number]
      : undefined;
    let center: MapLngLat | null = null;
    if (bbox) {
      center = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
    } else if (feature?.geometry?.type === "Point" && Array.isArray(feature.geometry.coordinates)) {
      center = [Number(feature.geometry.coordinates[0]), Number(feature.geometry.coordinates[1])];
    }
    if (!center || !Number.isFinite(center[0]) || !Number.isFinite(center[1])) return;
    results.push({
      id: String(feature?.id ?? properties.place_id ?? index),
      placeName: String(properties.display_name ?? properties.name ?? fallbackName),
      center,
      bbox,
      properties,
      geometry: feature.geometry,
    });
  });
  return results;
}