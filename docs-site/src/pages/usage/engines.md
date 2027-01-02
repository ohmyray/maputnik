---
title: "渲染器与引擎版本"
description: "MapLibre、Mapbox GL JS v3 / 1.13 / 1.13-webgl2 与 OpenLayers 渲染器选择、令牌、PMTiles 与调试。"
---

# 渲染器与引擎版本

Vue 版的地图预览不绑定单一引擎。样式的 `metadata` 决定渲染器家族与引擎版本，`@maputnik/map` 的 `MapService` 负责按需加载、挂载、切换与清理各个后端。

## 选择渲染器与引擎版本

在 **样式设置** 弹窗（工具栏 `nav:settings`）中修改：

| metadata 字段 | 可选值 | 说明 |
| --- | --- | --- |
| `maputnik:renderer` | `mlgljs`（默认）、`mapboxgl`、`ol` | 渲染器家族 |
| `maputnik:renderer_version` | Mapbox GL JS：`3`（默认）、`1.13`、`1.13-webgl2` | 仅在 `mapboxgl` 下生效 |
| `maputnik:mapbox_access_token` | 字符串 | Mapbox GL JS v3 访问令牌 |

也支持内联写法：`maputnik:renderer` 写成 `mapboxgl@1.13` 或 `mapboxgl-1.13-webgl2`，解析优先级为：

```text
maputnik:renderer 内联版本后缀
  > metadata["maputnik:renderer_version"]
  > MapService 配置 rendererVersion（VITE_RENDERER_VERSION）
  > 渲染器默认版本
```

## 内置引擎目录

`@maputnik/core` 的 `MAP_ENGINE_CATALOG` 定义所有内置引擎（升级依赖时需同步更新本表）：

| 引擎 id | 渲染器家族 | `renderer_version` | 实际运行时版本 | 需要 Mapbox 令牌 |
| --- | --- | --- | --- | --- |
| `mlgljs` | `mlgljs` | `6` | MapLibre GL JS 6.23.1 | 否 |
| `mapboxgl` | `mapboxgl` | `3` | Mapbox GL JS 3.37.1（npm） | **是** |
| `mapboxgl-1.13` | `mapboxgl` | `1.13` | Mapbox GL JS 1.13.3（本地优化 fork） | 否 |
| `mapboxgl-1.13-webgl2` | `mapboxgl` | `1.13-webgl2` | Mapbox GL JS 1.13.3 WebGL2（本地 fork） | 否 |
| `ol` | `ol` | `10` | OpenLayers 10.11.0（实验） | 否 |

版本归一化规则（`normalizeEngineVersion`）：

- Mapbox 1.x 系列 `1` / `1.13` / `1.13.2` / `1.13.3` 统一归一化为 `1.13`。
- `1.13-webgl2` / `1.13.3-webgl2` / `webgl2` / `1.13-webgl-2` 归一化为 `1.13-webgl2`。
- `3` / `3.x` 归一化为 `3`；无法识别的值回退到对应渲染器默认版本（Mapbox 为 `3`，MapLibre 为 `6`，OpenLayers 为 `10`）。

## 各引擎要点

### MapLibre GL JS（默认）

- 默认 `hash: true`、`localIdeographFontFamily: false`，`transformRequest` 会把站内 `/` 相对路径补全为同源绝对地址；可通过 `MapService` 的 `mapOptions` 覆盖。`MapServiceConfig.controlLocale` 会与 `mapOptions.locale` 合并且后者优先，使画布 `aria-label`、缩放/指北针按钮与版权按钮的 `title`/`aria-label` 中文化。
- 使用 `pmtiles` 协议加载 PMTiles：通过 `addProtocol("pmtiles")` 注册协议处理器，原始 `.pmtiles` URL 会自动归一化为 `pmtiles://`。
- 缩放控件键名为 `maplibre:ctrl-zoom`。
- debug 选项：瓦片边界、碰撞框、overdraw、maxZoom。

### Mapbox GL JS v3（npm）

- 延迟加载 `mapbox-gl/esm`；测试或定制场景可通过 `MapServiceConfig.loadMapboxGl` 注入加载器。
- 令牌优先取 `metadata["maputnik:mapbox_access_token"]`，其次 `MapServiceConfig.mapboxAccessToken`（应用通过 `VITE_MAPBOX_ACCESS_TOKEN` 传入）。
- 缺少令牌时**不会创建空地图**：`MapService` 派发 `map/error` / `map/view`，错误标记为 `MAPBOX_ACCESS_TOKEN_REQUIRED`（`MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR`）；预览区显示本地化指引。填写令牌、切换渲染器或切到无需令牌的 1.13 引擎后会自动重新挂载。
- 加载样式前会把 style-spec 的 `projection.type` 转成 Mapbox v3 规范的 `projection.name`（不支持的类型直接省略），不修改原始样式。
- PMTiles：保留原始 `.pmtiles` URL，由 Mapbox 内置 PMTiles tile provider（从 Mapbox CDN 加载 `mapbox-gl-pmtiles-provider`）读取归档。
- `mapbox://` 资源由 Mapbox GL JS 使用访问令牌直接加载。
- `controlLocale` 合并进 `mapOptions.locale`，画布标题、缩放/指北针按钮、版权按钮与 Logo 链接的无障碍名称均中文化。

### Mapbox GL JS 1.13 本地 fork

- 无需访问令牌，通过 `<script>` 串行懒加载 UMD 构建并快照 `window.mapboxgl` 运行时；不同构建分别缓存，避免全局 `window.mapboxgl` 串包。加载失败会清理缓存与脚本并保留容器与目标引擎状态，切回其他引擎后可恢复挂载。
- 默认脚本地址：`engines/mapbox-gl-1.13/mapbox-gl.js`；默认样式：`engines/mapbox-gl-1.13/mapbox-gl.css`。
- 激活期间动态挂载带 `data-maputnik-engine="mapboxgl-1.13"` 的 `<link>`，切换版本或 `detach` 时移除。
- 加载后会省略样式根级 `projection`（v1.13 不支持）。
- 支持 `locale` 选项；`MapService` 会把 fork 硬编码的画布 `aria-label="Map"` 改写为 `Map.Title` 的本地化文案（中文「地图」），缩放/指北针/版权按钮与 Logo 链接同样中文化。
- 可通过 `MapServiceConfig.mapboxGlEngines["mapboxgl-1.13"]` 覆盖 `scriptUrl`、`cssUrl`、`loader` 与 `mapOptions`；应用分别暴露 `VITE_MAPBOXGL_113_URL`、`VITE_MAPBOXGL_113_CSS_URL`。
- PMTiles：创建地图前用 `Style.getSourceType/setSourceType` 包装内置 `vector` 源，主线程经 `pmtiles` 库读取 TileJSON 与瓦片字节，同时以 `params.data` 与 Blob URL 回退适配 fork 的 worker 预加载能力。
- 缩放控件键名为 `mapboxgl:ctrl-zoom`。

### Mapbox GL JS 1.13 WebGL2 fork

- 与 1.13 fork 的加载方式相同，默认资源前缀为 `engines/mapbox-gl-1.13-webgl2/*`。
- 默认向 `Map` 传入 `{ useWebGL2: true }`，WebGL2 不可用时 fork 内部回退 WebGL1；可通过 `mapboxGlEngines["mapboxgl-1.13-webgl2"].mapOptions` 覆盖或扩展。
- 应用分别暴露 `VITE_MAPBOXGL_113_WEBGL2_URL`、`VITE_MAPBOXGL_113_WEBGL2_CSS_URL`。
- 其他行为（省略 projection、PMTiles 包装、控件键名、调试选项）与 1.13 fork 相同。

### OpenLayers（实验）

- 通过 `ol-mapbox-style` 的 `apply` 重建图层；按 React 版节流 200ms 并串行应用样式，避免竞态。
- 使用 `transformRequest` 为 `Source` / `Tiles` 返回合成 `Response`，使 PMTiles 也能在 OpenLayers 后端加载。
- 相机方法中 `setPitch` 为 no-op（OpenLayers 视图不支持 pitch，保持 0）；不挂载 MapLibre 式缩放/导航按钮，`addZoomControl` / `addNavigationControl` 只同步 `.maputnik-ol-zoom` 覆盖层的缩放标签；缩放、旋转与版权按钮由 OpenLayers 默认控件提供，`controlLocale` 会把它们的 `title`/`aria-label` 改写为「放大」「缩小」「重置旋转」「切换版权信息」。
- 使用与 React 版一致的 `.maputnik-ol-zoom` 缩放文本浮层（中文「缩放：13.00」）与 `.maputnik-ol-debug` 调试浮层（`debugToolbox` 标签中文化为「光标：」「中心：」「旋转：」）。
- 键盘导航由 `openlayers-keyboard.ts` 统一接管：地图容器设置 `tabindex="0"` 并可被 `m` 聚焦，`+`/`-`（含 `Shift` 双步长）缩放、方向键 100px 平移、`Shift+左右方向键` 旋转 ±15°；OpenLayers 默认键盘交互以 `defaults({ keyboard: false })` 关闭避免双触发；二维视图不支持 `Shift+上下` 俯仰，快捷键帮助弹窗同步隐藏俯仰项并显示说明。
- 检查器模式在 OpenLayers 下禁用，并自动回到普通地图视图。

## 数据源访问令牌（OpenMapTiles / MapTiler、Thunderforest、Stadia、LocationIQ）

除 Mapbox GL JS 专属的 `maputnik:mapbox_access_token` 外，样式 `metadata` 还支持四个数据源访问令牌，作用于**所有渲染器与引擎版本**：

| metadata 字段 | 注入方式 |
| --- | --- |
| `maputnik:openmaptiles_access_token` | 替换 `*.tilehosting.com` / `*.maptiler.com` / `api.maptiler.com` 的 glyphs、sprite 与 source URL 中的 `{key}`（无 metadata 时回退 `tokens.openmaptiles`） |
| `maputnik:thunderforest_access_token` | 替换 `*.thunderforest.com`（含 `thunderforest_transport` / `thunderforest_outdoors` 源名）URL 中的 `{key}`（回退 `tokens.thunderforest`） |
| `maputnik:locationiq_access_token` | 替换 `*.locationiq.com` URL 中的 `{key}`（回退 `tokens.locationiq`） |
| `maputnik:stadia_access_token` | 给 `*.stadiamaps.com` 数据源 URL 追加 `api_key=<token>` 查询参数（URL 已有查询串时用 `&`，已有 `api_key` 时替换其值；重复解析保持幂等） |

- `StyleService` 在提交样式时解析 `{key}` 占位符；`MapService` 在把样式交给 `getPreviewStyle()` / `getActiveStyle()` 对应的渲染器之前再对样式副本统一执行 `replaceAccessTokens(..., { allowFallback: true })`，因此 Stadia 的 `api_key` 会出现在地图请求中，同时不修改 `ctx.style` 与本地存储里的原始 URL。
- `fetchSourceCatalog()` 抓取矢量源 TileJSON 时使用相同的令牌解析（包括 Stadia 的 `api_key`），让 `source-layer` 与字段补全在受保护数据源上也能加载；解析只作用于请求 URL，不写回样式。
- 在 **样式设置** 或 **保存样式** 弹窗修改令牌后，地图预览与源目录会随 `style/changed` 自动刷新；导出 JSON / HTML 时 `serializeExportStyle()` 会把令牌写回 URL 并移除 `metadata` 中的四个令牌字段。
- 四个字段在样式设置与导出弹窗中按 2×2 排布；React 版同款的 Thunderforest / LocationIQ / Stadia 请求行为在浏览器回归中验证（Stadia `?api_key=`、Thunderforest `apikey=`、LocationIQ `key=`）。

## 本地 fork 资源的构建与提供

`apps/vue/vite.config.ts` 的 `mapboxGl113AssetsPlugin` 负责在开发、预览与生产构建中提供两套 fork 资源：

| 资源路由 | 默认源目录 | 覆盖环境变量 |
| --- | --- | --- |
| `engines/mapbox-gl-1.13/mapbox-gl.js` / `.css` | 仓库同级 `mapboxgl1.13/dist` | `MAPUTNIK_MAPBOXGL_1_13_DIR` |
| `engines/mapbox-gl-1.13-webgl2/mapbox-gl.js` / `.css` | 仓库同级 `mapbox-gl-js/dist` | `MAPUTNIK_MAPBOXGL_WEBGL2_DIR` |

- 开发与预览时通过中间件读取 `dist` 文件，带 `Cache-Control: no-cache`。
- 生产构建时写入 `apps/vue/dist/engines/...`。
- 目录缺失时：构建给出警告并继续输出其他资源；开发服务器对应 URL 返回 500 与明确的「asset not found」提示。
- 修改了 fork 源码后，需要先在对应 fork 仓库重新构建 `dist`，再构建 Vue 应用。

## PMTiles 支持总览

| 引擎 | 加载机制 |
| --- | --- |
| MapLibre GL JS | 原生 `addProtocol("pmtiles")`，`.pmtiles` 自动归一化为 `pmtiles://` |
| Mapbox GL JS v3 | 保留原始 `.pmtiles` URL，使用内置 PMTiles tile provider |
| Mapbox GL JS 1.13 / 1.13-webgl2 | 包装内置 `vector` 源，主线程读取归档并喂给 worker |
| OpenLayers | `transformRequest` 返回合成 `Response` 交给 `ol-mapbox-style` |

源目录抓取与源编辑器同时识别 `pmtiles://` 与原始 `.pmtiles` URL。

## 调试选项

通过 `ctx.map.setDebugOptions(options)` 或调试弹窗（快捷键 `!`，键名 `modal:debug`）修改：

| 选项 | MapLibre / Mapbox | OpenLayers |
| --- | --- | --- |
| `showTileBoundaries` | ✅ 瓦片边界 | — |
| `showCollisionBoxes` | ✅ 碰撞框 | — |
| `showOverdrawInspector` | ✅ overdraw 检查 | — |
| `maxZoom` | ✅ 最大缩放 | — |
| `debugToolbox` | — | ✅ `.maputnik-ol-debug` 浮层（cursor / center / rotation） |

调试弹窗根据当前渲染器切换字段（`modal:debug.debugToolbox` / `modal:debug.max-zoom` / `modal:debug.osm` 等）；当前引擎上下文由 `ctx.map.renderer` / `ctx.map.engine` 提供。

## 运行时目录探测

无论使用哪个 GL 后端，`MapService` 都会监听地图 `data` 事件（`dataType === "source"` 且带 `tile`），从 MapLibre `style.tileManagers` 或 Mapbox `style.sourceCaches` 的 `_source.vectorLayerIds` 读取 vector layers，并按 `sourceAnalysisThrottleMs`（默认 5000ms）节流调用 `querySourceFeatures` 汇总字段名。结果变化时派发 `map/vectorlayers`；应用通过 `layerWatcherPlugin` 把它合并进 `ctx.style.sourceCatalog`，用于 `source-layer` 下拉与过滤器字段补全。

## 切换引擎时会发生什么

1. 样式的 `maputnik:renderer` 或 `maputnik:renderer_version` 变化触发 `style/changed`。
2. `MapService` 重新解析 `engine`；若与当前挂载引擎不同，则卸载旧后端（移除控件、监听、engine 专属 `<link>`），按新引擎创建并挂载到同一容器。
3. 新后端就绪后应用当前 `getActiveStyle()`（`dirtyStyle` 或空样式补背景），派发 `map/ready` 与 `map/view`。
4. 视图模式回到普通地图（`map`）；运行时源目录在源定义变化或 `detach` 时清空并重新探测。

更多内部实现见 [地图服务层设计](/design/map-layer/) 与 [@maputnik/map](/api/map/)。
