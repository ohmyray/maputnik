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
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  PREVIEW_BACKGROUND_LAYER_ID,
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
- `getActiveStyle` 在有校验错误时使用 `dirtyStyle`，空样式补背景层，检查器模式使用 `buildInspectStyle` 生成高亮样式；不修改原始样式。
- `refreshStyle` 手动重新应用当前样式，也用于从加载失败中恢复。

### 模式、调试与错误

```ts
setInspectMode(enabled: boolean): this;
toggleInspectMode(): this;
setDebugOptions(options: Partial<MapDebugOptions>): this;
clearError(): void;
```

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
addNavigationControl(position?: ControlPosition, options?: NavigationControlOptions): this;
removeNavigationControl(): this;
```

- 默认位置 `"top-right"`，缩放标签默认 `"Zoom:"`。
- OpenLayers 下添加/移除缩放与导航控件为安全 no-op（OL 自带默认控件）。

### 搜索

```ts
search(query: string): Promise<MapSearchResult[]>;
flyToSearchResult(result: MapSearchResult, options?: { padding?: number; zoom?: number }): this;
```

默认通过 Nominatim 搜索，`parseNominatimResults` 可把原始 Nominatim JSON 归一化为 `MapSearchResult[]`；测试或应用可传入 `searchProvider`。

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

- `geometryOrOptions` 支持 `{ x, y }`、`[x, y]`（点）与 `[[x1, y1], [x2, y2]]`（矩形），或带 `layers` / `filter` 的查询参数对象。
- 返回的 `MapFeatureInfo` 统一为 `{ id?, layerId, layerType?, source, sourceLayer?, properties, geometry }`，按最上层在前排序。
- 未挂载或查询失败返回 `[]` 或 `null`。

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
| `OpenLayersBackendLike` / `OpenLayersCallbacks` / `OpenLayersViewSnapshot` | OpenLayers 后端抽象 |

## 导出函数与模块

### 预览与检查器样式

```ts
buildPreviewStyle(style: StyleSpecificationWithId, backgroundColor?: string): StyleSpecificationWithId;
buildInspectStyle(...): StyleSpecificationWithId;
featureColor(...): string;
groupInspectFeatures(...): InspectFeatureGroup[];
normalizeInspectLayerId(layerId: string): string;
```

常量：`DEFAULT_MAP_CENTER`、`DEFAULT_MAP_ZOOM`、`PREVIEW_BACKGROUND_LAYER_ID`、`INSPECT_BACKGROUND_LAYER_ID`、`INSPECT_HIGHLIGHT_SUFFIX`。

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
parseNominatimResults(raw: unknown): MapSearchResult[];
```

### 插件与控件

```ts
export const layerWatcherPlugin: Plugin.Object; // inject: ["style", "map"]
export class ZoomControl; // 自定义缩放控件，engine 区分 maplibre / mapbox 键名
export class OpenLayersBackend;
export type ZoomControlEngine = "maplibre" | "mapboxgl" /* 以源码为准 */;
```

`layerWatcherPlugin` 监听 `map/vectorlayers`，调用 `ctx.style.setMapSourceCatalog(analysis)`，把运行时探测到的 vector layers / 字段合并进 `sourceCatalog`。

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
