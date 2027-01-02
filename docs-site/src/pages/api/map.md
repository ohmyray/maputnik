---
title: "@maputnik/map"
description: "MapService 配置、生命周期、相机/控件、查询/投影、事件、OpenLayersBackend 与预览样式函数。"
---

# @maputnik/map

`@maputnik/map` 提供 Cordis 地图服务 `MapService`（`ctx.map`）、OpenLayers 后端 `OpenLayersBackend`、预览/检查器样式构建函数、运行时目录监听插件 `layerWatcherPlugin` 与 `ZoomControl`。

```ts
import {
  MapService,
  OpenLayersBackend,
  ZoomControl,
  layerWatcherPlugin,
  buildPreviewStyle,
  buildInspectStyle,
  featureColor,
  groupInspectFeatures,
  normalizeInspectLayerId,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  PREVIEW_BACKGROUND_LAYER_ID,
  INSPECT_BACKGROUND_LAYER_ID,
  INSPECT_HIGHLIGHT_SUFFIX,
  MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR,
  engineFromStyle,
  rendererFromStyle,
  mapboxTokenFromStyle,
  parseNominatimResults,
  loadMapboxGlScript,
  loadMapboxGl113FromScript,
  DEFAULT_MAPBOXGL_113_SCRIPT_URL,
  DEFAULT_MAPBOXGL_113_CSS_URL,
  DEFAULT_MAPBOXGL_113_WEBGL2_SCRIPT_URL,
  DEFAULT_MAPBOXGL_113_WEBGL2_CSS_URL,
} from "@maputnik/map";
```

导入后 Cordis `Context` 与 `Events` 获得 `map: MapService` 及 `map/*` 事件类型。

## MapService（`ctx.map`）

### 配置

```ts
export interface MapServiceConfig {
  createMap?: MapFactory;
  loadMapboxGl?: MapboxGlLoader;
  mapboxGlEngines?: Record<string, MapboxGlScriptEngineOptions>;
  rendererVersion?: string;
  createOpenLayersBackend?: (callbacks: OpenLayersCallbacks) => OpenLayersBackendLike;
  mapOptions?: Partial<MapOptions>;
  mapboxMapOptions?: Partial<MapboxMapOptions>;
  controlLocale?: () => Record<string, string>;
  mapboxAccessToken?: string;
  previewBackgroundColor?: string;
  center?: MapLngLat;
  zoom?: number;
  queryHoverFeatures?: boolean;
  mode?: MapMode;
  debugOptions?: MapDebugOptions;
  searchProvider?: MapSearchProvider;
  sourceAnalysisThrottleMs?: number;
}

export interface MapboxGlScriptEngineOptions {
  scriptUrl?: string;
  cssUrl?: string;
  loader?: MapboxGlLoader;
  mapOptions?: Record<string, unknown>;
}
```

应用装配示例：

```ts
ctx.plugin(MapService, {
  mapboxAccessToken: import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || undefined,
  rendererVersion: import.meta.env.VITE_RENDERER_VERSION || undefined,
  mapboxGlEngines: {
    "mapboxgl-1.13": {
      scriptUrl: import.meta.env.VITE_MAPBOXGL_113_URL || undefined,
      cssUrl: DEFAULT_MAPBOXGL_113_CSS_URL,
    },
    "mapboxgl-1.13-webgl2": {
      scriptUrl: import.meta.env.VITE_MAPBOXGL_113_WEBGL2_URL || undefined,
      cssUrl: DEFAULT_MAPBOXGL_113_WEBGL2_CSS_URL,
    },
  },
});
```

`controlLocale` 在每次挂载地图时求值：MapLibre 合并进 `locale` 选项、Mapbox v3 / 1.13 合并进 `mapOptions.locale`、OpenLayers 传给后端用于默认控件与 `.maputnik-ol-zoom` / `.maputnik-ol-debug` 浮层；显式 `mapOptions.locale` / `mapboxMapOptions.locale` 中的同名键优先。Mapbox GL JS 1.13 画布硬编码的 `aria-label="Map"` 会按 `Map.Title` 自动改写为本地化标题。

### 只读 getter

| getter | 类型 | 说明 |
| --- | --- | --- |
| `attached` | `boolean` | 是否已挂载 |
| `renderer` | `MapRendererFamily \| undefined` | 当前渲染器家族 |
| `engine` | `MapEngineOption \| undefined` | 当前引擎选项 |
| `ready` | `boolean` | load 是否完成 |
| `zoom` / `bearing` / `pitch` | `number` | 视图参数 |
| `center` | `MapLngLat` | 视图中心 |
| `bounds` | `MapBounds \| null` | 视口范围 |
| `error` | `string` | 最近一次错误 |
| `mapMode` | `MapMode` | `map` / `inspect` |
| `inspectModeEnabled` | `boolean` | 检查器模式是否启用 |
| `debug` | `MapDebugOptions` | 当前调试选项 |

### 生命周期与样式

```ts
attach(container: HTMLElement): Promise<void>;
detach(): void;

getViewState(): MapViewState;
getSourceAnalysis(): MapSourceAnalysis;
getPreviewStyle(style?: StyleSpecificationWithId): StyleSpecificationWithId;
getActiveStyle(style?: StyleSpecificationWithId): StyleSpecificationWithId;
refreshStyle(): void;
```

- `attach` 按当前样式引擎惰性创建并挂载后端；同一容器且引擎不变时幂等；切换容器或引擎会先卸载旧后端；创建期间 `detach` 会销毁迟到实例。
- `getPreviewStyle` 基于当前 `ctx.style`（优先 `dirtyStyle`，否则 `style`，都没有时为空样式）经 `buildPreviewStyle` 补齐空图层背景层；`getActiveStyle` 在普通模式返回预览样式，检查器模式改用 `buildInspectStyle` 并高亮当前选中图层。两者都会先对样式副本执行 `replaceAccessTokens(style, { allowFallback: true })`（MapTiler / Thunderforest / LocationIQ 替换 `{key}`，Stadia 追加或更新 `api_key` 查询参数，与 React 版传给地图的样式一致），且都不修改原始样式或 `ctx.style`。
- `refreshStyle` 手动重新应用当前样式；源定义变化时先清空运行时源目录探测结果，并处理缺少 Mapbox 令牌后补齐令牌的重新挂载。
- 交给 MapLibre / Mapbox / OpenLayers 前，`MapService` 会把与 `Object.prototype` 同名的 source ID / layer ID（如 `__proto__`、`constructor`、`toString`）重映射为安全预览别名；只要存在被重映射的 source ID，就重建图层并同步改写每层 `source` 引用（即使所有图层 ID 都安全）。`getPreviewStyle` / `getActiveStyle` 本身仍返回原始 ID；OpenLayers 在 `attach()` 与 `refreshStyle()` 前执行同一重映射。查询入参 `layers` 与 `sourceId` 会自动转换为预览别名，`MapFeatureInfo`、`map/click` / `map/hover` / `map/contextmenu` 载荷、`map/vectorlayers` / `getSourceAnalysis()` 及检查器高亮图层还原为原始 ID；保存与导出不出现预览别名。OpenLayers 与 Mapbox 1.13 / 1.13-webgl2 的原生依赖不支持与 `Object.prototype` 同名的矢量 `source-layer`（MapLibre 与 Mapbox v3 支持）。

### 模式、调试与错误

```ts
setInspectMode(enabled: boolean): this;
toggleInspectMode(): this;
setDebugOptions(options: Partial<MapDebugOptions>): this;
clearError(): void;
```

- 键盘交互：`OpenLayersBackend` 在 attach 时记录并设置地图容器 `tabindex="0"`，绑定自定义 keydown（缩放、100px 平移、±15° 旋转），并以 `defaults({ keyboard: false })` 关闭 OpenLayers 默认键盘交互；detach 时移除监听并恢复原 `tabindex`。
- 检查器在 OpenLayers 下自动禁用并回到 `map` 模式。
- `setDebugOptions` 支持 `showTileBoundaries` / `showCollisionBoxes` / `showOverdrawInspector` / `maxZoom`（GL 后端）与 `debugToolbox`（OpenLayers）。

### 相机

以下方法均返回 `this`，未挂载时安全 no-op：

```ts
flyTo(options: FlyToOptions): this;
easeTo(options: EaseToOptions): this;
jumpTo(options: JumpToOptions): this;
fitBounds(bounds: LngLatBoundsLike, options?: FitBoundsOptions): this;
zoomIn(options?: AnimationOptions): this;
zoomOut(options?: AnimationOptions): this;
setZoom(zoom: number): this;
setCenter(center: LngLatLike): this;
setBearing(bearing: number): this;
setPitch(pitch: number): this;
resetNorth(options?: AnimationOptions): this;
stopAnimation(): this;
resize(): this;
```

OpenLayers 下 `setPitch` 为 no-op，`setBearing` 映射为视图旋转。

### 控件

```ts
addControl(control: IControl, position?: ControlPosition): this;
removeControl(control: IControl): this;
addZoomControl(position?: ControlPosition, label?: string): this;
removeZoomControl(): this;
addNavigationControl(position?: ControlPosition, options?: NavigationControlOptions, zoomLabel?: string): this;
removeNavigationControl(): this;
```

- 默认位置 `"top-right"`，缩放标签默认 `"Zoom:"`；`addNavigationControl` 的第三个参数 `zoomLabel` 会同时设置配套缩放文本控件的标签，并替换已有导航控件。
- `ZoomControl` 对中文全角冒号标签会去掉 flex 间距，中文显示为「缩放：13.00」；默认英文标签仍为 `Zoom: 13.00`。
- OpenLayers 下不挂载 MapLibre 式缩放/导航按钮，`addZoomControl` / `addNavigationControl` 只同步 `.maputnik-ol-zoom` 覆盖层的缩放标签；OpenLayers 自带的缩放、旋转与版权按钮通过 `controlLocale` 写入中文 `title`/`aria-label`。

### 搜索

```ts
search(query: string): Promise<MapSearchResult[]>;
flyToSearchResult(result: MapSearchResult, options?: { padding?: number; zoom?: number }): this;
```

默认通过 Nominatim 搜索；`search` 会裁剪查询、空查询返回 `[]`，provider 或请求/解析失败同样返回 `[]`。测试或应用可传入 `searchProvider: (query: string) => Promise<MapSearchResult[]>`。`flyToSearchResult` 在有 `bbox` 时按 `padding`（默认 40、`maxZoom: 14`）适配范围，否则飞往 `center` 并使用 `zoom`（默认 14）。`parseNominatimResults(json, fallbackName)` 可把原始 Nominatim GeoJSON 归一化为 `MapSearchResult[]`，缺少有效中心的要素会被跳过。

### 查询与投影

```ts
queryFeatures(
  geometryOrOptions?: MapQueryGeometry | Record<string, any>,
  options?: Record<string, any>
): MapFeatureInfo[];
querySourceFeatures(sourceId: string, options?: { sourceLayer?: string }): MapFeatureInfo[];
project(lngLat: LngLatLike): MapPoint | null;
unproject(point: MapQueryPoint): MapLngLat | null;
```

- `geometryOrOptions` 支持 `{ x, y }`、`[x, y]`（点）与 `[[x1, y1], [x2, y2]]`（矩形），或 `queryRenderedFeatures` 的查询参数对象（如 `{ layers, filter }`）。OpenLayers 后端只支持几何查询（点/矩形），传查询参数对象时返回 `[]`。
- 返回的 `MapFeatureInfo` 统一为 `{ id?, layerId, layerType?, source, sourceLayer?, properties, geometry }`，按渲染结果顺序（通常最上层在前）返回。
- 未挂载或查询失败返回 `[]` 或 `null`；`querySourceFeatures` 仅 GL 后端可用，OpenLayers 下返回 `[]`。传入原始 `layers` / `sourceId` 时会按当前预览映射转换为实际使用的 ID（OpenLayers 的几何查询 `layers` 过滤同样转换），返回结果中的 `layerId` 与 `source` 已在 MapLibre / Mapbox / OpenLayers 三条路径还原为原始 ID。

### MapService 事件载荷

```ts
ctx.on("map/click", (event) => {
  const top = event.features[0];
  if (top) ctx.style.selectLayerById(top.layerId);
});

ctx.on("map/vectorlayers", (analysis) => {
  console.log(analysis.sources, analysis.fields);
});
```

| 事件 | 载荷 |
| --- | --- |
| `map/ready` | `MapViewState` |
| `map/view` | `MapViewState` |
| `map/error` | `string` |
| `map/click` / `map/dblclick` / `map/contextmenu` | `MapFeatureEvent` |
| `map/hover` | `MapFeatureEvent \| null` |
| `map/mode` | `MapModeEvent` |
| `map/debug` | 无 |
| `map/vectorlayers` | `MapSourceAnalysis` |

## 导出的类型

| 类型 | 说明 |
| --- | --- |
| `MapLngLat` | `[lng, lat]` |
| `MapPoint` / `MapQueryPoint` / `MapQueryGeometry` | 屏幕坐标与查询几何 |
| `MapBounds` | `[[west, south], [east, north]]` |
| `MapViewState` | `{ ready, zoom, center, bearing, pitch, bounds, error }` |
| `MapFeatureInfo` | 归一化要素信息 |
| `MapFeatureEvent` | `{ lngLat, point, features }` |
| `MapMode` / `MapModeEvent` | `"map" \| "inspect"` 与 `{ mode, inspect }` |
| `MapDebugOptions` | 调试选项 |
| `MapSearchResult` | 地理编码结果 |
| `MapSourceAnalysis` | `{ sources, fields }` 运行时目录 |
| `MapServiceConfig` / `MapFactory` / `MapRenderer` / `MapboxGlLoader` / `MapboxGlRuntime` / `MapboxGlScriptEngineOptions` | 服务配置与注入点 |
| `GlMap` | `MaplibreMap \| MapboxMap`，MapLibre 与 Mapbox GL 的底层地图实例联合类型（测试 fake 与适配器复用） |
| `MapSearchProvider` | `(query: string) => Promise<MapSearchResult[]>`，自定义地理编码搜索（已从包入口导出） |
| `InspectFeatureGroup` | `{ sourceLayer, features: [{ feature, layerId, count }] }`，检查器要素分组结果 |
| `ZoomControlEngine` | `"maplibregl" \| "mapboxgl"` |
| `OpenLayersBackendLike` / `OpenLayersCallbacks` / `OpenLayersViewSnapshot` | OpenLayers 后端抽象 |

## 导出函数与模块

### 预览与检查器样式

```ts
buildPreviewStyle(
  style: StyleSpecificationWithId,
  backgroundColor?: string, // 默认 "#eef2f6"
): StyleSpecificationWithId;

buildInspectStyle(
  original: StyleSpecificationWithId | StyleSpecification,
  highlightedLayer?: LayerSpecification,
): StyleSpecificationWithId;

featureColor(id: string): string;
groupInspectFeatures(features: Array<Record<string, any>>): InspectFeatureGroup[];
normalizeInspectLayerId(layerId: string): string;
```

`buildPreviewStyle` 仅在 `layers` 为空时插入 `__preview-background` 背景层，并统一将预览 `version` 归一为 8、清理非数组或非有限数字的 `center`/`zoom`/`bearing`/`pitch` 相机字段；`buildInspectStyle` 过滤栅格源、按几何类型把可检查图层转换为 fill / line / circle 配色，并可追加选中图层的高亮副本（id 加 `__highlight` 后缀），同样输出 `version: 8`，纯函数且不修改入参。

常量：`DEFAULT_MAP_CENTER`（`[113.3, 23.127]`）、`DEFAULT_MAP_ZOOM`（`12`）、`PREVIEW_BACKGROUND_LAYER_ID`、`INSPECT_BACKGROUND_LAYER_ID`、`INSPECT_HIGHLIGHT_SUFFIX`。

### 引擎解析与加载器

```ts
engineFromStyle(style: StyleSpecificationWithId, fallbackVersion?: string): MapEngineOption;
rendererFromStyle(style: StyleSpecificationWithId): MapRendererFamily;
mapboxTokenFromStyle(style: StyleSpecificationWithId): string | undefined;

loadMapboxGlScript(url: string, engineId: string): Promise<MapboxGlRuntime>;
loadMapboxGl113FromScript(url: string, engineId: string): Promise<MapboxGlRuntime>; // 兼容别名
```

常量：

```ts
MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR = "MAPBOX_ACCESS_TOKEN_REQUIRED";
DEFAULT_MAPBOXGL_113_SCRIPT_URL;
DEFAULT_MAPBOXGL_113_CSS_URL;
DEFAULT_MAPBOXGL_113_WEBGL2_SCRIPT_URL;
DEFAULT_MAPBOXGL_113_WEBGL2_CSS_URL;
```

### 其他

```ts
parseNominatimResults(json: any, fallbackName: string): MapSearchResult[];
```

### 插件与控件

```ts
export const layerWatcherPlugin: Plugin.Object; // name: "maputnik-layer-watcher", inject: ["style", "map"]

export type ZoomControlEngine = "maplibregl" | "mapboxgl";
export class ZoomControl {
  constructor(label?: string /* 默认 "Zoom:" */, engine?: ZoomControlEngine /* 默认 "maplibregl" */);
}
export class OpenLayersBackend;
```

`layerWatcherPlugin` 监听 `map/vectorlayers`，调用 `ctx.style.setMapSourceCatalog(analysis)`，把运行时探测到的 vector layers / 字段合并进 `sourceCatalog`。`ZoomControl` 在 `onAdd` 时生成 `${engine}-ctrl-zoom` 容器（`data-wd-key` 分别为 `maplibre:ctrl-zoom` / `mapboxgl:ctrl-zoom`），监听地图 `render` 更新缩放读数，`onRemove` 时解绑事件并移除节点；`setLabel()` 会把中文全角冒号标签的容器 `gap` 置为 `0px` 以紧贴数值，切回英文标签时恢复样式表间距。

## 使用示例

```ts
// 点击地图要素选中对应图层
ctx.on("map/click", (event) => {
  const top = event.features[0];
  if (top) ctx.style.selectLayerById(top.layerId);
});

// 相机控制
ctx.map.flyTo({ center: [113.3, 23.127], zoom: 14 });

// 查询当前视口内的要素并投影
const features = ctx.map.queryFeatures({ x: 400, y: 300 });
const point = ctx.map.project([113.3, 23.127]);
```
