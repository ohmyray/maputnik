---
title: "@maputnik/vue-app"
description: "应用装配入口、环境变量、App.vue 状态、MapPreview、工具栏布局与示例插件。"
---

# @maputnik/vue-app

`@maputnik/vue-app`（目录 `apps/vue`）是可运行的 Vue 编辑器应用，也是唯一同时装配 `ctx.style`、`ctx.spec`、`ctx.map`、`ctx.ui` 的组合根。它不被其他 workspace 包作为库导入，主要负责应用外壳、工具栏、地图预览面板、响应式布局与演示样式。

## 目录结构

```text
apps/vue/
├── index.html
├── vite.config.ts               Vite 配置 + mapboxGl113AssetsPlugin
├── vitest.config.ts
├── tsconfig.json
└── src/
    ├── main.ts                  启动装配入口
    ├── App.vue                  应用外壳（布局、弹窗、快捷键、URL 同步）
    ├── env.d.ts                 ImportMetaEnv 类型
    ├── styles.css               应用级样式（mut-app 布局/分栏/底部消息面板）
    ├── demo-style.ts            createDemoStyle / createBlankStyle
    ├── map-view.ts              ModalName / MapViewMode / MAP_VIEW_OPTIONS / focusMapSurface
    ├── toolbar.ts               ToolbarItem 类型
    ├── toolbar-layout.ts        calculateVisibleToolbarCount
    ├── maplibre-init.ts         显式注册 MapLibre worker
    ├── assets/maputnik-logo.svg
    ├── components/
    │   ├── AppToolbar.vue       工具栏（品牌、撤销/重做、nav:*、视图、语言、溢出）
    │   ├── ToolbarItem.vue      单个工具栏项渲染
    │   └── MapPreview.vue       地图预览面板（仅通过 ctx.map 操作地图）
    ├── composables/
    │   ├── useMapState.ts       ctx.map 状态桥接
    │   └── useSidebarLayout.ts  三栏宽度拖拽/键盘/持久化
    └── plugins/
        ├── map-preview.ts       注册 MapPreview 到 right 面板
        └── expression-presets.ts 示例表达式预设
```

## 启动入口 `main.ts`

`bootstrap()` 的执行步骤：

1. 把 `Buffer` 挂到 `window`（style-spec 浏览器内校验需要）。
2. 创建 `LocalStorageStyleStore`，确定初始样式：
   - 地址栏 `?style=<url>` 会被读取并立即移出查询参数；用户确认时调用 `loadStyleUrl(url)`（失败返回安全空样式，不会回退演示样式）；
   - 否则（无 URL 或取消确认）调用 `store.getLatestStyle()`，若 `layers.length > 0` 则恢复本地样式；
   - 本地样式为空或恢复失败时保持 `createDemoStyle()`。
3. 创建 `new Context()` 并注册：
   ```ts
   ctx.plugin(SpecService);
   ctx.plugin(StyleService, { initialStyle, store });
   ctx.plugin(sourceCatalogPlugin);
   ctx.plugin(assetCatalogPlugin);
   ctx.plugin(MapService, { ... });
   ctx.plugin(UiService);
   ctx.plugin(layerListPlugin);
   ctx.plugin(layerEditorPlugin);
   ctx.plugin(mapPreviewPlugin);
   ctx.plugin(layerWatcherPlugin);
   ctx.plugin(expressionPresetsPlugin);
   await ctx.start();
   ```
4. 创建 Vue 应用并通过 `vueCordisPlugin` 注入 `ctx`，挂载到 `#app`。

同时入口引入以下 CSS：`maplibre-gl/dist/maplibre-gl.css`、`mapbox-gl/dist/mapbox-gl.css`、`ol/ol.css`、`@maputnik/vue-ui/style.css`、`./styles.css`。

### 环境变量

`src/env.d.ts` 声明：

| 变量 | 用途 |
| --- | --- |
| `VITE_MAPBOX_ACCESS_TOKEN` | `MapService.mapboxAccessToken` 回退值 |
| `VITE_RENDERER_VERSION` | `MapService.rendererVersion` 回退值 |
| `VITE_MAPBOXGL_113_URL` | 1.13 fork 脚本 URL 覆盖 |
| `VITE_MAPBOXGL_113_CSS_URL` | 1.13 fork CSS URL 覆盖 |
| `VITE_MAPBOXGL_113_WEBGL2_URL` | 1.13 WebGL2 fork 脚本 URL 覆盖 |
| `VITE_MAPBOXGL_113_WEBGL2_CSS_URL` | 1.13 WebGL2 fork CSS URL 覆盖 |

`vite.config.ts` 另外读取构建期的 `MAPUTNIK_MAPBOXGL_1_13_DIR` 与 `MAPUTNIK_MAPBOXGL_WEBGL2_DIR`（Node 环境变量，不暴露给客户端）。

## Vite 配置与引擎资源插件

`apps/vue/vite.config.ts`：

- `base: "./"`，端口 `8890`，`build.sourcemap: true`。
- `optimizeDeps.exclude` 排除 `maplibre-gl/dist/maplibre-gl-worker.mjs`，由 `maplibre-init.ts` 显式注册 worker。
- `mapboxGl113AssetsPlugin()`：
  - 资源集合：`engines/mapbox-gl-1.13/mapbox-gl.{js,css}`（默认同级 `mapboxgl1.13/dist`）与 `engines/mapbox-gl-1.13-webgl2/mapbox-gl.{js,css}`（默认同级 `mapbox-gl-js/dist`）。
  - `configureServer` / `configurePreviewServer`：中间件响应资源请求，缺失时返回 500 文本提示。
  - `buildStart`：目录缺失时 `this.warn(...)`。
  - `generateBundle`：通过 `emitFile` 写入生产产物。

## 应用外壳 `App.vue`

`App.vue` 只负责外壳与装配，不包含业务面板实现：

- 通过 `ctx.ui.panelsIn("left" / "center" / "right")` 动态渲染面板组件（右侧地图区域单独保留用于地图预览尺寸约束）。
- 三栏宽度来自 `useSidebarLayout()`，带拖拽手柄与键盘可达性。
- 顶部 `<AppToolbar>` 打开/切换弹窗、切换地图视图。
- 挂载全部弹窗组件（`ModalSettings`、`ModalSources`、`ModalOpen`、`ModalExport`、`ModalAddLayer`、`ModalGlobalState`、`ModalShortcuts`、`ModalDebug`、`ModalCodeEditor`），维护 `openModals: ModalName[]`，支持同时打开多个。
- 底部消息面板：`errors`（来自 `useStyleState`）与 `infos`（来自 `style/infos` 事件），仅在非空时显示；点击错误消息调用 `ctx.style.selectLayer`。
- 快捷键：`Cmd/Ctrl+Z`、`Cmd/Ctrl+Shift+Z`、`Ctrl+Y`、`Escape`、`?`、`o`、`e`、`d`、`s`、`g`、`i`、`m`、`!`；`ModalShortcuts` 接收 `renderer` prop，OpenLayers 下隐藏俯仰快捷键并显示二维渲染器说明；输入控件/CodeMirror 聚焦时不触发单键快捷键（快捷键帮助弹窗打开期间除外）。
- URL 同步：`syncUrl()` 写入 `modal` / `view` / `layer=<hashStyle>~<index>`；启动时 `restoreFromUrl()` 恢复并校验哈希与索引。
- 渲染器切换时若当前不在 `map` 视图则回到 `map`。

### 视图模式与弹窗类型

`src/map-view.ts` 导出：

```ts
export type ModalName =
  | "settings" | "sources" | "open" | "export" | "addLayer"
  | "globalState" | "shortcuts" | "debug" | "codeEditor";

export type MapViewMode =
  | "map" | "inspect"
  | "filter-achromatopsia" | "filter-deuteranopia"
  | "filter-protanopia" | "filter-tritanopia";

export const MAP_VIEW_OPTIONS: Array<{
  id: MapViewMode;
  group: "general" | "color-accessibility";
  labelKey: string;
}>;

export function isMapViewMode(value: string | null): value is MapViewMode;
export function filterNameForView(view: MapViewMode): string | null;
export function focusMapSurface(): void;
```

`focusMapSurface()` 依次聚焦当前渲染器的地图交互面（`.maplibregl-canvas` / `.mapboxgl-canvas` / `.mut-map-preview__canvas` / `.ol-viewport`），若该元素仍不可聚焦（聚焦后 `document.activeElement` 仍不是它），则回退聚焦 `#skip-target-map`（地图面板容器带 `tabindex="-1"`）。OpenLayers 后端会为 `.mut-map-preview__canvas` 设置 `tabindex="0"`，因此 `m` 与跳过链接可直接聚焦它并使用地图键盘快捷键。工具栏跳过链接 `layer-list` / `layer-editor` / `map-view` 与 `m` 聚焦地图快捷键都走该函数。

`App.vue` 给根元素加 `mut-app--view-filter-<name>` 类实现色觉滤镜，并通过 `data-map-view` 暴露当前视图。

## 工具栏 `AppToolbar.vue`

- 品牌 logo、版本号、键盘跳转链接（`root:skip:layer-list` / `layer-editor` / `map-view`）。
- 撤销/重做按钮（`toolbar-undo` / `toolbar-redo`）。
- `nav:*` 核心入口按 React 优先级排列：`nav:open`、`nav:export`、`nav:code-editor`、`nav:sources`、`nav:settings`、`nav:global-state`、`nav:inspect`、`nav:language`、`nav:maplibre-settings`、`nav:help`。
- 地图视图下拉（`maputnik-select`）与语言下拉（`maputnik-lang-select`）。
- Vue 版附加入口（载入演示样式、新建空白样式、导入/导出 JSON 等）排在核心入口之后。
- 响应式溢出：`calculateVisibleToolbarCount(...)` 根据容器宽度、各项宽度与优先级计算可见项数量，并为 `nav:menu` 预留位置；溢出项渲染到 `nav:menu-dropdown`。
- 调试设置入口 `nav:maplibre-settings` 的 label/title 通过 `mapSettingsTitleKey(renderer)` 随渲染器显示「MapLibre 设置 / Mapbox 设置 / OpenLayers 设置」，`renderer` 由 `rendererFromMetadata(state.style.metadata)` 归一化（`mapboxgl@1.13` 等内联写法同样识别为 Mapbox）。
- `toolbar-file-input` 隐藏文件输入、`toolbar-toast` 反馈提示。

`src/toolbar.ts`：

```ts
export type ToolbarItemKind = "action" | "link" | "view" | "language";

export interface ToolbarItem {
  id: string;
  kind: ToolbarItemKind;
  wdKey: string;
  label?: string;
  title?: string;
  href?: string;
  run?: () => void;
}
```

`src/toolbar-layout.ts`：

```ts
export function calculateVisibleToolbarCount(
  itemWidths: readonly number[],
  availableWidth: number,
  menuButtonWidth: number,
): number;
```

`itemWidths` 按工具栏优先级从高到低排列。总宽能放下时返回全部条目数；放不下时先从可用宽度中扣除 `menuButtonWidth` 作为溢出按钮预算，再依次累计可完整容纳的条目直到第一个放不下的条目（不会跳过它去显示更低优先级项）。空列表、非正可用宽度或所有宽度均未测得（`<= 0`）时直接返回全部条目数。测试见 `toolbar-layout.test.ts`。

## 地图预览 `MapPreview.vue`

- 根节点 `data-wd-key="map-preview-panel"`，内部 `maplibre:map` / `maplibre:container` 对应 React 键名。
- `onMounted` 调用 `ctx.map.attach(container)`，`onBeforeUnmount` 调用 `ctx.map.detach()`；不再直接导入或操作任何地图引擎实例。
- 通过 `useMapState(ctx)` 获取 `zoom`、`center`、`error`、`ready`、`mode` 等响应式状态，渲染缩放/坐标读数、检查器徽标 `map-inspect-badge` 与错误提示（如 Mapbox 缺令牌指引）。错误条通过 `formatMapErrorText(mapError, t)` 把 MapLibre `AJAXError: <statusText> (<status>): <url>` 与 Mapbox `Failed to fetch` 折算为中文（网络失败、401/403、404、429、5xx 与其他状态），保留状态码与 URL 并原样返回未知错误，同时 `ctx.map.error` 仍保存引擎原始错误字符串。
- 搜索表单：`map-search-input`、`map-search-submit`、`map-search-results`、`map-search-result:<index>`、`map-search-status`，调用 `ctx.map.search` 与 `ctx.map.flyToSearchResult`。每个搜索请求带递增请求号，只有最新请求能写入结果/错误并结束加载态；清空搜索或选择结果会取消在途请求并重置加载态，迟到响应不会复活旧结果；手动改写查询词（非空且不同于原有结果）会立即收起旧结果/错误并取消在途请求，之后回车按新词搜索而不是选择旧结果。
- 搜索无障碍与键盘：输入框为 `role="combobox"`（`aria-autocomplete="list"`、`aria-controls="map-search-results-list"`、`aria-expanded`、`aria-activedescendant`），结果列表为 `role="listbox"`，每项为带地图定位图标的 `role="option"`；结果加载后默认激活首项，`ArrowDown`/`ArrowUp` 循环移动活跃项并滚动到可见位置，`Enter` 选择当前活跃项，`Escape` 先关闭结果面板并保留查询、再次按下清空查询；手动清空输入框会立即关闭旧结果并取消在途请求；多条结果时结果面板顶部显示「找到 N 个地点」，隐藏的 `role="status" aria-live="polite"` 区域播报搜索中/结果数/错误信息。
- 窄地图面板适配：地图预览是名为 `map-preview` 的尺寸容器（`container-type: inline-size`）。宽度不超过 420px 时搜索框自动移到底部并抬高至 `bottom: 40px`（结果面板向上展开、错误条 `bottom: 82px` 位于搜索栏上方），避开 Mapbox 左下角 Logo 与底部版权控件；HUD 限制宽度预留右上角控件空间；不超过 320px 时隐藏标题胶囊只保留缩放读数，从而在最小 200px 地图宽度下不与右上角缩放/导航控件、底部 Logo/版权或错误条互相遮挡。
- 监听 `map/click`、`map/hover` 等事件显示要素弹窗：`feature-layer-popup`、`feature-property-popup`、`map-popup-layer:<layerId>`。弹窗定位由 `src/map-popup.ts` 的纯函数 `positionMapPopup(anchor, popupSize, viewportSize)` 计算：默认在锚点右下侧留 12px 间隙，越界时翻转到左侧/上方或钳制到 4px 边距内；`MapPreview` 通过 `ResizeObserver` 跟踪弹窗与地图容器尺寸变化，并在 `map/view` 时调用 `ctx.map.project(lngLat)` 让弹窗跟随地图平移/缩放后的要素位置，锚点投影移出地图可视区域时关闭弹窗。
- 右键菜单等交互可在源码中查看完整事件绑定。

## 地图错误文案 `src/map-error.ts`

```ts
export function formatMapErrorText(
  message: string | null | undefined,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string;
```

纯函数，把常见瓦片/样式加载错误折算为中文：`AJAXError: Failed to fetch (0): <url>` → `网络请求失败：<url>`；401/403 → `无权访问资源（HTTP <status>）：<url>`；404 → `资源不存在（HTTP <status>）：<url>`；429 → `请求过于频繁（HTTP <status>）：<url>`；5xx → `服务器错误（HTTP <status>）：<url>`；其他 `AJAXError` → `资源加载失败（HTTP <status>）：<url>`；Mapbox 1.13 裸 `Failed to fetch` → `网络请求失败`，Mapbox v3 `Failed to fetch <url>` → `网络请求失败：<url>`；其他文本（如 `style boom`）原样返回。对应测试见 `src/map-error.test.ts`。

## 组合式函数

### useMapState

```ts
export interface MapState {
  view: ShallowRef<MapViewState>;
  ready: ComputedRef<boolean>;
  zoom: ComputedRef<number>;
  center: ComputedRef<MapLngLat>;
  bearing: ComputedRef<number>;
  pitch: ComputedRef<number>;
  bounds: ComputedRef<MapBounds | null>;
  error: ComputedRef<string>;
  mode: ComputedRef<MapMode>;
  inspect: ComputedRef<boolean>;
  debug: ShallowRef<MapDebugOptions>;
}

export function useMapState(ctx: Context): MapState;
```

订阅 `map/view`、`map/mode`、`map/debug`，在作用域销毁时自动解绑。

### useSidebarLayout

```ts
export const DEFAULT_LIST_WIDTH = 200;
export const DEFAULT_DRAWER_WIDTH = 370;
export const MIN_LIST_WIDTH = 100;
export const MIN_DRAWER_WIDTH = 150;
export const MIN_SIDEBAR_WIDTH = 280;
export const MIN_MAP_WIDTH = 200;
export const RESIZE_HANDLE_WIDTH = 5;
export const SIDEBAR_LAYOUT_STORAGE_KEY = "maputnik:vue:sidebar-layout";

export type SidebarResizeHandle = "inner" | "sidebar";

export interface SidebarLayout {
  listWidth: ComputedRef<number>;
  drawerWidth: ComputedRef<number>;
  sidebarWidth: ComputedRef<number>;
  minSidebarWidth: ComputedRef<number>;
  maxSidebarWidth: ComputedRef<number>;
  viewportWidth: Ref<number>;
  dragging: Ref<SidebarResizeHandle | null>;
  startInnerDrag(event: PointerEvent | MouseEvent): void;
  startSidebarDrag(event: PointerEvent | MouseEvent): void;
  onInnerKeydown(event: KeyboardEvent): void;
  onSidebarKeydown(event: KeyboardEvent): void;
  resetLayout(): void;
}

export function normalizeSidebarWidths(
  listWidth: number,
  drawerWidth: number,
  viewportWidth: number,
): { listWidth: number; drawerWidth: number };
export function useSidebarLayout(): SidebarLayout;
```

`normalizeSidebarWidths` 先对列表/编辑器宽度取整并钳制到各自最小/最大值（列表 100–800、编辑器 150–1200），再确保两者之和不超过 `viewportWidth - 200 - RESIZE_HANDLE_WIDTH`（为地图最小 200px 与 5px 分隔手柄预留空间，优先削减编辑器宽度，再削减列表宽度），最后保证总侧栏至少 `MIN_SIDEBAR_WIDTH`（窄视口下以地图最小 200px 为上限）。`maxSidebarWidth` 采用同一上限，因此键盘 `End` 把侧栏拖到最大时地图面板仍完整落在视口内。宽度持久化到 `localStorage["maputnik:vue:sidebar-layout"]`，键盘步长 10px、`Shift` 大步长 50px。

## 示例插件

### mapPreviewPlugin

```ts
export const mapPreviewPlugin: Plugin.Object = {
  name: "maputnik-map-preview",
  inject: ["ui", "map"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "map-preview",
      area: "right",
      title: "地图预览",
      order: 30,
      component: MapPreview,
    }));
  },
};
```

### expressionPresetsPlugin

注册三个示例表达式预设，展示 `ctx.ui.registerExpressionPreset` 的扩展方式：

| id | 标题 | 行为 |
| --- | --- | --- |
| `zoom-ramp` | 随缩放渐变 | 数字属性生成 z10→z16 线性插值（默认值 → 默认值+1）；颜色属性从默认色过渡到白色 |
| `match-kind` | 按 kind 匹配 | 生成 `["match", ["get", "kind"], "road", "#f59e0b", "water", "#3b82f6", "park", "#22c55e", 默认色]` |
| `get-name` | 读取 name 字段 | 生成 `["get", "name"]` |

## 演示样式与空白样式

```ts
export function createDemoStyle(): StyleSpecificationWithId;
export function createBlankStyle(): StyleSpecificationWithId;
```

`createDemoStyle` 提供带多个图层与本地/演示数据源的初始样式，用于首次打开或“载入演示样式”；`createBlankStyle` 生成空图层样式用于“新建空白样式”。

## 与外部应用的集成建议

若要在其他 Vue 应用中复用编辑器能力，而不是直接运行 `apps/vue`：

1. 按 [@maputnik/cordis](/api/cordis/) 与 [@maputnik/map](/api/map/) 装配服务，注册 `UiService` 与所需面板插件；
2. 用 `vueCordisPlugin` 注入 `Context`；
3. 在布局中按 `ctx.ui.panelsIn(area)` 渲染面板，地图面板仅通过 `ctx.map` 交互；
4. 通过 `ctx.ui.registerPanel` / `registerEditorGroup` / `registerExpressionPreset` 注入自定义扩展。
