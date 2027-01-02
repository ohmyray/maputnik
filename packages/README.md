# Maputnik Vue + Cordis Workspace

本目录是 Maputnik 的 **Vue 3 重写版本**（实验性），以 npm workspaces 组织，目标是把原 React 编辑器中的业务逻辑、Cordis 服务与视图组件彻底拆分，并把面板、编辑器扩展分组、表达式预设做成可插拔的 Cordis 插件。

```
packages/
├── core/      @maputnik/core     纯逻辑层（零框架依赖：无 Vue / React / Cordis）
├── cordis/    @maputnik/cordis   Cordis 服务层（ctx.style / ctx.spec / sourceCatalogPlugin）
├── map/       @maputnik/map      Cordis 地图服务层（ctx.map：封装 MapLibre / Mapbox GL / OpenLayers 与地图交互）
└── vue-ui/    @maputnik/vue-ui   Vue 3 组件层（SFC + 组合式桥接 + ctx.ui 扩展点 + 面板插件）
apps/
└── vue/       @maputnik/vue-app  可运行的编辑器应用（装配 Cordis、工具栏、演示样式、地图预览面板）
```

依赖方向严格单向：`apps/vue → vue-ui → cordis → core`，`apps/vue → map → cordis → core`。`core` 不知道 Vue/Cordis 的存在，`vue-ui` 与 `cordis` 不知道地图引擎的存在；只有 `map` 包接触 MapLibre GL / Mapbox GL JS / OpenLayers 实例，并统一通过 `ctx.map`（MapService）向应用与插件暴露地图能力。

## 分层职责

| 层 | 包 | 负责 | 不负责 |
| --- | --- | --- | --- |
| 逻辑层 | `@maputnik/core` | 样式规范查询、图层增删改/移动/复制、过滤器构建与迁移、属性形态判断与函数转换（字面量 ⇄ zoom 函数 ⇄ 数据函数 ⇄ 表达式）、样式校验与错误映射、表达式 lint、撤销历史、vector source 目录抓取、localStorage 存储 | 状态订阅、事件派发、任何 UI |
| 服务层 | `@maputnik/cordis` | 用 Cordis `Service` 持有可变状态：`ctx.style`（StyleService）、`ctx.spec`（SpecService）；统一入口 `updateStyle` / `applyStyle` 串联「校验 → dirtyStyle → 历史 → 持久化 → 事件」；`sourceCatalogPlugin` 监听 `style/changed` 抓取矢量源 `vector_layers` | DOM、Vue 组件 |
| 地图服务层 | `@maputnik/map` | Cordis `MapService`（`ctx.map`）：MapLibre / Mapbox GL / OpenLayers 三渲染后端生命周期 `attach` / `detach`、`style/changed` 自动同步预览样式（dirtyStyle / 空图层补背景）、按 `metadata["maputnik:renderer"]` 切换渲染器、Mapbox 访问令牌解析与缺失降级、视图状态快照与 `map/*` 交互事件、相机与控件命令、要素查询与投影、检查器与调试选项 | Vue 组件、样式编辑业务（全部调用 core / cordis） |
| 视图层 | `@maputnik/vue-ui` | Vue 3 SFC（表达式编辑器、属性分组、zoom/数据函数面板、过滤器编辑器、图层列表/编辑器）、`useStyleState` / `useSpecState` 把 Cordis 事件桥接为 Vue 响应式、`ctx.ui`（UiService）扩展点注册表、面板注册插件 | 具体业务变换（全部调用 `core`） |
| 应用层 | `@maputnik/vue-app` | 装配 Cordis 服务与插件（Style / Spec / Map / Ui）、可拖拽三栏布局外壳、响应式工具栏（品牌/版本、`nav:*` 入口、溢出菜单、撤销/重做、导入导出/示例样式）、底部消息面板、地图预览面板（只使用 `ctx.map` 与 `useMapState`）、表达式预设示例插件 | 可复用的组件逻辑 |

## @maputnik/core

从 React 版抽出的纯函数 / 类，主要模块：

- `spec.ts`：`styleSpec`（style-spec `latest.json`）、`getFieldSpec`、`getGroupName`、`getPropertyValue`、`getLayoutGroupsForType`、`getLayerEditorGroups`、`getLayerTypes`、`getFilterOperators`、`updateRootSpec`
- `layer.ts`：`changeType`、`changeProperty`、`moveLayer`、`removeLayer`、`duplicateLayer`（唯一 `-copy`/`-copy-N` ID）、`toggleLayerVisibility`、`renameLayer`、`createLayer`、`nextLayerId`、`getSourcesForLayerType`（`NON_SOURCE_LAYERS` 不包含需要 vector `source-layer` 的 `heatmap`）；对缺失/非字符串 `id`、`null` 与原始值图层条目做安全跳过与兼容，畸形/缺失 id 的复制图层使用 `new-layer` 前缀
- `field-function.ts`：`getDataType`、`getFieldFunctionType`、`getDataFunctionTypes`、`getZoomFunctionTypes`、`makeZoomFunction`、`makeDataFunction`、`makeExpression`、`makeElevationFunction`、`undoExpression`、`deleteExpression`、`canUndoExpression`、`addStop` / `deleteStop` / `setZoomStop` / `setDataStop` / `changeDataFunctionType` / `changeDataProperty` / `changeFunctionBase`
- `filter.ts`：`combiningFilter`、`checkIfSimpleFilter`、`hasNestedCombiningFilter`、`migrateFilter`、`setFilterPart`、`deleteFilterItem`、`addFilterItem`、`buildSingleFilter`
- `validate.ts`：`validateStyle`（对根级 `state` / `font-faces` 自有 `constructor` 键做校验视图规避与错误路径还原）、`mapValidationErrors`（将 `paint`/`layout` 字段的 `stops[0][0]`、`[3][1]` 等嵌套路径与 `filter[n][...]` 归一到字段 key，并把剩余子路径保留在消息前缀；同时映射 `layers[i]: ...` 根级错误：缺少必填 `id` / `type`（或 `ref`） / `source` 指向对应字段 key，其余图层级根错误归到 key `""` 以定位与切换图层）、`buildDirtyStyle`（剔除非法属性并剔除结构性无效图层——非对象、缺少 id、缺少 type/ref、非法 type；第二十八轮补充畸形 `sources` 根字段/条目容错：根 `sources` 无效时预览副本回退 `{}`，按最长 source key 匹配剔除无效 source（支持 id 含点号），并过滤引用无效 source、非对象、缺少字符串 type/source 的图层，产出可交给地图预览的 dirtyStyle；第二十九轮识别根级 `layers` 校验错误（`layers: ...` / `missing required property "layers"`）后将预览副本 `layers` 回退为空数组并保留 `sources`；第三十轮将缺失/非法根 `version` 的预览副本统一归一为 8，并剔除校验失败的根级字段（`center`/`zoom`/`bearing`/`pitch`/`name`/`glyphs`/`sprite`/`state`/`font-faces` 等）与根级子对象（`light`/`terrain`/`sky`/`transition`/`projection`，含 style-spec 省略容器前缀的 `position`/`source`/`exaggeration`/`sky-color`/`horizon-color`/`duration`/`delay` 路径），保留合法图层、数据源与未出错子对象）、`collectLayerErrors`（同字段多条错误按换行合并去重）
- `expression-lint.ts`：`lintByType`、`lintExpression`、`lintLayer`、`lintStyle`、`getDiagnosticsFromExpressionErrors`、`formatJsonForEditor`
- `urlopen.ts`：`getStyleUrlFromAddressbarAndRemoveItIfNeeded`、`loadStyleUrl`、`UrlErrorType`、`validateUrl`（与 React `libs/urlopen.ts` 对齐）
- `diff.ts`：基于 style-spec `diff` 的 `undoMessages` / `redoMessages`（撤销/重做提示信息）
- `style.ts` / `revisions.ts` / `sources.ts` / `store.ts` / `helpers.ts` / `tokens.ts`（含 `isPlainObject` 通用纯对象守卫、`stringHash` / `hashStyle`、PMTiles 源目录抓取；`applyFetchAccessTokens` 仅对纯对象 sources 注入令牌并保留畸形根字段/条目，`replaceAccessTokens` / `stripAccessTokens` / `fetchSourceCatalog` / `sourceEditorMode` / 源增删改对畸形 `sources` / `glyphs` / `metadata` 安全跳过或原样保留，新增 source 可在 `sources: null`/数组时重建合法对象；`ensureStyleValidity` 在 `derefLayers` 遇到畸形图层抛错时保留原 `layers` 数组，不因结构异常整份回退演示样式；第二十九轮保留根级非数组 `layers` 原始值并新增 `getStyleLayers` 安全读取，`LocalStorageStyleStore.getStoredStyle` 保留畸形根 `layers` 并让主入口区分空白样式（`layers: []`）与无数据/损坏（空白样式刷新后不再回退演示样式）；第三十轮 `getStoredStyle` 放宽为保留根 `version` 缺失/`null`/字符串/非 8 数字/对象的样式（同时仍拒绝 `{}`/无关键字段对象/数组/原始值），让刷新后显示中文校验错误而非回退演示样式；`formatLayerId` 对未知/缺失/空字符串 id 返回安全占位）

## @maputnik/cordis

### `ctx.style` — StyleService

持有 `style`、`dirtyStyle`、`errors`、`selectedLayerIndex`、`selectionRevision`、`RevisionStore`、`vectorLayers`。配置：`{ initialStyle?, store? }`。第二十九轮 `layers` getter 通过 `getStyleLayers` 对畸形根 `layers` 返回空数组，所有图层命令与 `selectLayerById`（跳过无效条目）安全运行；`addLayer` 在根 `layers` 畸形时重建合法数组，`undo` 回到畸形根时仍可安全读取；第三十轮保留非法根 `version` 与畸形根字段原值，同时由 `dirtyStyle` 提供 `version: 8` 且清理无效根字段/子对象的可渲染预览副本。

- 读取：`layers`、`selectedLayer`、`selectionRevision`（显式 `selectLayer` 切换选中图层的次数，用于让编辑器重置本地折叠状态）、`canUndo` / `canRedo`、`sourceCatalog`（第二十八轮对畸形 `sources` 根字段/条目安全跳过，不抛错）、`getLayerErrors(index)`
- 提交流程：`load(style, { resetHistory?, save? })`（打开/替换样式，重置历史并选中第 0 层）、`updateStyle(style, { addRevision?, save?, selectedLayerIndex? })`、`undo()` / `redo()`
- 选中：`selectLayer(index | null)`、`selectLayerById(id)`
- 图层命令：`addLayer(type, { id?, source?, sourceLayer? })`、`removeLayer(index)`、`duplicateLayer(index)`、`moveLayer({ oldIndex, newIndex })`、`toggleLayerVisibility(index)`、`renameLayer(index, id)`、`changeLayer(index, layer)`、`changeLayerType(index, type)`、`changeLayerProperty(index, group, property, value)`、`changeLayerFilter(index, filter)`
- 源目录：`setSourceCatalog(catalog)`（由 `sourceCatalogPlugin` 调用，派发 `style/sources`）、`setMapSourceCatalog(catalog)`（由 `layerWatcherPlugin` 合并地图运行时探测到的 vector layers / 字段，可传空目录清空）

事件（`declare module "@cordisjs/core"` 扩充）：

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `style/changed` | `{ style, dirtyStyle, errors, selectedLayerIndex }` | 任意样式提交（`applyStyle`）之后 |
| `style/selection` | `number` | 选中图层索引变化 |
| `style/history` | `{ canUndo, canRedo }` | 样式提交后同步撤销/重做可用状态 |
| `style/infos` | `string[]` | 撤销 / 重做时派发 diff 变更说明（对应 React `AppMessagePanel` infos） |
| `style/sources` | — | vector source 的 `vector_layers` 目录更新 |
| `spec/changed` | — | 字体/图标列表变化 |

### `ctx.spec` — SpecService

`spec`（默认 style-spec latest）、`fonts`、`sprites`、`getFieldSpec(layerType, fieldName)`、`getGroupName(layerType, fieldName)`、`setFonts(list)` / `setSprites(list)`（更新 `$root.glyphs.values` / `$root.sprite.values` 并派发 `spec/changed`）。

### `sourceCatalogPlugin`

`inject: ["style"]`。监听 `style/changed`，仅当 sources 的 `[id, type, url]` 组合变化时才重新抓取 TileJSON（序号防过期响应），把 `vector_layers` 合并进 `sourceCatalog` 供 `source-layer` 下拉与过滤器字段补全使用；畸形 `sources` 根字段或原始值/`null`/数组条目会被安全跳过（key 列表中的非法条目 `type`/`url` 记 `null`），修复为合法源后正常抓取。

### `layerWatcherPlugin`

`inject: ["style", "map"]`。监听 `ctx.map` 派发的 `map/vectorlayers` 事件，把地图运行时从已加载矢量瓦片中探测到的 `vector_layers` 与属性字段通过 `ctx.style.setMapSourceCatalog()` 合并进 `sourceCatalog`（与 TileJSON 目录取并集）；源定义变化或地图 `detach` 时由 `MapService` 派发空目录自动清理。对应 React 版 `LayerWatcher` 的运行时字段补全能力，但组件与插件不需要接触地图内部结构。

## @maputnik/map

### `ctx.map` — MapService

把 MapLibre GL / Mapbox GL JS / OpenLayers 三个渲染后端封装为一个 Cordis 服务，是应用与插件操作地图的唯一入口（引擎实例保持私有，不直接暴露）。配置：`{ createMap?, loadMapboxGl?, mapboxGlEngines?, rendererVersion?, createOpenLayersBackend?, mapOptions?, mapboxMapOptions?, mapboxAccessToken?, previewBackgroundColor?, center?, zoom?, queryHoverFeatures? }`；其中 `mapboxGlEngines` 按脚本引擎 id（如 `mapboxgl-1.13` / `mapboxgl-1.13-webgl2`）覆盖 `{ scriptUrl?, cssUrl?, loader?, mapOptions? }`。

- **渲染器与引擎版本切换**：`@maputnik/core` 的 `engines.ts` 维护引擎目录 `MAP_ENGINE_CATALOG`（`mlgljs` / `mapboxgl` v3 / `mapboxgl-1.13` / `mapboxgl-1.13-webgl2` / `ol`）以及 `engineFromMetadata`、`rendererFromMetadata`、`enginesForRenderer`、`normalizeEngineVersion`。`rendererFromStyle(style)` 读取 `metadata["maputnik:renderer"]`（默认 `mlgljs`，`mapboxgl` 为 Mapbox GL JS，`ol` 为 OpenLayers 实验渲染器）；`engineFromStyle(style, fallbackVersion?)` 解析具体引擎，版本优先级为 `maputnik:renderer` 内联后缀（`mapboxgl@1.13` / `mapboxgl-1.13`）> `metadata["maputnik:renderer_version"]` > 配置 `rendererVersion` > 默认版本。Mapbox 1.x 版本（`1` / `1.13` / `1.13.2` / `1.13.3`）统一归一化为 `1.13` 本地优化 fork，`1.13-webgl2` / `1.13.3-webgl2` / `webgl2` 归一化为 `1.13-webgl2` 本地 WebGL2 fork，`3` / `3.x` 为 npm v3。`attach` 按当前样式选择后端；`style/changed` 中检测到渲染器或引擎版本变化时自动卸载旧后端并重新挂载到同一容器。MapService 暴露只读 `renderer` getter 与 `engine` getter（当前挂载的 `MapEngineOption`），整条地图操作链仍统一走 `ctx.map`。
- **Mapbox GL JS 后端**：选择 `metadata["maputnik:renderer"] = "mapboxgl"`（默认版本 `3`）后懒加载 `mapbox-gl/esm` 并创建 Mapbox 地图（测试可注入 `loadMapboxGl`）。令牌优先级为样式 metadata `maputnik:mapbox_access_token` > `MapServiceConfig.mapboxAccessToken`；缺少令牌时不构造地图，而是通过 `map/error` / `map/view` 暴露 `MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR`（`"MAPBOX_ACCESS_TOKEN_REQUIRED"`），之后填写令牌或切换到其他渲染器/1.13 引擎会自动重新挂载；Mapbox 自身的令牌错误事件也会归一化为该标记。导航/缩放控件、调试选项（瓦片边界 / 碰撞框 / overdraw / maxZoom）、事件、要素查询、投影与检查器模式复用与 MapLibre 相同的链路，缩放控件键名为 `mapboxgl:ctrl-zoom`（MapLibre 为 `maplibre:ctrl-zoom`）。Mapbox CSS 由应用入口引入（`mapbox-gl/dist/mapbox-gl.css`）。加载样式前会为 Mapbox 路径重写 `projection` 根属性：v3 将 style-spec 的 `projection.type` 转成已安装 Mapbox 规范使用的 `projection.name`（`vertical-perspective` 等不支持的类型直接省略），1.13 fork 则省略 `projection`，且不修改共享的原始样式。
- **Mapbox GL JS 1.13 本地 fork 引擎**：选择 `metadata["maputnik:renderer_version"] = "1.13"` 或 `"1.13-webgl2"`（或内联 `mapboxgl@1.13` / `mapboxgl@1.13-webgl2`）后不要求访问令牌，`loadMapboxGlScript(url, engineId)`（`loadMapboxGl113FromScript` 为兼容别名）通过 `<script>` 按 URL 串行懒加载 UMD 构建，并快照 `window.mapboxgl` 运行时；同 URL 缓存 promise、失败清理缓存与脚本，多个构建分别缓存运行时（避免全局 `window.mapboxgl` 串包）。默认脚本地址为 `engines/mapbox-gl-1.13/mapbox-gl.js` 与 `engines/mapbox-gl-1.13-webgl2/mapbox-gl.js`；WebGL2 引擎默认向 Map 传入 `{ useWebGL2: true }`，`mapboxGlEngines[id].mapOptions` 可覆盖或扩展，`loader` 可注入自定义加载器。配置 `mapboxGlEngines[id].cssUrl` 时激活期间动态挂载带 `data-maputnik-engine="<id>"` 的 `<link>`，切换版本/渲染器或 `detach` 时移除；fork 加载失败时保留容器与目标引擎状态并记录错误，切回 v3 或切换版本后 `refreshStyle` 可自动恢复挂载。应用入口通过 Vite 插件在 dev / preview / build 提供两套 `engines/mapbox-gl-1.13*` 的 `.js` / `.css`。
- **生命周期**：`attach(container)` 异步创建并挂载地图（MapLibre 默认 `new maplibre.Map`，`createMap` 可注入；OpenLayers 默认 `OpenLayersBackend`，`createOpenLayersBackend` 可注入）；重复 `attach` 同一容器且渲染器不变时幂等，切换容器/渲染器先卸载旧后端；创建期间调用 `detach()` 会销毁迟到实例。`detach()` 释放资源并重置 `ready / bounds / error`。
- **样式同步**：构造函数监听 `style/changed`，自动将 `getActiveStyle()` 应用到当前后端；`getPreviewStyle()` / `getActiveStyle()` 先在样式副本上执行 `replaceAccessTokens(..., { allowFallback: true })`（MapTiler / Thunderforest / LocationIQ 的 `{key}` 与 Stadia 的 `?api_key=`，与 React 版一致），再使用 `dirtyStyle`（有校验错误时剔除非法属性）、空样式补 `__preview-background` 背景层，检查器模式下使用高亮样式，且不修改 StyleService 持有的原始样式。第二十八轮补充畸形 `sources` 容错：`buildPreviewStyle` 清洗 sources 根字段/条目（仅保留纯对象条目）并过滤引用无效源或缺少有效 `type`/`source` 的图层，过滤后无图层时补背景占位层；`buildInspectStyle` 跳过畸形 sources 与引用无效源的图层/高亮层；`rewritePmtilesSources`、`styleSourceSignature`、`syncMapViewFromEmptyStyle` 与 `analyzeSourceLayers` 均对畸形 sources 防护。第三十轮 `buildPreviewStyle` 与 `buildInspectStyle` 统一将预览 `version` 归一为 8，并清理非数组/非有限数字的 `center`/`zoom`/`bearing`/`pitch` 相机字段，避免畸形根字段导致地图引擎拒绝预览。MapLibre / Mapbox / OpenLayers 实际应用前都会把与 `Object.prototype` 同名的 source / layer ID（如 `__proto__`、`constructor`、`toString`）重映射为 `__maputnik_source_*` / `__maputnik_layer_*` 安全预览别名；只要存在被重映射的 source ID，就重建图层并同步改写每层 `source` 引用（即使所有图层 ID 都安全），避免引擎内部普通对象键冲突；查询参数与返回要素、`map/click` / `map/hover` / 右键要素载荷、运行时目录探测与检查器高亮都会还原为原始 ID，公开样式/保存/导出仍保留原始 ID。`refreshStyle()` 可手动重放，错误进入统一错误通道。OpenLayers 后端在 `attach` / `refreshStyle` 前执行同一重映射、查询入参与要素载荷还原，并用 `ol-mapbox-style` 的 `apply` 重建图层，按 React 版节流 200ms、串行化应用避免竞态（`ol-mapbox-style@13` 与 Mapbox 1.13 fork 内部仍不支持原型同名矢量 `source-layer`）。
- **OpenLayers 后端**：`OpenLayersBackend` 支持样式应用、相机命令（`flyTo` / `easeTo` / `jumpTo` / `fitBounds` / `zoomIn` / `zoomOut` / `setZoom` / `setCenter` / `setBearing` / `resetNorth` / `stopAnimation` / `resize`，`setPitch` 为 no-op）、`queryFeatures`（点查询 `forEachFeatureAtPixel`，矩形查询遍历 vector source，并归一化 `mapbox-layer` 为 `MapFeatureInfo`）、`project` / `unproject`、点击/双击/右键/悬停事件、默认 OL 控件，以及与 React `MapOpenLayers` 一致的 `.maputnik-ol-zoom` 文本浮层与 `.maputnik-ol-debug`（debugToolbox：cursor / center / rotation）。`addZoomControl` / `addNavigationControl` 在 OL 下为安全 no-op（OL 自带默认控件）。
- **状态读取**：`getViewState()` 返回 `{ ready, zoom, center, bearing, pitch, bounds, error }` 快照；同时提供只读 getter：`attached / renderer / engine / ready / zoom / center / bearing / pitch / bounds / error`。
- **相机与控件**：`flyTo` / `easeTo` / `jumpTo` / `fitBounds` / `zoomIn` / `zoomOut` / `setZoom` / `setCenter` / `setBearing` / `setPitch` / `resetNorth` / `stopAnimation` / `resize` / `addControl` / `removeControl` / `addZoomControl` / `removeZoomControl` / `addNavigationControl` / `removeNavigationControl`；统一返回 `this`，未挂载时为安全 no-op。MapLibre 与 Mapbox 下均内置 `ZoomControl`（分别带 `maplibre:ctrl-zoom` / `mapboxgl:ctrl-zoom`，实时显示 `Zoom: xx.xx`）与导航控件。
- **初始化对齐 React**：MapLibre 默认 `hash: true`、`localIdeographFontFamily: false`、`transformRequest` 将站内 `/` 相对路径补全为同源绝对地址（可由 `mapOptions` 覆盖）；Mapbox 后端同样应用 `hash: true`、`attributionControl` 与 `transformRequest`，额外选项可由 `mapboxMapOptions` 覆盖。
- **查询与投影**：`queryFeatures(geometryOrOptions?, options?)`（接受 `{ x, y }`、`[x, y]`、`[[x1, y1], [x2, y2]]` 或 `{ layers, filter, ... }` 查询选项），返回归一化的 `MapFeatureInfo[]`（`id / layerId / source / sourceLayer / properties / geometry`，最上层在前）；`querySourceFeatures(sourceId, { sourceLayer? })` 查询单个 source 已加载的源要素；`project(lngLat)`、`unproject(point)`；未挂载或查询失败时返回 `[] / null` 而不抛错。
- **运行时矢量图层探测**（对应 React 版 `LayerWatcher`）：GL 后端监听地图 `data` 事件（`dataType === "source"` 且带 `tile`），从 MapLibre `style.tileManagers` / Mapbox `style.sourceCaches` 的 `_source.vectorLayerIds` 获取各 source 的 vector layers，并按默认 5000ms 节流（`sourceAnalysisThrottleMs` 可配置）调用 `querySourceFeatures(sourceId, { sourceLayer })` 汇总属性名字段，结果变化时派发 `map/vectorlayers`；`getSourceAnalysis()` 返回当前目录，源定义变更或 `detach` 时清空并派发空目录。应用通过 `layerWatcherPlugin` 将其合并进 `ctx.style.sourceCatalog`，补全 `source-layer` 下拉与过滤器属性候选。
- **调试选项**：`setDebugOptions()` 支持 MapLibre / Mapbox 的 `showTileBoundaries / showCollisionBoxes / showOverdrawInspector / maxZoom`，以及 OpenLayers 的 `debugToolbox`（同步切换 `.maputnik-ol-debug` 调试浮层）。
- **错误处理**：`clearError()` 清空最近一次地图错误并派发 `map/view`；MapLibre / Mapbox 的 `error` 事件、`setStyle` 异常与 OpenLayers 样式应用异常都会进入同一错误通道，其中 Mapbox 令牌缺失/无效错误会归一化为 `MAPBOX_ACCESS_TOKEN_REQUIRED`。

事件（`declare module "@cordisjs/core"` 扩充）：

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `map/ready` | `MapViewState` | 地图 `load` 完成（可开始查询要素 / 执行相机命令） |
| `map/view` | `MapViewState` | 视图（zoom / center / bounds / bearing / pitch）、ready 或 error 变化 |
| `map/error` | `string` | 地图或样式应用出错 |
| `map/click` / `map/dblclick` / `map/contextmenu` | `{ lngLat, point, features }` | 鼠标点击 / 双击 / 右键地图，`features` 为归一化后的命中要素 |
| `map/hover` | `{ lngLat, point, features } \| null` | 鼠标移动时的要素拾取；移出画布为 `null`（`queryHoverFeatures: false` 可关闭） |
| `map/vectorlayers` | `{ sources, fields }` | 从已加载矢量瓦片中探测到的 vector layers / 属性字段更新（清空时派发 `{ sources: {}, fields: {} }`） |

后续地图交互（点击拾取、悬停检查、高亮、相机联动等）都通过 `ctx.map` 方法与 `map/*` 事件实现，不要在组件或插件中直接操作 MapLibre 实例：

```ts
// 示例：点击地图最上层要素时选中对应图层
ctx.on("map/click", (event) => {
  const top = event.features[0];
  if (top) ctx.style.selectLayerById(top.layerId);
});
ctx.map.flyTo({ center: [113.3, 23.127], zoom: 14 });
```

## @maputnik/vue-ui

### i18n 与语言选择

- `supportedLanguages = { zh: "简体中文" }`、响应式 `locale` ref、`getLanguage()` / `setLanguage()` 与 `t(key, params?)`：语言列表与 React 版 `src/i18n.ts` 保持一致；`packages/vue-ui/src/locales/zh.json` 共 834 个 key，收录 React `src/locales/zh/translation.json` 的全部 224 个 key 并补齐 Vue 版源码中全部 `t()` 文案、10 种图层全部 99 个规范字段标签、全部 72 个 style-spec 枚举值的展示标签与 10 种图层类型名称（扫描缺失为 0），缺省回退 key 本身；第二十七轮新增 7 个 key（821 → 828）覆盖畸形图层回退标签「未命名图层 / 未命名 / 未知类型 / 无效图层 / 无效的图层条目」、无效图层说明句与 `constants` 弃用提示；第二十八轮再新增 5 个 key（828 → 833）：`Invalid source entry`（数据源条目无效（需要对象））、无效数据源结构说明句，以及 `Sources: {{detail}}` / `Source '{{id}}': {{detail}}` / `Source '{{id}}' field '{{field}}': {{detail}}` 三条数据源错误标签模板；`params` 支持 `{name}` 与 `{{name}}` 占位符插值（缺失参数保留占位符），用于计数与导入/失败提示等动态文案；`MapPreview`、`LayerList`、`AppToolbar` 的可见文案与无障碍标签同样走词典，界面操作控件统一使用 `Icon` SVG 图标（含 `rotate-ccw` 恢复表达式）；`labels.ts` 提供共享的 `enumOptionLabel()`（首字母大写查词典）与 `formatLayerType()`（React startCase 格式查词典，如 `fill-extrusion` → `三维填充`），供输入控件、动态数组、锚点集合、图层编辑器、添加图层弹窗、图层列表快速添加下拉与类型徽标统一使用（徽标 `title` 同步使用中文类型名）；`code-editor-phrases.ts` 通过 `EditorState.phrases` 注入 CodeMirror 折叠/搜索/诊断/补全中文短语，设置投影/光源锚点、调试开关、数据源/添加图层占位符、切片方案、空白样式与全局状态空态说明等弹窗文案也已中文化；`mapControlLocale()` 导出 33 个地图控件本地化 key 并由 `apps/vue/src/main.ts` 接到 `MapServiceConfig.controlLocale`（导航/版权/定位/全屏/比例尺/Logo/画布标题、滚动缩放与触摸平移拦截提示、自定义缩放读数「缩放：」与 OpenLayers 调试浮层「光标：」「中心：」「旋转：」），地图服务将其合并进 MapLibre / Mapbox `locale`、传给 OpenLayers 后端并改写 Mapbox 1.13 硬编码的画布 `aria-label="Map"`。 `mapSettingsTitleKey(renderer)` 按渲染器返回工具栏与调试弹窗共用的标题词条（`Maplibre Settings` / `Mapbox Settings` / `OpenLayers Settings`，`mapboxgl@1.13` 等内联写法归一化为 Mapbox）；`.` → `。` 与 7 条地图错误模板（`Network request failed` / `Access denied` / `Resource not found` / `Too many requests` / `Server error` / `Resource request failed` 等）补齐 OSM 说明句标点与瓦片错误中文提示。第二十九轮再新增 1 个 key（833 → 834）：根级 `layers` 无效说明句，`LayerList` 显示 `layer-list.invalid-root` 警告并支持添加图层重建合法数组。第三十一轮未新增 key（仍为 834 个），`translateTypePhrase` 归一 `, or ` 连接词以中文化 `string, number, or boolean expected, null found`。
- 工具栏提供 `nav:language` 容器与 `maputnik-lang-select` 语言选择器（切换后依赖 `t()` 的界面自动更新），并补齐 `root:skip:layer-list` / `root:skip:layer-editor` / `root:skip:map-view` 键盘跳转链接。

### 组合式桥接

- `useStyleState(ctx)`：订阅 `style/changed`、`style/selection`、`style/sources`、`style/history`，返回 `style / dirtyStyle / errors / selectedLayerIndex / selectionRevision / sources / canUndo / canRedo / layers / selectedLayer`（全部为 `ref` / `computed`，组件卸载时自动解绑）。
- `useSpecState(ctx)`：订阅 `spec/changed`，返回 `spec / fonts / sprites`。
- `useCordis()`：取回 Vue 应用注入的 Cordis `Context`（通过 `vueCordisPlugin` 注入）。

### 组件

| 组件 | 说明 |
| --- | --- |
| `FieldBlock.vue` | 属性标签 + 文档折叠 + 操作插槽 + 错误 + 主体插槽；可见标签带稳定 id 并自动通过 `aria-labelledby` 关联主体内未显式命名的 `input` / `select` / `textarea`（跳过 hidden、已有 `aria-label` / `aria-labelledby` 或被 `<label>` 包裹的控件，`MutationObserver` 覆盖动态控件）；文档按钮带 React 同款 `field-doc-button-<label>` `data-wd-key`、`aria-expanded` 与本地化的「展开属性文档：<字段名>」/「收起属性文档：<字段名>」`aria-label`/`title`（每个字段唯一） |
| `SpecValueInput.vue` / `JsonLiteralInput.vue` | 按字段类型分派（对齐 React `InputSpec`）：number / boolean / enum / color / 固定数组 `ArrayInput` / 动态数组 `DynamicArrayInput`（number/string/url/enum/color，padding 上限 4）/ `VariableAnchorOffsetCollectionInput` / `FontListInput` / `SpritePicker` / string（带组合框自动补全）/ 复杂 JSON 字面量输入；boolean 未设置时显示规范默认值、可见状态文本本地化为「是/否」，未显式传入 `ariaLabel` 时默认使用本地化字段标签（如「不透明度」），`visibility` 枚举显示「显示/隐藏」，其余 style-spec 枚举标签通过 `enumOptionLabel()` 中文化（如 `点/线/线中心`、`地面/绝对`、`自动/视口 Y/源`、`从不/始终/协作`）且未收录值回退首字母大写，字段容器与输入框分别暴露 `spec-field:<field>` / `spec-field-input:<field>` 的 `data-wd-key` |
| `NumberInput.vue` | 对齐 React `InputNumber` 的数字草稿输入：`type="text" inputmode="decimal"`，输入过程中保留 `"0."` / 越界文本等草稿、仅对合法值实时提交，失焦时规范化合法草稿或恢复当前值，并提供 `aria-valuemin` / `aria-valuemax` 语义；支持 `allowRange` / `rangeStep` 范围模式，同时渲染范围滑块与文本输入（拖动按步长吸附、键盘固定 ±步长、钳制到 min/max，`data-wd-key` 保留在容器并派生 `-range` / `-text`；范围滑块 `aria-label` 使用本地化「范围」后缀） |
| `EnumInput.vue` / `ColorInput.vue` | 短枚举（≤3 项且标签总长 ≤20）原生单选框组、否则原生 select（无空选项）；颜色色块 + 文本联动，短 hex 展开；色块/文本或键盘 Enter/ArrowDown 打开带 `role="dialog"` 的颜色选择面板（饱和度/明度键盘方向键、色相/透明度滑块方向键与 Home/End、RGBA/HEX 通道），支持 Enter/Escape 关闭并归还触发输入焦点（不触发全局 Escape 失焦）、遮罩关闭、视口边界钳制与 RTL 定位；第三十六轮 `EnumInput` 新增可选 `allowEmpty`：启用时若当前值不命中枚举选项则选中禁用占位选项「无值」且不回退首项，供动态枚举数组标记畸形项 |
| `SpritePicker.vue` | Sprite 下拉选择：搜索 + 键盘上下循环/Enter/Escape/Tab、视口上下空间翻转菜单、36px 固定预览并适配 DPR 图集 |
| `ArrayInput.vue` / `DynamicArrayInput.vue` / `VariableAnchorOffsetCollectionInput.vue` | 定长数组仅在填写完整时提交，未提交完整时保留各槽位草稿（父组件回传 `undefined` 不清空）；动态行可增删、删空提交 `undefined`；动态数组 enum 与锚点偏移选项统一通过 `enumOptionLabel()` 中文化（如 `水平/垂直`、`中心/左/右/顶部/左上…`）；锚点偏移成对编辑；行内输入与删除按钮均带行号本地化名称，坐标数组使用本地化经纬度后缀；第三十六轮 `DynamicArrayInput` 仅按槽位类型与枚举白名单判断有效值（数字须为有限 number，枚举须为命中选项的字符串，string/color/url 须为字符串），畸形项显示为空行或经 `EnumInput(allow-empty)` 显示「无值」，编辑、添加或删除时过滤畸形项并写回干净数组（删空仍提交 `undefined`） |
| `UrlInput.vue` / `AutocompleteInput.vue` | URL 输入带协议 / CORS 内联校验（`validateUrl`），输入过程中实时校验并派发 `input`，失焦或 Enter 才提交 `update:modelValue`（与 React `InputString` 一致，供 Open 弹窗输入 URL 后可直接按 Enter 加载草稿）；输入框 + 组合框自动补全（大小写不敏感过滤、实时提交、方向键高亮/Enter 选择、Escape/Tab/外部点击关闭、空间不足向上翻转），用于 source / source-layer、过滤器属性与字体列表 |
| `JsonCodeEditor.vue` | CodeMirror 6 封装：JSON 语法校验 + `lintByType` 语义诊断 + lint gutter（`ModalCodeEditor` 固定 `lintType=style`，`LayerEditor` 为 `layer`，`ExpressionProperty` 为 `expression`）；通过 `EditorView.contentAttributes` 将 `ariaLabel` 写到 `.cm-content` 并随 prop 动态更新（表达式使用字段标签，整份样式使用「样式 JSON」）；通过 `EditorState.phrases` 注入 `code-editor-phrases.ts` 的中文折叠/搜索面板/诊断/补全短语 |
| `FunctionButtons.vue` | 字面量右侧的「转为表达式 / 数据函数 / zoom / elevation」按钮组 |
| `ExpressionProperty.vue` | 表达式编辑器：`JsonCodeEditor(lintType=expression)` + 撤销/删除 + `ctx.ui.expressionPresets` 预设按钮 |
| `ZoomFunctionPanel.vue` | zoom 函数面板：函数类型、base、zoom 停靠点表、增删改、转数据函数/表达式；停靠点按 zoom 排序时使用稳定行 key 跟随停靠点移动（聚焦输入框与显示值不串行）；`function-type` / `function-base` 键挂在行包装块上（与 React `Block` 一致），内部保留 `spec-field:base` / `spec-field-input:base` 嵌套键 |
| `DataFunctionPanel.vue` | 数据函数面板：函数类型（categorical/interval/exponential/identity/interpolate）、base、property、default、停靠点表（按 zoom 排序时稳定行 key 跟随停靠点，default 0/false 保留）；`function-type` / `function-base` / `function-property` / `function-default` 键挂在行包装块上，内部保留 `spec-field:<field>` / `spec-field-input:<field>` 嵌套键 |
| `FieldFunction.vue` | 属性编辑入口：按值的形态分派到字面量 / zoom 函数 / 数据函数 / 表达式，并处理转换 |
| `PropertyGroup.vue` | 一个 paint/layout 属性分组（字段定义来自 `ctx.spec`） |
| `FilterEditor.vue` / `SingleFilterEditor.vue` / `FilterBlock.vue` | 简单组合过滤器 ⇄ 表达式滤波器编辑、嵌套检测与升级、旧式过滤器提示与切回；每行属性/运算符/值（`过滤器 N 属性/运算符/值`）与删除按钮（`删除过滤器块 N`）使用带行号的本地化无障碍名称，属性占位符为「属性」；第三十一轮异常过滤器（对象/`null`/原始值/非法旧式参数）回退表达式编辑器并保留原始 JSON，表达式模式聚合 `filter[n]` 错误在字段下方内联展示并中文化 |
| `LayerEditor.vue` / `LayerEditorMenu.vue` | 图层属性编辑器（`role="main"` + 本地化 `aria-label`）：头部 React 风格 "Layer options" 下拉菜单（`skip-target-layer-editor` 触发按钮的 `aria-label`/`title` 与 `role="listbox"` 菜单的 `aria-label` 均本地化为「图层选项」，支持方向键/Home/End/Enter/Space/Escape/Tab/外部点击（关闭状态 ArrowDown 高亮首个可用项、ArrowUp 高亮末个可用项）、禁用项跳过，菜单项 `menu-delete-layer` / `menu-duplicate-layer` / `menu-hide-layer` / `menu-move-layer-up` / `menu-move-layer-down`）+ 折叠分组（图层/过滤器/绘制属性/布局属性/JSON 编辑器/插件扩展分组，分组头带 `layer-editor-group:<title>`；用户显式切换选中图层时通过 `selectionRevision` 重置为全部展开，移动/重命名选中图层保持折叠状态，对齐 React 以 `selectedLayerOriginalId` 作为编辑器 key 的行为）；基础字段使用 React 同款 block/input 键 `layer-editor.layer-id[.input]`、`layer-editor.layer-type[.select]`、`layer-editor.layer-source`、`layer-source-layer`（组合框输入本身不重复挂键；图层类型选项通过 `formatLayerType()` 中文化为 `背景/填充/线/符号/栅格/圆/三维填充/热力图/山体阴影/颜色浮雕`，`value` 仍为原始 style-spec 类型值）；source / source-layer 自动补全、min/max zoom 滑块 + 数字输入、textarea 备注、字段文档（SpecDoc）与错误提示；第二十七轮补齐畸形图层容错：缺失/非字符串 id 显示「未命名图层」并使用安全输入值，缺失/未知 type 显示禁用「未知类型」占位项，非对象图层条目显示中文说明「无效的图层条目」与删除图层按钮 |
| `LayerList.vue` | 图层列表：头部 Add Layer 弹窗入口、快速添加下拉选项按中文图层类型展示（`value` 保留原始类型值）、`role="navigation"` / 本地化 `aria-label` 列表容器、前缀分组默认折叠（选中项保持可见、删除图层后按存活 id 保留分组展开状态，分组头带 `layer-list-group:<prefix>-<startIndex>` 与自然顺序 `aria-controls`）、倒序展示、行带稳定 `layers-list-<id>-<occurrence>` id 与 `layer-list-item:<id>[:name|:copy|:delete|:toggle-visibility]`、名称按钮 `title`、整行点击选中（拖拽手柄/行内空白与显隐按钮冒泡生效）、显隐切换、选中高亮、错误数量徽标、拖拽排序、选中项滚动可见；筛选框支持按原始类型值或中文类型名匹配并高亮，类型徽标展示中文类型名且 `title` 同步中文化，校验错误徽标 `title`/`aria-label` 使用中文「{count} 个校验错误」；第二十七轮为畸形条目建立安全行模型：`null`/非对象行显示「无效图层」、缺 id/非字符串 id 显示「未命名图层」、缺失 type 显示「未知类型」，不参与前缀分组、禁用显隐/复制但可选中与删除，筛选兼容中文回退标签 |
| `SpecDoc.vue` | 对应 React `Doc`：字段文档渲染（内联 Markdown 链接/代码/加粗、枚举值说明、SDK 支持表与 Learn more），供 `FieldBlock` 文档面板与 `ModalGlobalState` 空状态说明复用；支持 `docOverride` 本地化覆盖，SDK 支持表行标签通过 `t(row.key)` 本地化（新增「省略以使用本地字体 / 0–60 度 / 0–85 度 / 0–180 度」），状态值 `no` / `supported` / `wontfix` 显示为「否 / 支持 / 不计划支持」，版本号与 `#issue` 链接缩写保持原样；词典 761 → 768 keys；第二十五轮再新增 51 个 key（768 → 819），补充参数化数组/重载签名、表达式解析/插值/变量/替换函数、相机上下文、raster-dem 自定义编码与 resampling 冲突等中文错误模板，并将分类函数提示与 `[n]` 下标错误路径纳入本地化；第二十六轮新增 2 个 rgba 通道越界模板（819 → 821），并将字段内联合并的多行错误逐行翻译、保留 `stops[n][m]` 等嵌套子路径；第二十七轮新增 7 个畸形图层回退/无效条目与 `constants` 弃用 key（821 → 828） |

### 扩展点：`ctx.ui`（UiService）

`UiService` 是一个 Cordis `Service`，维护四个响应式注册表，所有 register 方法返回注销函数（配合 `ctx.effect` 可在插件卸载时自动清理）：

- `registerPanel({ id, area: "left" | "center" | "right", title, order?, component, props? })`：注册面板；应用外壳用 `ctx.ui.panelsIn(area)` 按 `order` 渲染。
- `registerToolbarItem({ id, title, order?, component })`
- `registerEditorGroup({ id, title, order?, when?(layer), component, props?(layer) })`：向图层编辑器追加自定义分组（`LayerEditor` 会把 `props(layer)` 作为 props 传给分组组件）。
- `registerExpressionPreset({ id, title, description?, build(fieldSpec) })`：向表达式编辑器追加预设按钮；点击后执行 `build(fieldSpec)` 并写回表达式值。

内置插件（`@maputnik/vue-ui` 导出）：

- `layerListPlugin`：把 `LayerList` 注册到 `left` 面板（`order: 10`）
- `layerEditorPlugin`：把 `LayerEditor` 注册到 `center` 面板（`order: 20`）

```ts
import { Context } from "cordis";
import { SpecService, StyleService, sourceCatalogPlugin } from "@maputnik/cordis";
import { UiService, layerListPlugin, layerEditorPlugin, vueCordisPlugin } from "@maputnik/vue-ui";

const ctx = new Context();
ctx.plugin(SpecService);
ctx.plugin(StyleService, { initialStyle });
ctx.plugin(sourceCatalogPlugin);
ctx.plugin(UiService);
ctx.plugin(layerListPlugin);
ctx.plugin(layerEditorPlugin);
await ctx.start();
createApp(App).use(vueCordisPlugin, ctx).mount("#app");
```

## @maputnik/vue-app

- `src/main.ts`：支持地址栏 `?style=<url>`（确认后用 `loadStyleUrl` 加载并移除参数），否则恢复 `LocalStorageStyleStore` 最新样式 / 演示样式，注册 `SpecService` / `StyleService` / `MapService` / `UiService` 与全部插件后挂载应用；引入 `mapbox-gl/dist/mapbox-gl.css`，并通过 `mapboxGlEngines` 传入两套本地 fork 的资源地址：`VITE_MAPBOXGL_113_URL` / `VITE_MAPBOXGL_113_CSS_URL`、`VITE_MAPBOXGL_113_WEBGL2_URL` / `VITE_MAPBOXGL_113_WEBGL2_CSS_URL`，另有 `VITE_MAPBOX_ACCESS_TOKEN`（`mapboxAccessToken` 回退）与 `VITE_RENDERER_VERSION`（Mapbox 默认引擎版本）；启动时用 `LocalStorageStyleStore.getStoredStyle` 区分已保存空白样式与无数据/损坏，仅后者回退演示样式。
- `vite.config.ts`：`mapboxGl113AssetsPlugin` 把 `mapboxgl1.13/dist` 与 `mapbox-gl-js/dist` 两套本地 fork 的 `mapbox-gl.js` / `mapbox-gl.css` 以 `engines/mapbox-gl-1.13/*`、`engines/mapbox-gl-1.13-webgl2/*` 暴露到 dev / preview 中间件并写入生产构建产物；默认读取 workspace 根同级目录，可分别用 `MAPUTNIK_MAPBOXGL_1_13_DIR` / `MAPUTNIK_MAPBOXGL_WEBGL2_DIR` 覆盖，缺少产物时给出明确警告/500 提示。
- `src/styles.css`：为 `.mut-map-preview__canvas.mapboxgl-map` / `.mut-map-preview__canvas.maplibregl-map` 提高容器定位权重，避免运行时插入的 fork CSS（`.mapboxgl-map{position:relative}`）覆盖绝对定位导致预览高度塌陷。
- `src/App.vue`：`renderer` 使用 `rendererFromMetadata()` 归一化后传给调试/快捷键等弹窗；可拖拽三栏布局（`sidebar-panel` 内左/中区域分别渲染 `ctx.ui.panelsIn(...)`，右区域地图；默认 200/370px、最小 100/150/200px，支持指针拖拽、方向键 / Shift 大步长 / Home / End、双击重置与 `localStorage` 持久化）+ 底部消息面板（对应 React `AppMessagePanel`，仅在有校验错误或撤销/重做 diff 信息时显示，错误行 `Layer <id>: message` 可点击切换到对应图层）+ 全局撤销/重做快捷键（输入控件或 CodeMirror 聚焦时不拦截）+ 多弹窗同时打开（URL `modal=a,b,c`）+ URL 状态同步（`layer=<样式哈希>~<索引>` 校验哈希、`view` 视图）+ File System Access 句柄在打开/导出弹窗间复用。
- `src/composables/useSidebarLayout.ts`：三栏宽度状态与视口归一化（`normalizeSidebarWidths` 按最小宽度与地图至少 200px 加 5px 分隔手柄 `RESIZE_HANDLE_WIDTH` 收缩）、拖拽/键盘处理、`maputnik:vue:sidebar-layout` 持久化；对应 React `AppLayout` 的 `react-resizable-panels` 行为。
- `src/components/AppToolbar.vue` + `ToolbarItem.vue` + `src/toolbar-layout.ts`：品牌 logo 链接与版本号、撤销/重做、校验状态徽标、键盘跳转链接；核心入口按 React 优先级（open → export → codeEditor → sources → settings → globalState → view → language → maplibreSettings → help）排列，`nav:*` / `maputnik-select` / `maputnik-lang-select` 直接挂在可交互控件上，空间不足时通过 `calculateVisibleToolbarCount` 预留 `nav:menu` 并收起低优先级入口；额外的载入演示样式、新建空白样式、导入/导出 JSON 入口排在核心入口之后一起参与溢出。 `renderer` 使用 `rendererFromMetadata()` 归一化（含 `mapboxgl@1.13` 内联写法），`nav:maplibre-settings` 的 label/title 通过 `mapSettingsTitleKey()` 随渲染器显示「MapLibre 设置 / Mapbox 设置 / OpenLayers 设置」。
- `src/components/MapPreview.vue`：Preview 根节点与容器补充 `maplibre:map` / `maplibre:container`、图层/属性弹窗使用 React 同款 `feature-layer-popup` / `feature-property-popup` data-wd-key。
- `src/components/MapPreview.vue`：MapLibre / Mapbox GL / OpenLayers 预览面板；搜索框采用 `combobox`/`listbox` ARIA 语义，支持方向键循环活跃项、Enter 选择、Escape 关闭结果/清空查询、结果计数与 `aria-live` 状态播报；地图面板作为 `map-preview` 尺寸容器在 420px/320px 以下切换底部搜索、向上展开结果与隐藏标题胶囊，420px 以下搜索框抬高至 `bottom: 40px`、错误条 `bottom: 82px`，最小 200px 宽度既不与右上角控件重叠，也不遮挡 Mapbox 左下角 Logo 与底部版权控件。不再直接引用 `maplibre-gl`、`mapbox-gl` 或 `ol`：挂载/卸载调用 `ctx.map.attach(container)` / `ctx.map.detach()`，通过 `useMapState` 渲染缩放级别、检查器徽标与地图错误；样式同步、dirtyStyle 预览、渲染器切换、自定义 ZoomControl / 导航控件与 OpenLayers 浮层均由 MapService 完成；通过 `src/maplibre-init.ts` 显式注册 worker，并在 `main.ts` 引入 `ol/ol.css` 与 Mapbox CSS；地图容器带 `maplibre:map` / `maplibre:container` 与弹窗 React 同款键名；错误条通过 `src/map-error.ts` 的 `formatMapErrorText()` 把 MapLibre `AJAXError` 与 Mapbox `Failed to fetch` 折算为中文（保留 HTTP 状态码与 URL，未知错误原样返回，`ctx.map.error` 仍保留原始诊断字符串），Mapbox 缺少令牌时展示本地化指引（来源于 `MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR` 映射）。
- `src/map-error.ts`：纯函数 `formatMapErrorText(message, translate)`；识别 `AJAXError: <statusText> (<status>): <url>`（状态 0 为网络失败，401/403 无权访问，404 资源不存在，429 请求过于频繁，≥500 服务器错误，其余为资源加载失败）与 Mapbox 1.13 裸 `Failed to fetch` / v3 `Failed to fetch <url>`，无法识别的错误保持原文。
- `src/composables/useMapState.ts`：把 `ctx.map.getViewState()` 与 `map/view` 事件桥接为 `view / ready / zoom / center / bearing / pitch / bounds / error` 响应式 ref/computed，作用域销毁时自动解绑。
- `src/plugins/map-preview.ts`：将 `MapPreview` 注册到 `right` 面板（`order: 30`，`inject: ["ui", "map"]`）。
- `src/plugins/expression-presets.ts`：示例插件，注册「随缩放渐变」「按 kind 匹配」「读取 name 字段」三个表达式预设。

## 自动化测试

```bash
npm run test-workspace       # 依次运行 core / cordis / map / vue-ui / vue-app 的单测与组件测试
npm run typecheck-workspace  # tsc / vue-tsc 类型检查
npm run vue:build            # vue-tsc + vite build（apps/vue）
```

当前覆盖（全部通过）：

| 包 | 测试文件 | 用例数 | 说明 |
| --- | --- | --- | --- |
| `@maputnik/core` | 11 | 123 | 图层、属性函数、过滤器、校验（含 `state`/`font-faces` 自有 `constructor` 键规避 style-spec 误判并还原错误路径、嵌套错误路径归一化到字段 key 并保留 `stops[n][m]` 子路径、同字段多条错误合并去重、`layers[i]` 根级错误映射到 `id`/`type`/`source`/图层级 key、`buildDirtyStyle` 剔除结构性无效图层与畸形 `sources` 根字段/条目并剔除引用无效源的图层、畸形图层与畸形 sources 条目容错、`formatLayerId` 安全占位）、表达式 lint、样式工具、规范查询、urlopen / diff / hashStyle（含撤销/重做可读差异消息）、PMTiles 源目录、source 模式识别与 `createDefaultSource` 按模式继承同类别字段（不混入 url/tiles）、引擎目录与版本解析（`engineFromMetadata` / `enginesForRenderer` / `normalizeEngineVersion` / 内联后缀）、访问令牌解析（`replaceAccessTokens` 对 Stadia `api_key` 的追加/替换/幂等与查询串处理）、`fetchSourceCatalog` 抓取矢量源时解析全部访问令牌且不修改原样式、畸形 `sources`/`glyphs`/`metadata` 安全保留且跳过无效 source 条目、全局状态 `__proto__` 等原型属性名保留且不污染原型、矢量目录 `constructor`/`toString`/`__proto__` 图层与字段安全读写、HTML 导出内联样式 `</script>` 转义、第二十九轮根级 `layers` 畸形校验与 `buildDirtyStyle` 空数组回退、`getStyleLayers` 安全读取与 `getStoredStyle` 空白样式持久化、第三十轮根 `version` 与根字段畸形校验/`buildDirtyStyle` 预览归一与清理、`getStoredStyle` 保留非法 `version`、第三十一轮 `checkIfSimpleFilter` 旧式结构严格判定（非法属性名/参数或畸形组合子项回退表达式编辑器并保留原始 JSON）、第三十二轮 `copyPropertyGroup` 使畸形 `paint`/`layout`/`metadata` 在写入、删除、显隐切换与类型切换时重建为干净对象、第三十三轮 `setStyleSectionProperty`/`setStyleMetadataProperty` 重建畸形根分区与根 `metadata`、`setDefaultValues`/`getAccessToken` 保留畸形 `metadata` 不展开下标、`getGlobalStateVariables` 对畸形根 `state` 返回空数组、第三十四轮 `getGlobalStateVariables` 跳过非对象条目、`exportBaseName`/`createExportHtml` 对非字符串 `name` 回退样式 ID / `Map` 标题不抛错、`getAccessToken` 仅采纳字符串令牌值 |
| `@maputnik/cordis` | 2 | 28 | StyleService 提交/历史/选中/图层命令/源目录（TileJSON 与地图运行时目录合并，含原型同名键安全合并；畸形 `sources` 容错：保留畸形 sources、errors/dirtyStyle/sourceCatalog 安全、addSource 恢复合法且 dirtyStyle 清空）/diff infos，SpecService，sourceCatalogPlugin（畸形 sources 跳过，修复后正常抓取 `vector_layers`）/ assetCatalogPlugin、第二十九轮畸形根 `layers` 容错（保留原值、空图层命令安全、新增图层/撤销恢复、`selectLayerById` 跳过无效条目）、第三十轮畸形根 `version`/根字段保留与 `dirtyStyle` 清理 |
| `@maputnik/map` | 8 | 96 | MapService：attach/detach、预览样式与 dirtyStyle 同步（含 `state`/`font-faces` 自有 `constructor` 键时跳过 MapLibre 内部校验、普通样式恢复校验、`buildInspectStyle` 跳过非对象/缺字符串 id/无效高亮图层、畸形 sources 与引用无效源图层；`buildPreviewStyle` 清洗畸形 sources/图层并在根无效时回退空 sources/补背景占位层，`rewritePmtilesSources`/源签名/空样式同步对畸形 sources 防护；MapLibre / OpenLayers 预览将原型同名 source / layer ID 重映射为安全预览别名，仅 source ID 不安全时仍重写 `layer.source`，查询/目录探测/检查器高亮还原原始 ID；OpenLayers 样式刷新重映射）、错误通道、相机/控件命令、点击/悬停要素事件、查询/投影、运行时矢量图层/字段探测（data 事件、节流、源变化/detach 清理、`layerWatcherPlugin` 合并 sourceCatalog）、检查器/调试选项/搜索、异步挂载竞态；Mapbox GL 后端（懒加载、令牌优先级与缺失降级、sourceCaches 探测、事件/查询/调试路由、失败/过期挂载、v3 `projection.type` → `name` 兼容与 1.13 fork projection 省略）；Mapbox GL JS 1.13 fork / WebGL2 fork 引擎（版本解析与别名、无令牌挂载、按需脚本/样式资源与多构建串行缓存、useWebGL2 透传与 mapOptions 覆盖、版本互相切换与失败恢复）；OpenLayers 后端分支、渲染器互相切换；全引擎 PMTiles 支持（URL 识别/样式改写/TileJSON 合成与端点缓存、MapLibre 协议归一化、Mapbox v3/1.13 样式改写与 1.13 `Style` sourceType 包装、webgl2 worker 的 Blob URL 瓦片回退、OpenLayers `transformRequest` 合成响应）、空样式设置 center/zoom 时视口同步跳转、`getPreviewStyle` / `getActiveStyle` 的 metadata 访问令牌解析（Stadia `api_key`、MapTiler `{key}`、令牌更新即时刷新、不污染原样式与检查器模式）、原型同名矢量图层目录与 `__proto__` 源 ID 在源分析/PMTiles 改写/检查器中的安全性、OpenLayers 自定义键盘导航（缩放/100px 平移/±15° 旋转、动画取消、忽略可编辑与控件目标、安全未就绪返回）、第二十九轮畸形根 `layers` 下预览补背景层、检查器容错与 `buildInspectStyle`/`buildPreviewStyle` 根级容错、第三十轮 `buildPreviewStyle`/`buildInspectStyle` 根 `version` 归一与无效相机字段清理 |
| `@maputnik/vue-ui` | 28 | 254 | 全部 UI 组件（含对齐 React 的数字草稿与范围输入、URL 输入实时校验与 Enter 提交、自动补全组合框、颜色选择面板、SpritePicker 键盘/视口/DPR 预览、弹窗与数据源/函数停靠点数字字段及 ArrayInput 草稿保持、SpecDoc 文档、Layer options 菜单键盘/禁用/外部点击（含关闭态 ArrowUp 高亮末项与单测）、图层编辑器基础字段/设置弹窗/Feature ID 映射/函数面板的 React data-wd-key 嵌套结构、图层列表/弹窗 React data-wd-key 与添加图层组合框）+ Cordis UI 插件 + i18n 词典/语言状态 + 弹窗标题本地化与关闭 key + OpenLayers 调试弹窗 + 已有数据源编辑不写回目录字段 + 数据源模式切换字段隔离 / 校验（重复、空 ID）与添加图层弹窗的图层类型与 source 校验 + 图层分组展开状态在复制/插入引起索引键变化后保持 + 切换选中图层重置折叠状态（移动/重命名保持）、添加图层顶部错误横幅 `maputnik-modal-error`/输入清除/关闭按钮、打开弹窗空 URL 禁用加载按钮与画廊缩略图加载中/失败字母占位、同名类型徽标去重与空状态图标、窄侧栏容器查询与头部按钮可访问标签、图层/属性/数据源筛选与计数（含 HighlightText 无包裹节点 DOM 契约与大小写不敏感高亮）、自动补全 200 项/精灵 80 项上限与高亮滚动、全局状态固定底栏（含重复/空 key 校验与 JSON 字符串引号展示）、快捷键帮助（含 `g` 全局状态与 OpenLayers 二维渲染器隐藏俯仰项/说明）、折叠分组保留选中图层可见、i18n 占位符插值、全套 SVG 图标（含 `rotate-ccw`/添加/删除）、代码编辑器 `ModalCodeEditor` 使用 `lint-type="style"` 触发 style-spec 语义 lint、导出保存取消静默/权限错误提示与恢复、`downloadText` 下载触发与异步释放 object URL、`FieldBlock` 自动标签关联与跳过规则、CodeMirror `.cm-content` 无障碍名称随 `ariaLabel` 更新、弹窗关闭焦点归还与本地化无障碍文案、颜色选择器键盘打开/对话框与滑块 ARIA/Enter-Escape 焦点归还、字段默认本地化名称、过滤器/动态数组/锚点/全局状态行号唯一标签、数据源布尔复选框是/否与经纬度坐标命名、`t()` 单双花括号占位符插值、`ModalSources`/`ModalOpen` 本地化无障碍文案、访问令牌字段中文标签与文档链接、`ModalSources` 畸形 sources 容错（根无效警告 `modal:sources.invalid-root`、新增数据源重建、原始值/`null` 条目「数据源条目无效（需要对象）」提示与删除、未知类型仍显示不支持）、`style-error.ts` sources 根/条目/字段路径中文化、字体列表带行号输入/移除名称、字段文档按钮带字段名且 `title` 同步展开状态、可见性枚举「显示/隐藏」、style-spec 枚举值与图层类型中文化（单选/下拉/动态数组/锚点选项、编辑器/弹窗/图层列表类型标签、徽标与中英文筛选）、symbol 图层 visibility、无默认值属性转表达式的类型安全 literal 占位与撤销、全量字段中文标签、函数转换与停靠点编辑保留 0/false/空串等 falsy 值、停靠点重排稳定行 key、表达式预设 `supports` 按字段过滤、数据函数 property 使用源字段自动补全、弹窗内自动补全 Esc 先关菜单不关弹窗（keydown/keyup 阻断）、字体列表缺省展示规范默认字体栈、未设置 text-font 时 SpecValueInput 传入默认字体栈、图层 JSON 编辑器拒绝数组/缺 id/type 对象并显示内联错误、代码编辑器与导入校验拒绝数组 sources/畸形图层与原始值 source、数据源 `toString` 等原型链同名 ID 与 `__proto__` 保留名、`JsonLiteralInput` Enter 后失焦 change 语义去重与空值不重复提交、GeoJSON 图层检查器弹窗标题不带孤立冒号、CodeMirror 折叠/搜索面板中文短语、SpecDoc `docOverride` 与 SDK 行标签/状态值中文化、Escape 仅在未被内部控件消化时关闭弹窗、`style-error` 参数化数组/重载签名/表达式解析与相机上下文/分类函数多行提示/下标路径/rgba 通道越界/多行合并错误等 10 组错误中文化用例、`ZoomFunctionPanel`/`DataFunctionPanel` 内联展示保留子路径的字段校验错误（`FieldFunction` 透传 `error`）与同字段多错误合并（`collectLayerErrors`）、嵌套校验路径归一化（`mapValidationErrors` 将 `paint.<prop>[...]`/`layout.<prop>.stops[...]` 归一到字段 key 并把子路径保留在消息、`filter[n][...]` 归一到 `filter[n]`）、第二十七轮畸形图层容错（LayerList 安全行模型与回退文案/筛选/删除、LayerEditor 缺 id 内联必填与补齐、缺失/未知类型禁用占位项、非对象无效条目说明与删除、ModalAddLayer 查重跳过非对象、`constants` 弃用提示中文化、`clearInvalid`/根级错误映射）、第二十九轮 `LayerList` 根 `layers` 无效警告、空列表与添加图层恢复、第三十一轮畸形过滤器回退表达式编辑器与 `filter[n]` 内联错误聚合、第三十二轮备注框仅渲染字符串 `metadata["maputnik:comment"]`（畸形 metadata/对象备注不显示 `[object Object]`，修改/清空写回干净 metadata）、第三十三轮 `SpecValueInput` 畸形布尔真值显示未勾选「否」、`ModalSettings` 根 `metadata` 警告与畸形根分区/元数据编辑重建、`ModalGlobalState` 根 `state` 警告与添加变量重建干净 state、第三十四轮 `SourceTypeEditor` 数据源布尔字段严格按 `true` 显示（畸形真值未勾选「否」）、`DynamicArrayInput` 字符串数组畸形元素显示为空、`ModalSettings`/`ModalExport` 样式名/所有者/访问令牌仅显示字符串且 `ModalExport` HTML 导出捕获异常、`ModalGlobalState` 跳过畸形条目并显示 `modal:global-state.invalid-entries` 中文重建警告、第三十五轮 `DataFunctionPanel` 畸形 `property`/停靠点 zoom/分类输入值/字符串输出显示为空而非 `[object Object]`/NaN 且非数组 stops 不渲染停靠点表、`SpecValueInput` 字符串字段仅展示字符串且 `FontListInput` 畸形数组项显示空行/非数组不冒充默认字体栈、`ArrayInput` 仅保留类型匹配槽位、`ModalSettings` 的 `terrain.source` 对象/数组显示为空且编辑写回字符串、第三十六轮 `DynamicArrayInput` 按槽位类型与枚举白名单过滤畸形项并在编辑/添加/删除时写回干净数组、`EnumInput` 支持 `allowEmpty` 使无效枚举显示「无值」、`SourceTypeEditor` 瓦片源 `minzoom`/`maxzoom`/`tileSize` 对畸形值留空仅占位显示默认值并在编辑后写回数值 |
| `@maputnik/vue-app` | 10 | 66 | 演示样式校验、表达式预设插件的字段兼容性与生成结果样式校验（数值渐变范围夹取、data-driven/常量颜色属性过滤）、App 外壳（可拖拽三栏布局/键盘调整/持久化/消息面板/多弹窗/URL 哈希/快捷键（含弹窗打开时抑制后台字母快捷键、`m` 优先聚焦可键盘交互的 OpenLayers 地图容器及不可聚焦时回退）/Open 弹窗 URL 保留）、工具栏（品牌/视图/语言/主题切换与持久化/跳过链接与 OpenLayers 回退聚焦/溢出菜单/下载 JSON 走导出序列化填充令牌并替换非法文件名/渲染器感知的设置入口标题与内联 Mapbox 归一化）、MapPreview（ctx.map 挂载/样式同步/错误关闭/控件/搜索竞态与清空在途请求/查询词改写收起旧结果与取消请求/组合框键盘导航与 ARIA/结果计数（含错误态不指向缺失 listbox）/弹窗地图像素锚点跟随与移出视野关闭、GeoJSON 空 `sourceLayer` 弹窗标题，工具栏与搜索文案全部走 i18n）、工具栏导入 sources/根类型校验、map-error 错误文案折算（网络失败/HTTP 状态码/未知错误原文）、map-popup 弹窗边缘翻转/钳制纯函数、useSidebarLayout（归一化/拖拽/持久化/边界/分隔手柄预留）、toolbar-layout 可见数量算法、useMapState、第三十四轮 `AppToolbar` 畸形样式名回退样式 ID /「未命名样式」且 `title` 同步 |
| **合计** | **59** | **567** | 全部通过 |

浏览器级深度回归（无头 Chromium + 本地预览）覆盖：图层列表分组折叠/展开、选中与 URL 深链、复制/删除/显隐、拖拽排序、重命名与重复 id / 非法 paint 校验、图层类型切换与 paint 清理、快捷键与多弹窗/Escape/输入框聚焦抑制、工具栏溢出菜单、下载/导入 JSON、演示与空白样式、URL `modal`/`view`/`layer` 参数与非法哈希回退、无障碍滤镜、侧栏内外拖拽与键盘/双击重置及窄视口约束；地图要素弹窗/检查器悬停点击固定与关闭、搜索定位与空提交清理、使用当前地图视图（含旋转俯仰）；数字输入的 `"0."` 草稿/越界恢复、范围滑块吸附/键盘步进与 Style Settings center/light position 数组完整填写后提交、自动补全组合框过滤/键盘选择/翻转、Layer options 菜单点击/键盘/禁用项/外部点击与 aria 状态、添加图层弹窗 ID/类型/组合框 source 与 source-layer 过滤/自由输入/提交、图层列表行/分组/编辑器分组与编辑器基础字段 `data-wd-key`（`layer-editor.layer-id[.input]` / `layer-editor.layer-type[.select]` / `layer-editor.layer-source` / `layer-source-layer`）、`field-doc-button-<label>` 文档按钮与本地化的展开/收起属性文档 aria-label、列表 navigation 角色 / `layers-list-<id>-<occurrence>` 行 id / `aria-controls` / 整行点击选中、设置弹窗 `modal:settings.sprite` / `modal:settings.font-faces` 与 Vector `source-promote-id-mapping` 的 React 同款 field-block 包装层级、FieldBlock 与 ModalGlobalState 的 SpecDoc 文档/链接/SDK 表；boolean 规范默认值与 `data-wd-key`、颜色选择面板通道/遮罩/视口钳制/RTL、SpritePicker 键盘/翻转/DPR 预览、Open 弹窗 URL 保留、输入即时校验、无需失焦直接 Enter 加载与本地文件清空、空 URL 禁用加载按钮；添加图层弹窗顶部 `.maputnik-modal-error` 错误横幅/输入清除/关闭与图层切换重置折叠状态；渲染器/引擎版本真实切换（MapLibre / Mapbox GL JS v3 令牌缺失与填写 / 1.13 / 1.13-webgl2 / OpenLayers 的挂载、投影、调试弹窗与视图重置），以及数据源访问令牌注入（MapTiler / Thunderforest / LocationIQ 的 `{key}`、Stadia 的 `?api_key=`、样式设置修改 Stadia 令牌后预览与源目录请求切换为新令牌且不重复拼接查询参数）；体验走查回归补充覆盖设置/数据源/添加图层/调试/导出/全局状态/代码编辑器/图层编辑器等视图所有控件均有可访问名称、`Escape`（含输入框内）与关闭按钮关闭后焦点归还触发按钮、最顶层弹窗 Tab 焦点循环、`ExpressionProperty` CodeMirror `.cm-content` `aria-label` 对齐字段标签以及 `NumberInput` 范围滑块中文无障碍名称（31 项检查）；随后一轮颜色选择器与重复控件无障碍回归（83 项检查）覆盖 Enter/ArrowDown 打开取色对话框并聚焦饱和度面板、Tab 顺序、SV/色相/透明度键盘调整与 ARIA 值、Enter/Escape 关闭并归还触发输入焦点且不冒泡到全局 keyup、图层属性原始英文 key 审计、过滤器两行唯一标签、数据源布尔复选框「是/否」与经纬度坐标命名、打开样式弹窗本地化标签及全局状态移除按钮行号；随后一轮本地化与无障碍回归（32 项检查）覆盖可见性枚举「显示/隐藏」与实际切换图层状态、图层/设置/导出弹窗字段文档按钮名称唯一且 `aria-label`/`title` 随展开同步、设置中心坐标「中心 经度/纬度」、设置与导出四个访问令牌中文标签及 MapTiler 文档链接/「了解更多」、symbol 图层字体列表输入与移除按钮行号；第十五轮键盘/检查器回归（25 项检查）覆盖 OpenLayers 容器 `tabindex=0` 与 `m` 聚焦、焦点框、`+`/`Shift++`/`-`/`Shift+-` 缩放（12→13→15→14→12）、方向键 100px 平移与中心还原、`Shift+方向键` ±15° 旋转、10 项快捷键帮助与二维说明、切回 MapLibre 后清理 `tabindex` 并恢复 12 项帮助，以及 GeoJSON 检查器弹窗标题 `src-geo` 不带冒号；History: OpenLayers 默认键盘交互已禁用，改由 `openlayers-keyboard.ts` 统一处理缩放/平移/旋转，`ModalShortcuts` 在 `ol` 下隐藏俯仰快捷键。第十六轮中文化回归（28 项检查）覆盖符号图层类型下拉中文名称与选中项、图层列表快速添加下拉选项、类型徽标中文名（后续第二十一轮起 `title` 同步中文化）、中英文类型筛选与高亮、编辑器内无残留英文枚举标签、`symbol-placement` 单选 `点/线/线中心`、`symbol-height-anchor` 单选 `地面/绝对`、`symbol-z-order` 单选 `自动/视口 Y/源`、`text-justify`/`text-transform`/`icon-overlap`/`icon-text-fit`/`text-rotation-alignment` 与可变锚点下拉、`text-writing-mode` 动态数组 `水平/垂直`、可见性单选 `显示/隐藏`、点击 `线中心` 写入 `layout["symbol-placement"] = "line-center"`、原生 radio 方向键 `point → line → point`、按中文标签 `圆`/`符号` 切换图层类型以及 Add Layer 弹窗类型选项，0 页面/控制台错误。第十七轮中文化细节回归（22 项检查）覆盖设置投影「未定义/墨卡托/地球/垂直透视」、光源锚点「无值/地图/视口」及写回原始枚举值、调试弹窗标题「MapLibre 设置」与开关标签「显示瓦片边界/显示碰撞框/显示过度绘制检查」、数据源 ID 占位符「源ID」、数据源类型中文地址选项与瓦片方案「XYZ（Slippy 切片命名方案）/TMS（OSGeo 规范切片方案）」、画廊「空白样式」与品牌样式保留、添加图层占位符「图层 ID」、全局状态空态中文文档链接与「基础功能」SDK 行、图层 JSON 编辑器与代码编辑器折叠提示「折叠代码行/展开代码行」、CodeMirror 搜索面板「查找/替换」与「区分大小写/正则表达式/全词匹配/下一个/全部替换」、Escape 仅关闭搜索面板不关闭弹窗，0 页面异常、0 控制台错误。第十八轮地图控件本地化回归（37 项检查）覆盖 MapLibre / OpenLayers / Mapbox 1.13 / Mapbox v3 四引擎：画布与地图区域 `aria-label`、自定义缩放读数「缩放：13.00」与点击放大后「缩放：14.00」、中文全角冒号 gap=0px、放大/缩小/指北针/重置旋转/版权按钮中文 `title`/`aria-label`、Logo「地图标志」、Mapbox 1.13 硬编码画布标题改写、OpenLayers 调试工具箱「光标：」「中心：」「旋转：」浮层及实时坐标读数，0 页面异常、0 应用控制台错误（仅排除 Mapbox v3 `events.mapbox.com` 遥测请求被环境拒绝的噪声）。第十九轮渲染器设置与错误提示回归（48 项检查）覆盖 MapLibre / OpenLayers / Mapbox 1.13 / Mapbox v3 四引擎调试入口标题与弹窗标题随渲染器切换（`MapLibre 设置` / `OpenLayers 设置` / `Mapbox 设置`）、内联 `mapboxgl@1.13` 归一化、调试开关按渲染器显示、OSM 链接说明句「在 OSM 中打开。」与半角/全角句号间距、MapLibre `AJAXError` / Mapbox 1.13 `Failed to fetch` / Mapbox v3 错误条中文折算与 URL/状态码保留、关闭清空、四引擎 200px 地图面板搜索栏底部 40px 留白且不与 Mapbox Logo 重叠、窄面板错误条位于搜索栏上方不重叠，0 页面异常、0 应用控制台错误（坏瓦片请求失败与 Mapbox 遥测作预期网络噪声排除）。后续第二十至二十七轮补充覆盖中文错误模板与多行合并错误、参数化数组/重载签名/表达式上下文、函数内联错误、`constants` 弃用提示、畸形/缺字段图层容错与根级错误映射；第二十七轮回归（23 项检查）验证缺 id/缺 type/`null`/非对象图层在本地存储与 `?style=` 恢复、列表与编辑器回退文案、禁用/可删除操作、内联修复与地图预览下均正常，0 页面异常。第二十八轮回归（23 项检查）验证畸形 `sources` 根字段（`null`/非空数组/缺省/字符串）与条目（数字/`null`/数组/未知 `type`）容错：保留原样式与图层列表、0 页面异常与地图错误，底部错误栏显示中文数据源错误，数据源弹窗显示根无效警告或「数据源条目无效（需要对象）」/「不支持的数据源类型」并提供新增/删除修复，删除无效条目后恢复「校验通过」，合法数据源图层在预览中继续渲染，畸形源下检查器视图正常。第二十九轮回归（19 项检查）验证根级 `layers` 为 `null`/对象/字符串/数字/缺失时保留原样式与本地存储原始值、底部中文校验错误、`layer-list.invalid-root` 警告与空态、地图预览保留画布、代码编辑器/检查器正常，添加图层重建合法数组并刷新保持，以及合法空白样式、工具栏「新建空白样式」和删除最后一个图层后刷新均保持空白样式与空状态，0 页面异常。第三十轮回归（31 项检查）验证根级 `version` 缺失/`null`/字符串/非 8 数字/对象时保留样式与本地存储原值、刷新不回退演示样式、底部中文校验错误、地图预览显示「预览已忽略无效属性」且无地图错误（`buildDirtyStyle` 归一预览 `version: 8`），在代码编辑器编辑后自动修复为 8 并清空错误；`center`/`zoom`/`bearing`/`pitch`/`name`/`glyphs`/`sprite`/`light`/`terrain`/`sky`/`transition`/`projection` 畸形字段保留原值、图层完整、中文错误且预览无错误；混合畸形根字段下设置弹窗与检查器模式正常，0 页面异常。第三十一轮回归（23 项检查）验证 9 种畸形过滤器（`["all",{a:1}]`、`["all",null]`、`["all","bad"]`、`["any",123]`、`["none",[]]`、嵌套畸形、`["==",123,"x"]` 等）保留原始 JSON、回退表达式编辑器并显示中文底部/字段内联错误、无渲染异常且预览忽略无效属性，删除表达式后恢复校验通过并写回 `["all"]`，合法旧式过滤器仍使用可视化面板，合法嵌套过滤器仍提示升级，合法表达式原值不变；全部 26 组浏览器回归（历史 24 组 + 第三十、三十一轮）共 607/607 项通过（历史 24 组 553/553）。第三十二轮回归（17 项检查）验证畸形 `paint`/`layout`/`metadata`（字符串/数组/对象）容错：畸形 `paint` 加载保留原值并显示中文校验错误与「预览已忽略无效属性」，编辑 `fill-opacity` 后仅写回单一合法属性且无数字下标垃圾键并恢复校验通过；畸形 `layout` 切换显隐后重建仅含 `visibility` 的布局对象且隐藏状态/`aria-pressed`/校验同步恢复；畸形 `metadata` 备注显示为空、写入重建干净对象、清空删除分组；畸形 `paint`/`layout` 切换图层类型清理为空对象；正常对象编辑/显隐/备注回归保持，0 页面/控制台异常。全部 27 组浏览器回归（历史 24 组 + 第三十至三十二轮）共 624/624 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项）。第三十三轮回归（17 项检查）验证畸形根 `metadata`/样式分区/`state` 与布尔值容错：根 `metadata` 字符串或数组加载保留原值并显示「校验通过」，设置弹窗显示中文重建警告（`modal:settings.invalid-metadata`），切换渲染器或写入访问令牌后重建只含新字段的干净 `metadata`（无数字下标垃圾键）且警告消失；`light`/`terrain`/`sky`/`transition`/`projection` 混合字符串与数组畸形加载保留 5 个原值并显示 5 条中文对象错误、地图预览正常，逐项编辑后 5 个分区均重建为只含新属性的干净对象、底部错误清空并恢复校验通过；根 `state` 字符串/数组显示中文对象错误，全局状态弹窗显示中文重建警告（`modal:global-state.invalid-root`）与空态而不展开伪变量，添加变量后重建 `{ key1: { default: "value" } }` 并恢复校验通过；`fill-antialias` 为畸形字符串/数字时校验报告中文布尔错误，复选框保持未勾选「否」而非误显示「是」，点击后写回合法 `true`、显示「是」并恢复校验通过；全程 0 页面/控制台异常。全部 28 组浏览器回归（历史 24 组 + 第三十至三十三轮）共 641/641 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项）。第三十四轮回归（16 项检查）验证畸形根 `name`/`owner`/`glyphs`/`sprite`、畸形访问令牌、数据源布尔字段、视频源字符串数组与全局状态条目容错：根 `name` 对象/数字/数组时工具栏回退显示样式 ID 而不是 JSON，设置弹窗名称/所有者/字形/精灵输入仅显示字符串或原始 JSON 而不出现 `[object Object]`，底部保留 3 条中文类型错误，保存 JSON / 生成 HTML / 工具栏快速下载均回退 `r34.json` / `r34.html` 并提示已保存，无未捕获异常，编辑名称后恢复字符串并清除 name 错误；根 `name` 与 `id` 均畸形时工具栏显示「未命名样式」、HTML 导出回退 `style.html`；畸形 metadata 访问令牌输入为空且不显示 `[object Object]`，写入后重建为字符串；数据源 `cluster`/`lineMetrics`/`generateId` 畸形真值显示未勾选「否」并保留 3 条中文布尔错误，点击后写回 `true`、显示「是」并恢复校验通过；视频源 `urls` 对象元素输入为空而不是 `[object Object]`，编辑为合法 URL 后恢复字符串数组并通过校验；全局状态混合条目仅显示合法变量并显示列出无效 key 的中文重建警告（`modal:global-state.invalid-entries`），编辑或添加变量后移除畸形条目并重建干净 `state`，仅畸形条目时为空态加警告且添加后不产生空对象条目；全程 0 页面异常（视频源编辑仅出现 example.com 外部视频 CORS 网络日志）。全部 29 组浏览器回归（历史 24 组 + 第三十至三十四轮）共 657/657 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项、第三十四轮 16 项）。

`@maputnik/vue-ui` 组件测试使用 **Vitest + happy-dom + @vue/test-utils**：

- 测试工具在 `packages/vue-ui/src/test-utils.ts`：`createTestContext()` 创建带 `SpecService / StyleService / UiService` 的 `Context`；`mountWithCordis(component, ctx, { props, slots, stubs })` 把 `vueCordisPlugin` 注入组件树。
- 测试用例与组件同目录：`Component.vue` ↔ `Component.test.ts`。
- 断言既覆盖纯渲染（标签、文档折叠、错误提示、按钮禁用态），也覆盖交互事件（`emitted()` 校验 payload，例如 `makeZoomFunction` / `migrateFilter` / `changeDataFunctionType` 等核心变换结果）以及「组件 → Cordis 服务 → 状态变化」的闭环（`LayerList.test.ts`、`LayerEditor.test.ts`、`plugins.test.ts`）。
- `JsonCodeEditor.vue` 由真实 CodeMirror 6 在 happy-dom 中冒烟测试；其它组件测试中如不需要验证编辑器行为，可用 `stubs: { JsonCodeEditor: ... }` 轻量替换。
- 表达式预设等 Cordis 扩展点测试通过 `ctx.ui.registerExpressionPreset(...)` 注册后断言组件响应式渲染与点击结果，注销后断言按钮消失。

## 与 React 版的差异 / 已知限制

- 样式规范字段支持表、校验逻辑与界面颗粒度按 React 版对齐：设置弹窗（含 `font-faces` / `sky` / projection / `maputnik:renderer`）、源类型编辑器（TileJSON / Tile URLs / PMTiles / GeoJSON / Image / Video、Feature ID 字段、Line metrics）、打开/导出弹窗（File System Access 句柄复用、URL 校验、拖拽）、多弹窗、URL 状态哈希、撤销/重做 diff 信息等均已实现。添加图层弹窗只列出当前 style-spec 支持的图层类型（不显示 `sky`），除 `background` 外都必须选择兼容的数据源，仅 source-backed 类型显示 `source-layer`；过滤器可视化编辑器保留旧式 `has` / `!has` 过滤器；新建数据源切换类型时只在同类模式间复用字段（`tilejson_*` 的 url、`tile_*` 的 tiles / 缩放 / scheme / tileSize、`geojson_json` 的 cluster），不把 url 与 tiles 混入同一 source。
- **OpenLayers 实验渲染器已接入**：选择 `metadata["maputnik:renderer"] = "ol"` 后，`ctx.map` 自动切换到 `OpenLayersBackend`（`ol` + `ol-mapbox-style`），支持样式应用、查询/投影/点击/悬停、相机命令、`.maputnik-ol-zoom` 缩放文本、调试弹窗 `debugToolbox` 开关及 `.maputnik-ol-debug` 浮层；此时检查器选项禁用并回到普通视图，切换回 `mlgljs` 会重新挂载 MapLibre 后端。OpenLayers 自身不支持 pitch（保持 0），也不提供 MapLibre 的瓦片/碰撞框等调试开关（与 React 版一致）。
- **Mapbox GL JS 渲染器与引擎版本**：选择 `metadata["maputnik:renderer"] = "mapboxgl"` 后由 `ctx.map` 按 `maputnik:renderer_version`（默认 `3`）选择 npm `mapbox-gl/esm` v3、本地 1.13.3 优化 fork 或本地 1.13.3 WebGL2 fork；样式设置弹窗的「渲染器版本」下拉列出 `Mapbox GL JS 3.37.1（npm）`、`Mapbox GL JS 1.13.3（本地 fork）` 与 `Mapbox GL JS 1.13.3 WebGL2（本地 fork）`，选择后归一化写入 `maputnik:renderer` + `maputnik:renderer_version`，内联写法 `mapboxgl@1.13` / `mapboxgl@1.13-webgl2` 也可识别。v3 强制校验访问令牌：令牌优先取样式 metadata `maputnik:mapbox_access_token`（可在「样式设置」填写），否则回退到 `VITE_MAPBOX_ACCESS_TOKEN`；没有令牌时预览区显示本地化指引并且不创建空地图，填写令牌或切换到 1.13 引擎后自动重新挂载。1.13 fork 无需令牌，通过 `<script>` 加载 `engines/mapbox-gl-1.13/mapbox-gl.js` 或 `engines/mapbox-gl-1.13-webgl2/mapbox-gl.js` 并动态挂载/移除对应 CSS；WebGL2 fork 默认传入 `useWebGL2: true`，两个 fork 可互相切换且在浏览器中分别验证 WebGL2 / WebGL1 上下文；支持样式同步、相机/导航/缩放控件、调试选项、事件、要素查询/投影与检查器模式，以及切回 MapLibre / OpenLayers。PMTiles 支持已覆盖全部渲染器与引擎：MapLibre 通过 `addProtocol("pmtiles")` 使用 `pmtiles://` 协议（原始 `.pmtiles` URL 自动归一化）；Mapbox GL JS v3 保留原始 `.pmtiles` URL，由内置 PMTiles tile provider（从 Mapbox CDN 加载 `mapbox-gl-pmtiles-provider`）读取归档；Mapbox GL JS 1.13 与 1.13-webgl2 本地 fork 在创建地图前用 `Style.getSourceType/setSourceType` 包装内置 `vector` 源，主线程经 `pmtiles` 库读取归档 TileJSON 与瓦片字节，同时以 `params.data` 与 Blob URL 回退适配两个 fork 不同的 worker 预加载能力，不直连 `.pmtiles/{z}/{x}/{y}`；OpenLayers 通过 `ol-mapbox-style` 的 `transformRequest` 为 `Source`/`Tiles` 返回合成 `Response`。源目录与源编辑器同时识别 `pmtiles://` 与原始 `.pmtiles` URL；`mapbox://` 资源由 Mapbox GL JS 使用访问令牌直接加载。
- **多语言**：语言选择器与语言列表已对齐 React 版（当前两边都内置简体中文 `zh`，词典完整复用 React `translation.json` 的全部 key 并补充 Vue 新增文案）；后续新增语言只需在 `supportedLanguages` 与 `locales` 中登记即可。
- 组件 `data-wd-key`：React 版用于工具栏、弹窗、跳过链接、图层列表/编辑器头部、min/max zoom 与 comment、sources 新源表单、global-state、open URL/file、modal 关闭按钮、地图容器与要素弹窗的键名已全部对齐（`nav:*`、`modal:*`、`layer-list.header`、`layer-editor.header`、`layer-list-item:<id>[:name|:copy|:delete|:toggle-visibility]`、`layer-list-group:<prefix>-<startIndex>`、`layer-editor-group:<title>`、`layer-editor.layer-id[.input]` / `layer-editor.layer-type[.select]` / `layer-editor.layer-source` / `layer-source-layer`、`modal:settings.sprite` / `modal:settings.font-faces` / `source-promote-id-mapping`（React 同款字段块包装）、`skip-target-layer-editor`、`menu-*`、`add-layer.layer-id[.input]` / `add-layer.layer-type[.select]` / `add-layer.layer-source-block` / `layer-source-layer`、`min-zoom` / `max-zoom` / `layer-comment` / `global-state-*`、`feature-layer-popup` / `feature-property-popup` 等）；Vue 额外保留的便捷入口（演示/空白/导入/下载 JSON、撤销/重做按钮）与图层列表行内快速添加栏仍使用 `toolbar-*` / `layer-type-select` / `layer-add` 键名。
- 各 workspace 包以源码形式直出（`main/types/exports` 指向 `./src/index.ts`），由下游的 Vite / vitest / vue-tsc 直接消费，没有单独的构建产物；这是为了在 monorepo 内获得改代码即热更新的开发体验。
- `localStorage` 样式存储键与 React 版不同（`maputnik:vue:latest_style`），两者互不影响。
- 组件样式统一使用 `mut-` 前缀（`@maputnik/vue-ui/style.css`），不会与 React 版的 SCSS 冲突。

## 如何扩展

**新增一个面板插件：**

```ts
import type { Plugin } from "cordis";
import MyPanel from "../components/MyPanel.vue";

export const myPanelPlugin: Plugin.Object = {
  name: "my-panel",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "my-panel",
      area: "right",
      title: "我的面板",
      order: 40,
      component: MyPanel,
    }));
  },
};
```

**新增一个图层编辑器扩展分组：**

```ts
ctx.ui.registerEditorGroup({
  id: "ext-info",
  title: "扩展信息",
  order: 100,
  when: layer => layer.type === "fill",
  component: MyExtGroup,
  props: layer => ({ layerId: layer.id }),
});
```

**新增一个地图交互插件：**

```ts
import type { Plugin } from "cordis";

export const mapClickSelectPlugin: Plugin.Object = {
  name: "map-click-select",
  inject: ["map", "style"],
  apply(ctx) {
    ctx.on("map/click", (event) => {
      const top = event.features[0];
      if (top) ctx.style.selectLayerById(top.layerId);
    });
  },
};
```

**新增一个表达式预设：**

```ts
ctx.ui.registerExpressionPreset({
  id: "zoom-ramp",
  title: "随缩放渐变",
  build: fieldSpec => ["interpolate", ["linear"], ["zoom"], 10, fieldSpec.default, 16, "#ffffff"],
});
```