---
title: "地图服务层设计"
description: "ctx.map 后端抽象、引擎切换、样式同步、运行时矢量图层探测、要素查询与检查器。"
---

# 地图服务层设计

`@maputnik/map` 把 MapLibre GL JS、Mapbox GL JS（v3 与本地 1.13 / WebGL2 fork）以及 OpenLayers 封装成统一的 Cordis 服务 `MapService`（`ctx.map`）。应用与插件只调用 `ctx.map`、监听 `map/*` 事件，不接触任何引擎实例。

## 后端抽象

`MapService` 不直接依赖具体引擎类型，而是维护统一的后端接口与回调：

```text
MapService
 ├─ MapLibre 后端（默认，maplibre-gl）
 ├─ Mapbox v3 后端（懒加载 mapbox-gl/esm）
 ├─ Mapbox 1.13 / 1.13-webgl2 后端（<script> 加载本地 UMD fork）
 └─ OpenLayers 后端（OpenLayersBackend，ol-mapbox-style）
```

- 测试或定制场景可通过 `MapServiceConfig.createMap`、`loadMapboxGl`、`createOpenLayersBackend` 注入替身后端。
- `MapService` 的对外状态（`renderer`、`engine`、`viewState`、错误、调试选项、模式、要素事件）对四个后端保持一致。

## 配置项

```ts
export interface MapServiceConfig {
  createMap?: MapFactory;                        // 注入 MapLibre 工厂
  loadMapboxGl?: MapboxGlLoader;                 // 注入 Mapbox v3 加载器
  mapboxGlEngines?: Record<string, MapboxGlScriptEngineOptions>;
  rendererVersion?: string;                      // Mapbox 默认引擎版本回退
  createOpenLayersBackend?: (callbacks: OpenLayersCallbacks) => OpenLayersBackendLike;
  mapOptions?: Partial<MapOptions>;              // MapLibre 初始化选项覆盖
  mapboxMapOptions?: Partial<MapboxMapOptions>;  // Mapbox 初始化选项覆盖
  controlLocale?: () => Record<string, string>;  // 地图控件/覆盖层本地化文案工厂
  mapboxAccessToken?: string;                    // Mapbox v3 令牌回退
  previewBackgroundColor?: string;               // 空样式背景层颜色
  center?: MapLngLat;                            // 样式未定义 center 时的默认值
  zoom?: number;                                 // 样式未定义 zoom 时的默认值
  queryHoverFeatures?: boolean;                  // 是否派发 map/hover（默认 true）
  mode?: MapMode;                                // map | inspect
  debugOptions?: MapDebugOptions;                // 初始调试选项
  searchProvider?: MapSearchProvider;            // 自定义地理编码搜索
  sourceAnalysisThrottleMs?: number;             // 运行时目录探测节流，默认 5000ms
}
```

`MapboxGlScriptEngineOptions` 按引擎 id 配置：

```ts
interface MapboxGlScriptEngineOptions {
  scriptUrl?: string;
  cssUrl?: string;
  loader?: MapboxGlLoader;
  mapOptions?: Record<string, unknown>;
}
```

## 状态 getter 与视图快照

| 成员 | 说明 |
| --- | --- |
| `attached` | 是否已挂载到容器 |
| `renderer` | 当前渲染器家族：`mlgljs` / `mapboxgl` / `ol` |
| `engine` | 当前挂载的 `MapEngineOption`（含 id、版本、运行时版本、是否需要令牌） |
| `ready` | 地图是否 load 完成 |
| `zoom` / `center` / `bearing` / `pitch` | 当前视图参数 |
| `bounds` | 当前视口范围 `MapBounds \| null` |
| `error` | 最近一次地图错误信息 |
| `mapMode` | `map` 或 `inspect` |
| `inspectModeEnabled` | 检查器模式是否启用 |
| `debug` | 当前调试选项 |

`getViewState()` 返回统一的 `MapViewState`：

```ts
{
  ready, zoom, center, bearing, pitch, bounds, error
}
```

## 生命周期

```ts
async attach(container: HTMLElement): Promise<void>
detach(): void
```

### attach

1. 解析当前样式的 `renderer` 与 `engine`（来自 `style` metadata，并参考 `rendererVersion` 回退）。
2. 若同一容器且引擎未变，`attach` 幂等返回。
3. 若更换容器或引擎，先卸载旧后端（移除事件、控件、引擎专属 `<link>` 等）。
4. 按后端类型创建地图：
   - MapLibre：默认 `new maplibre.Map(...)`，默认 `hash: true`、`localIdeographFontFamily: false`，`transformRequest` 补全站内相对路径；
   - Mapbox v3：懒加载模块并校验访问令牌；
   - Mapbox 1.13 / webgl2：通过 `<script>` 串行加载目标引擎脚本并快照独立运行时，挂载对应 CSS；
   - OpenLayers：实例化 `OpenLayersBackend`。
5. 注册事件监听（`load`、`move`、`error`、点击/双击/右键/悬停、`data` 等），同步当前样式到地图。
6. 派发 `map/ready`（load 后）与 `map/view`。
7. 创建期间调用 `detach()` 会销毁迟到的实例，避免悬空地图。

### detach

- 释放地图实例与所有事件监听、移除自定义控件与引擎专属样式表；
- 重置 `ready`、`bounds`、`error`；
- 清空运行时源目录并派发空的 `map/vectorlayers`，让 `layerWatcherPlugin` 从 `sourceCatalog` 中移除运行时探测字段。

## 样式同步

`MapService` 在构造函数中订阅 `style/changed`，样式的任何提交都会调用 `refreshStyle()` 把 `getActiveStyle()` 应用到当前后端：

| 方法 | 说明 |
| --- | --- |
| `getPreviewStyle(style?)` | 返回用于预览的样式：解析 metadata 访问令牌（含 Stadia `api_key`）、合并样式与背景层、不修改原始样式，保持用户原始 source / layer ID |
| `getActiveStyle(style?)` | 根据当前模式返回最终应用样式：解析 metadata 访问令牌；有校验错误时使用 `dirtyStyle`；空图层时补 `__preview-background` 背景层；检查器模式使用 `buildInspectStyle` 高亮样式；保持用户原始 source / layer ID（实际交给地图引擎前才重映射不安全 ID） |
| `refreshStyle()` | 手动重新应用当前样式（例如引擎加载失败修复后恢复挂载） |

引擎差异：

- MapLibre：直接 `setStyle`。style-spec 的 `isObjectLiteral()` 在根级 `state` 或 `font-faces` 映射自身拥有 `constructor` 键时会误判为非普通对象，导致 MapLibre 内部 `validateStyle` 拒绝加载；`MapService` 对这类样式在 `attach`（`validateStyle: false`）和 `refreshStyle`（`setStyle(..., { validate: false })`）时跳过引擎重复校验（编辑器侧的 `core.validateStyle` 已规避同一误判），不含该键的普通样式继续保留引擎校验，显式配置 `mapOptions.validateStyle: false` 时始终跳过。
- 预览 ID 重映射（MapLibre / Mapbox / OpenLayers）：引擎内部以普通对象保存 source 与 layer，`__proto__`、`constructor`、`toString` 等与 `Object.prototype` 同名的 ID 会命中原型属性并导致加载或渲染异常。`remapPreviewStyleIds()` 只对这类 source ID / layer ID 生成确定性的安全别名（`__maputnik_source_*` / `__maputnik_layer_*`，与原 ID 冲突时追加序号）；只要存在任何 source ID 被重映射，就重建图层数组并同步改写每层 `source` 引用（即使所有图层 ID 都安全），随后再执行 PMTiles 改写或 Mapbox 投影适配。`previewIdMap` 记录双向映射：MapLibre / Mapbox 分支用于 `queryFeatures({ layers })` / 几何查询选项与 `querySourceFeatures(sourceId)` 的入参转换、`toFeatureInfo()` 结果（含检查器 `__highlight` 图层）与 `map/click` / `map/hover` / 右键载荷还原、运行时目录探测（`tileManagers` / `sourceCaches` / `getStyle()` 与 ctx 回退路径）还原为原始 source ID；OpenLayers 分支在 `attach()` 与 `refreshStyle()` 前执行同一重映射，并把 `queryFeatures({ layers })`、弹窗/点击/悬停/右键载荷的 `layerId` 与 `source` 还原为原始 ID。公开 `getPreviewStyle` / `getActiveStyle`、`ctx.style`、持久化与导出始终保留原始 ID，不含原型同名 ID 的普通样式原样复用。
- 引擎限制（原型同名矢量 `source-layer`）：`ol-mapbox-style@13` 与 Mapbox GL JS 1.13 / 1.13-webgl2 fork 在内部用普通对象按矢量 `source-layer` 名索引图层，若瓦片层名本身是 `constructor` / `__proto__` / `toString` 等 `Object.prototype` 同名键，会在运行时抛 `push is not a function`（OpenLayers 显示 `a.push is not a function`，Mapbox 1.13 触发未捕获的 `x.push is not a function`）。`source-layer` 必须与真实矢量瓦片中的层名一致，不能安全改名，因此这是上述两个后端的依赖限制；MapLibre 与 Mapbox GL JS v3 支持这类 `source-layer`，编辑器始终保留原始 `source-layer` 值。
- Mapbox v3：应用前把 style-spec 的 `projection.type` 转成 `projection.name`（不支持的类型省略），不改原始样式。
- Mapbox 1.13 / 1.13-webgl2：加载样式前省略根级 `projection`。
- OpenLayers：交给 `ol-mapbox-style` 的 `apply` 重建图层前先执行与 GL 相同的预览 ID 重映射（`attach()` 与 `refreshStyle()` 都使用映射后的样式副本），查询入参与点击/悬停/右键要素载荷还原原始 ID；按 200ms 节流并串行执行，避免竞态；应用异常进入统一错误通道。

## 引擎与渲染器切换

`engineFromStyle(style, fallbackVersion?)` 与 `rendererFromStyle(style)` 读取样式 metadata：

- `maputnik:renderer` 支持 `mlgljs`、`mapboxgl`、`ol`，以及内联 `mapboxgl@1.13` / `mapboxgl-1.13-webgl2` 等写法。
- 版本优先级：内联后缀 > `maputnik:renderer_version` > 配置 `rendererVersion` > 默认版本。
- 归一化规则见 [渲染器与引擎版本](/usage/engines/)。

当 `style/changed` 检测到引擎变化时，`MapService` 自动卸载旧后端并在同一容器重新挂载新引擎；`renderer` / `engine` getter 同步更新。Mapbox 令牌缺失、脚本加载失败等错误会保留目标引擎状态，待条件满足后重新挂载即可恢复。

## 相机、控件与搜索

### 相机命令

以下方法统一返回 `this`，未挂载时安全 no-op（或按实现返回当前值）：

```ts
flyTo(options)
easeTo(options)
jumpTo(options)
fitBounds(bounds, options?)
zoomIn(options?)
zoomOut(options?)
setZoom(zoom)
setCenter(center)
setBearing(bearing)
setPitch(pitch)
resetNorth(options?)
stopAnimation()
resize()
```

OpenLayers 后端中 `setPitch` 为 no-op，其余命令映射到 OL 视图；`ZoomControl` 浮层保持与 React 版一致的 `.maputnik-ol-zoom` 文本。

### 控件

```ts
addControl(control, position?): this
removeControl(control): this
addZoomControl(position = "top-right", label = "Zoom:"): this
removeZoomControl(): this
addNavigationControl(position = "top-right", options?, zoomLabel = "Zoom:"): this
removeNavigationControl(): this
```

- MapLibre / Mapbox 下内置 `ZoomControl`，分别带 `maplibre:ctrl-zoom` / `mapboxgl:ctrl-zoom` 键名，实时显示 `Zoom: xx.xx`（中文为「缩放：xx.xx」）。
- `controlLocale` 会合并进 MapLibre / Mapbox 的 `locale`，并驱动 OpenLayers 默认控件的 `title`/`aria-label`、`.maputnik-ol-zoom` 与 `.maputnik-ol-debug` 标签；显式 `mapOptions.locale` / `mapboxMapOptions.locale` 优先。Mapbox GL JS 1.13 画布硬编码的 `aria-label="Map"` 会按 `Map.Title` 改写。
- OpenLayers 下 `addZoomControl` / `addNavigationControl` 不挂载额外按钮，只同步 `.maputnik-ol-zoom` 覆盖层的缩放标签；缩放、旋转、版权按钮由 OpenLayers 默认控件提供并完成本地化。

### 搜索

```ts
async search(query: string): Promise<MapSearchResult[]>
flyToSearchResult(result: MapSearchResult, options?: { padding?: number; zoom?: number }): this
```

默认使用 Nominatim 搜索（`parseNominatimResults(json, fallbackName)` 归一化结果，跳过无有效中心的要素），可通过 `searchProvider` 替换；空查询、非 2xx 响应或请求异常都会吞掉错误并返回空数组 `[]`，不会进入地图错误通道。有 `bbox` 时 `flyToSearchResult` 适配范围（默认 `padding: 40`、`maxZoom: 14`），否则按 `zoom`（默认 14）飞往中心点。

## 要素查询、投影与事件

### 查询与投影

```ts
queryFeatures(geometryOrOptions?, options?): MapFeatureInfo[]
querySourceFeatures(sourceId: string, options?: { sourceLayer?: string }): MapFeatureInfo[]
project(lngLat: LngLatLike): MapPoint | null
unproject(point: MapQueryPoint): MapLngLat | null
```

- `queryFeatures` 支持 `{ x, y }`、`[x, y]`、矩形 `[[x1, y1], [x2, y2]]` 或带 `layers` / `filter` 的查询选项，返回归一化的要素数组（最上层在前）：`{ id, layerId, source, sourceLayer, properties, geometry }`。
- `querySourceFeatures` 查询某个 source 已加载的源要素。
- 未挂载或查询失败时返回 `[]` / `null`，不抛出异常。

### 地图事件

| 事件 | 载荷 | 说明 |
| --- | --- | --- |
| `map/ready` | `MapViewState` | 地图 load 完成 |
| `map/view` | `MapViewState` | 视图、ready 或 error 状态变化 |
| `map/error` | `string` | 地图或样式应用出错；Mapbox 令牌问题归一化为 `MAPBOX_ACCESS_TOKEN_REQUIRED` |
| `map/click` | `MapFeatureEvent` | 点击，包含 `lngLat`、`point`、`features` |
| `map/dblclick` | `MapFeatureEvent` | 双击 |
| `map/contextmenu` | `MapFeatureEvent` | 右键 |
| `map/hover` | `MapFeatureEvent \| null` | 鼠标移动要素拾取；移出画布为 `null`（可用 `queryHoverFeatures: false` 关闭） |
| `map/mode` | `MapModeEvent` | 地图模式切换（map / inspect） |
| `map/debug` | 无 | 调试选项或最大缩放变化 |
| `map/vectorlayers` | `MapSourceAnalysis` | 运行时探测到的 vector layers / 字段更新 |

`MapFeatureEvent` 与 `MapFeatureInfo` 类型定义在 `packages/map/src/types.ts`，包含经纬度、屏幕点坐标与归一化要素列表。

## 检查器与高亮

- `setInspectMode(enabled)` / `toggleInspectMode()` 切换检查器；`inspectModeEnabled` 与 `mapMode` getter 同步更新。
- 检查器模式使用 `buildInspectStyle` 生成高亮样式：通过 `groupInspectFeatures`、`normalizeInspectLayerId`、`featureColor` 等函数为不同图层/要素生成可区分的颜色，并插入高亮层与背景层（`INSPECT_BACKGROUND_LAYER_ID`、`INSPECT_HIGHLIGHT_SUFFIX`）。
- 键盘交互：`openlayers-keyboard.ts` 统一处理 `+`/`=`/`-`/`_`/小键盘加减（Shift 为双步长）、方向键 100px 屏幕像素平移与 `Shift+左右` 旋转 ±15°，统一取消动画后 300ms 缓动；`OpenLayersBackend` attach 时给地图容器设置 `tabindex="0"` 并监听 keydown（忽略输入控件/按钮/链接/contenteditable），同时以 `defaults({ keyboard: false })` 关闭 OpenLayers 默认键盘交互避免重复处理，detach 时移除监听并恢复原 `tabindex`。
- OpenLayers 下检查器被禁用，界面回到普通视图。

## 运行时矢量图层探测

对应 React 版的 `LayerWatcher`，但由 `MapService` 在服务层完成，不依赖 Vue 组件：

1. GL 后端监听地图 `data` 事件（`dataType === "source"` 且带 `tile`）。
2. 从 MapLibre `style.tileManagers` 或 Mapbox `style.sourceCaches` 的 `_source.vectorLayerIds` 读取各 source 的 vector layers。
3. 按 `sourceAnalysisThrottleMs`（默认 5000ms，`0` 关闭节流）节流调用 `querySourceFeatures(sourceId, { sourceLayer })` 汇总属性字段名。
4. 分析结果变化时派发 `map/vectorlayers`，`getSourceAnalysis()` 返回当前 `{ sources, fields }` 快照。
5. 源定义变化或 `detach` 时清空分析结果并派发空目录。

`layerWatcherPlugin`（`@maputnik/map` 导出）监听 `map/vectorlayers`，通过 `ctx.style.setMapSourceCatalog()` 写入 `sourceCatalog`，与 TileJSON 抓取结果取并集，用于补全 `source-layer` 下拉与过滤器属性候选。

## 调试与错误处理

- `setDebugOptions(options)` 支持 `showTileBoundaries`、`showCollisionBoxes`、`showOverdrawInspector`、`maxZoom`（GL 后端）与 `debugToolbox`（OpenLayers）；变更派发 `map/debug`。
- 所有地图错误进入 `error` 与 `map/error` / `map/view`；`clearError()` 清空最近错误并派发 `map/view`。
- 地图未挂载时所有相机/控件/查询方法安全返回，便于组件在挂载前调用。

## 测试注入点

`@maputnik/map` 的测试（7 个文件、83 个用例）验证了：attach/detach 幂等与竞态、预览样式与 `dirtyStyle` 同步（含 `state`/`font-faces` 自有 `constructor` 键时跳过 MapLibre 内部校验、普通样式恢复校验；MapLibre / OpenLayers 预览原型同名 source / layer ID 重映射且不修改原始样式，仅 source ID 不安全时仍重写 `layer.source`，查询/运行时目录/检查器高亮还原原始 ID）、metadata 访问令牌解析（Stadia `api_key`、MapTiler `{key}`、更新令牌刷新、不污染原样式）、错误通道、相机/控件、点击/悬停事件、查询/投影、运行时矢量图层探测与清理、检查器/调试/搜索、Mapbox 令牌与 v3/1.13/1.13-webgl2 切换、PMTiles 在四个引擎上的行为、OpenLayers 分支与渲染器互切、OpenLayers 自定义键盘导航（缩放步长、100px 屏幕像素平移映射、±15° 旋转与修饰键过滤、未就绪安全返回）。新增后端或引擎版本时应同步补齐这些测试与 [编辑器引擎回归](/maintenance/testing/)。
