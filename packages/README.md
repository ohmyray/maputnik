# Maputnik Vue + Cordis Workspace

本目录是 Maputnik 的 **Vue 3 重写版本**（实验性），以 npm workspaces 组织，目标是把原 React 编辑器中的业务逻辑、Cordis 服务与视图组件彻底拆分，并把面板、编辑器扩展分组、表达式预设做成可插拔的 Cordis 插件。

```
packages/
├── core/      @maputnik/core     纯逻辑层（零框架依赖：无 Vue / React / Cordis）
├── cordis/    @maputnik/cordis   Cordis 服务层（ctx.style / ctx.spec / sourceCatalogPlugin）
├── map/       @maputnik/map      Cordis 地图服务层（ctx.map：封装 MapLibre 与地图交互）
└── vue-ui/    @maputnik/vue-ui   Vue 3 组件层（SFC + 组合式桥接 + ctx.ui 扩展点 + 面板插件）
apps/
└── vue/       @maputnik/vue-app  可运行的编辑器应用（装配 Cordis、工具栏、演示样式、地图预览面板）
```

依赖方向严格单向：`apps/vue → vue-ui → cordis → core`，`apps/vue → map → cordis → core`。`core` 不知道 Vue/Cordis 的存在，`vue-ui` 与 `cordis` 不知道 `maplibre-gl` 的存在；只有 `map` 包接触 MapLibre 实例，并统一通过 `ctx.map`（MapService）向应用与插件暴露地图能力。

## 分层职责

| 层 | 包 | 负责 | 不负责 |
| --- | --- | --- | --- |
| 逻辑层 | `@maputnik/core` | 样式规范查询、图层增删改/移动/复制、过滤器构建与迁移、属性形态判断与函数转换（字面量 ⇄ zoom 函数 ⇄ 数据函数 ⇄ 表达式）、样式校验与错误映射、表达式 lint、撤销历史、vector source 目录抓取、localStorage 存储 | 状态订阅、事件派发、任何 UI |
| 服务层 | `@maputnik/cordis` | 用 Cordis `Service` 持有可变状态：`ctx.style`（StyleService）、`ctx.spec`（SpecService）；统一入口 `updateStyle` / `applyStyle` 串联「校验 → dirtyStyle → 历史 → 持久化 → 事件」；`sourceCatalogPlugin` 监听 `style/changed` 抓取矢量源 `vector_layers` | DOM、Vue 组件 |
| 地图服务层 | `@maputnik/map` | Cordis `MapService`（`ctx.map`）：MapLibre 生命周期 `attach` / `detach`、`style/changed` 自动同步预览样式（dirtyStyle / 空图层补背景）、视图状态快照与 `map/*` 交互事件、相机与控件命令、要素查询与投影 | Vue 组件、样式编辑业务（全部调用 core / cordis） |
| 视图层 | `@maputnik/vue-ui` | Vue 3 SFC（表达式编辑器、属性分组、zoom/数据函数面板、过滤器编辑器、图层列表/编辑器）、`useStyleState` / `useSpecState` 把 Cordis 事件桥接为 Vue 响应式、`ctx.ui`（UiService）扩展点注册表、面板注册插件 | 具体业务变换（全部调用 `core`） |
| 应用层 | `@maputnik/vue-app` | 装配 Cordis 服务与插件（Style / Spec / Map / Ui）、三栏布局外壳、工具栏（撤销/重做/导入/导出/示例样式）、底部校验错误栏、地图预览面板（只使用 `ctx.map` 与 `useMapState`）、表达式预设示例插件 | 可复用的组件逻辑 |

## @maputnik/core

从 React 版抽出的纯函数 / 类，主要模块：

- `spec.ts`：`styleSpec`（style-spec `latest.json`）、`getFieldSpec`、`getGroupName`、`getPropertyValue`、`getLayoutGroupsForType`、`getLayerEditorGroups`、`getLayerTypes`、`getFilterOperators`、`updateRootSpec`
- `layer.ts`：`changeType`、`changeProperty`、`moveLayer`、`removeLayer`、`duplicateLayer`、`toggleLayerVisibility`、`renameLayer`、`createLayer`、`nextLayerId`、`getSourcesForLayerType`
- `field-function.ts`：`getDataType`、`getFieldFunctionType`、`getDataFunctionTypes`、`getZoomFunctionTypes`、`makeZoomFunction`、`makeDataFunction`、`makeExpression`、`makeElevationFunction`、`undoExpression`、`deleteExpression`、`canUndoExpression`、`addStop` / `deleteStop` / `setZoomStop` / `setDataStop` / `changeDataFunctionType` / `changeDataProperty` / `changeFunctionBase`
- `filter.ts`：`combiningFilter`、`checkIfSimpleFilter`、`hasNestedCombiningFilter`、`migrateFilter`、`setFilterPart`、`deleteFilterItem`、`addFilterItem`、`buildSingleFilter`
- `validate.ts`：`validateStyle`、`mapValidationErrors`、`buildDirtyStyle`（剔除非法属性，产出可交给地图预览的 dirtyStyle）、`collectLayerErrors`
- `expression-lint.ts`：`lintByType`、`lintExpression`、`lintLayer`、`lintStyle`、`getDiagnosticsFromExpressionErrors`、`formatJsonForEditor`
- `style.ts` / `revisions.ts` / `sources.ts` / `store.ts` / `helpers.ts` / `tokens.ts`

## @maputnik/cordis

### `ctx.style` — StyleService

持有 `style`、`dirtyStyle`、`errors`、`selectedLayerIndex`、`RevisionStore`、`vectorLayers`。配置：`{ initialStyle?, store? }`。

- 读取：`layers`、`selectedLayer`、`canUndo` / `canRedo`、`sourceCatalog`、`getLayerErrors(index)`
- 提交流程：`load(style, { resetHistory?, save? })`（打开/替换样式，重置历史并选中第 0 层）、`updateStyle(style, { addRevision?, save?, selectedLayerIndex? })`、`undo()` / `redo()`
- 选中：`selectLayer(index | null)`、`selectLayerById(id)`
- 图层命令：`addLayer(type, { id?, source?, sourceLayer? })`、`removeLayer(index)`、`duplicateLayer(index)`、`moveLayer({ oldIndex, newIndex })`、`toggleLayerVisibility(index)`、`renameLayer(index, id)`、`changeLayer(index, layer)`、`changeLayerType(index, type)`、`changeLayerProperty(index, group, property, value)`、`changeLayerFilter(index, filter)`
- 源目录：`setSourceCatalog(catalog)`（由 `sourceCatalogPlugin` 调用，派发 `style/sources`）

事件（`declare module "@cordisjs/core"` 扩充）：

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `style/changed` | `{ style, dirtyStyle, errors, selectedLayerIndex }` | 任意样式提交（`applyStyle`）之后 |
| `style/selection` | `number` | 选中图层索引变化 |
| `style/history` | `{ canUndo, canRedo }` | 样式提交后同步撤销/重做可用状态 |
| `style/sources` | — | vector source 的 `vector_layers` 目录更新 |
| `spec/changed` | — | 字体/图标列表变化 |

### `ctx.spec` — SpecService

`spec`（默认 style-spec latest）、`fonts`、`sprites`、`getFieldSpec(layerType, fieldName)`、`getGroupName(layerType, fieldName)`、`setFonts(list)` / `setSprites(list)`（更新 `$root.glyphs.values` / `$root.sprite.values` 并派发 `spec/changed`）。

### `sourceCatalogPlugin`

`inject: ["style"]`。监听 `style/changed`，仅当 sources 的 `[id, type, url]` 组合变化时才重新抓取 TileJSON（序号防过期响应），把 `vector_layers` 合并进 `sourceCatalog` 供 `source-layer` 下拉与过滤器字段补全使用。

## @maputnik/map

### `ctx.map` — MapService

把 MapLibre 地图封装为一个 Cordis 服务，是应用与插件操作地图的唯一入口（MapLibre 实例保持私有，不直接暴露）。配置：`{ createMap?, mapOptions?, previewBackgroundColor?, center?, zoom?, queryHoverFeatures? }`。

- **生命周期**：`attach(container)` 异步创建并挂载地图（默认 `new maplibre.Map`，`createMap` 可注入测试或替换实现）；重复 `attach` 同一容器幂等，切换容器先卸载旧地图；创建期间调用 `detach()` 会销毁迟到的实例。`detach()` 释放资源并重置 `ready / bounds / error`。
- **样式同步**：构造函数监听 `style/changed`，自动 `setStyle(getPreviewStyle())`；`getPreviewStyle()` 优先使用带校验错误时剔除非法属性的 `dirtyStyle`，空 styles 补 `__preview-background` 背景层，且不修改 StyleService 持有的原始样式。`refreshStyle()` 可手动重放，`setStyle` 抛错时记录 `error` 并派发 `map/error`。
- **状态读取**：`getViewState()` 返回 `{ ready, zoom, center, bearing, pitch, bounds, error }` 快照；同时提供只读 getter：`attached / ready / zoom / center / bearing / pitch / bounds / error`。
- **相机与控件**：`flyTo` / `easeTo` / `jumpTo` / `fitBounds` / `zoomIn` / `zoomOut` / `setZoom` / `setCenter` / `setBearing` / `setPitch` / `resetNorth` / `stopAnimation` / `resize` / `addControl` / `removeControl`；统一返回 `this`，未挂载时为安全 no-op。
- **查询与投影**：`queryFeatures(geometryOrOptions?, options?)`（接受 `{ x, y }`、`[x, y]`、`[[x1, y1], [x2, y2]]` 或 `{ layers, filter, ... }` 查询选项），返回归一化的 `MapFeatureInfo[]`（`id / layerId / source / sourceLayer / properties / geometry`，最上层在前）；`project(lngLat)`、`unproject(point)`；未挂载或查询失败时返回 `[] / null` 而不抛错。
- **错误处理**：`clearError()` 清空最近一次地图错误并派发 `map/view`；MapLibre `error` 事件与 `setStyle` 异常都会进入同一错误通道。

事件（`declare module "@cordisjs/core"` 扩充）：

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `map/ready` | `MapViewState` | 地图 `load` 完成（可开始查询要素 / 执行相机命令） |
| `map/view` | `MapViewState` | 视图（zoom / center / bounds / bearing / pitch）、ready 或 error 变化 |
| `map/error` | `string` | 地图或样式应用出错 |
| `map/click` / `map/dblclick` / `map/contextmenu` | `{ lngLat, point, features }` | 鼠标点击 / 双击 / 右键地图，`features` 为归一化后的命中要素 |
| `map/hover` | `{ lngLat, point, features } \| null` | 鼠标移动时的要素拾取；移出画布为 `null`（`queryHoverFeatures: false` 可关闭） |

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

### 组合式桥接

- `useStyleState(ctx)`：订阅 `style/changed`、`style/selection`、`style/sources`、`style/history`，返回 `style / dirtyStyle / errors / selectedIndex / sources / canUndo / canRedo / layers / selectedLayer`（全部为 `ref` / `computed`，组件卸载时自动解绑）。
- `useSpecState(ctx)`：订阅 `spec/changed`，返回 `spec / fonts / sprites`。
- `useCordis()`：取回 Vue 应用注入的 Cordis `Context`（通过 `vueCordisPlugin` 注入）。

### 组件

| 组件 | 说明 |
| --- | --- |
| `FieldBlock.vue` | 属性标签 + 文档折叠 + 操作插槽 + 错误 + 主体插槽 |
| `SpecValueInput.vue` / `JsonLiteralInput.vue` | 按字段类型渲染 number / boolean / enum / color / string（带 datalist）/ 复杂 JSON 字面量输入 |
| `JsonCodeEditor.vue` | CodeMirror 6 封装：JSON 语法校验 + `lintByType` 语义诊断 + lint gutter |
| `FunctionButtons.vue` | 字面量右侧的「转为表达式 / 数据函数 / zoom / elevation」按钮组 |
| `ExpressionProperty.vue` | 表达式编辑器：`JsonCodeEditor(lintType=expression)` + 撤销/删除 + `ctx.ui.expressionPresets` 预设按钮 |
| `ZoomFunctionPanel.vue` | zoom 函数面板：函数类型、base、zoom 停靠点表、增删改、转数据函数/表达式 |
| `DataFunctionPanel.vue` | 数据函数面板：函数类型（categorical/interval/exponential/identity/interpolate）、base、property、default、停靠点表 |
| `FieldFunction.vue` | 属性编辑入口：按值的形态分派到字面量 / zoom 函数 / 数据函数 / 表达式，并处理转换 |
| `PropertyGroup.vue` | 一个 paint/layout 属性分组（字段定义来自 `ctx.spec`） |
| `FilterEditor.vue` / `SingleFilterEditor.vue` / `FilterBlock.vue` | 简单组合过滤器 ⇄ 表达式滤波器编辑、嵌套检测与升级、旧式过滤器提示与切回 |
| `LayerEditor.vue` | 图层属性编辑器：头部操作（上移/下移/复制/显隐/删除）+ 折叠分组（图层/过滤器/绘制属性/布局属性/JSON 编辑器/插件扩展分组） |
| `LayerList.vue` | 图层列表：添加图层、倒序展示、显隐切换、选中高亮、错误数量徽标、选中项滚动可见 |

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

- `src/main.ts`：恢复/初始化样式（`LocalStorageStyleStore`，否则演示样式），注册 `SpecService` / `StyleService` / `MapService` / `UiService` 与全部插件后挂载应用。
- `src/App.vue`：三栏布局（左/中/右三个区域渲染 `ctx.ui.panelsIn(...)`）+ 底部校验错误栏（点击 layer 错误自动选中对应图层）+ 全局撤销/重做快捷键（输入控件或 CodeMirror 聚焦时不拦截）。
- `src/components/AppToolbar.vue`：撤销/重做、载入演示样式（`demo-style.ts`，完全自包含 GeoJSON，覆盖字面量/zoom 函数/表达式/简单与组合过滤器）、新建空白样式、导入 JSON、导出 JSON、校验状态徽标。
- `src/components/MapPreview.vue`：MapLibre 预览面板。不再直接引用 `maplibre-gl`：挂载/卸载调用 `ctx.map.attach(container)` / `ctx.map.detach()`，通过 `useMapState` 渲染缩放级别与地图错误，样式同步与 dirtyStyle 预览全部由 MapService 完成；通过 `src/maplibre-init.ts` 显式注册 worker。
- `src/composables/useMapState.ts`：把 `ctx.map.getViewState()` 与 `map/view` 事件桥接为 `view / ready / zoom / center / bearing / pitch / bounds / error` 响应式 ref/computed，作用域销毁时自动解绑。
- `src/plugins/map-preview.ts`：将 `MapPreview` 注册到 `right` 面板（`order: 30`，`inject: ["ui", "map"]`）。
- `src/plugins/expression-presets.ts`：示例插件，注册「随缩放渐变」「按 kind 匹配」「读取 name 字段」三个表达式预设。

## 自动化测试

```bash
npm run test-workspace       # 依次运行 core / cordis / vue-ui / vue-app 的单测与组件测试
npm run typecheck-workspace  # tsc / vue-tsc 类型检查
npm run vue:build            # vue-tsc + vite build（apps/vue）
```

当前覆盖（全部通过）：

| 包 | 测试文件 | 用例数 | 说明 |
| --- | --- | --- | --- |
| `@maputnik/core` | 7 | 62 | 图层、属性函数、过滤器、校验、表达式 lint、样式工具、规范查询 |
| `@maputnik/cordis` | 1 | 12 | StyleService 提交/历史/选中/图层命令/源目录，SpecService，sourceCatalogPlugin |
| `@maputnik/map` | 1 | 9 | MapService：attach/detach、预览样式与 dirtyStyle 同步、错误通道、相机/控件命令、点击/悬停要素事件、查询/投影、异步挂载竞态 |
| `@maputnik/vue-ui` | 16 | 86 | 全部 15 个 UI 组件 + Cordis UI 插件（见下） |
| `@maputnik/vue-app` | 5 | 17 | 演示样式校验、App 外壳（面板装配/错误栏/快捷键）、AppToolbar、MapPreview（ctx.map 挂载/样式同步/错误关闭）、useMapState |

`@maputnik/vue-ui` 组件测试使用 **Vitest + happy-dom + @vue/test-utils**：

- 测试工具在 `packages/vue-ui/src/test-utils.ts`：`createTestContext()` 创建带 `SpecService / StyleService / UiService` 的 `Context`；`mountWithCordis(component, ctx, { props, slots, stubs })` 把 `vueCordisPlugin` 注入组件树。
- 测试用例与组件同目录：`Component.vue` ↔ `Component.test.ts`。
- 断言既覆盖纯渲染（标签、文档折叠、错误提示、按钮禁用态），也覆盖交互事件（`emitted()` 校验 payload，例如 `makeZoomFunction` / `migrateFilter` / `changeDataFunctionType` 等核心变换结果）以及「组件 → Cordis 服务 → 状态变化」的闭环（`LayerList.test.ts`、`LayerEditor.test.ts`、`plugins.test.ts`）。
- `JsonCodeEditor.vue` 由真实 CodeMirror 6 在 happy-dom 中冒烟测试；其它组件测试中如不需要验证编辑器行为，可用 `stubs: { JsonCodeEditor: ... }` 轻量替换。
- 表达式预设等 Cordis 扩展点测试通过 `ctx.ui.registerExpressionPreset(...)` 注册后断言组件响应式渲染与点击结果，注销后断言按钮消失。

## 与 React 版的差异 / 已知限制

- 样式规范字段支持表和校验逻辑完全来自 `@maplibre/maplibre-gl-style-spec`，行为与 React 版对齐；但界面是 Vue 版的精简实现，不包含 React 版的完整设置弹窗、源编辑器、图标/字体抓取 UI、精灵选择器、多语言切换（目前内置中文 `t()`）。
- 过滤器面板的字段自动补全目前传入空 properties（未接入 `vector_layers` 字段目录），因此不显示属性候选 datalist；`source-layer` 下拉可以使用 `sourceCatalog`。
- 地图预览目前用于实时预览编辑结果；地图内图层高亮、点击拾取、检查器（inspect）与弹窗等后续交互统一在 `@maputnik/map` 的 `MapService` / `map/*` 事件上扩展，不直接操作 MapLibre 实例。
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