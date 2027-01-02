---
title: "UI 组件与插件化设计"
description: "vue-ui 组件分层、ctx.ui 扩展点、面板/工具栏/扩展分组/表达式预设与 data-wd-key。"
---

# UI 组件与插件化设计

`@maputnik/vue-ui` 是 Vue 3 界面层。它只负责渲染、交互事件与本地视图状态，业务变换全部调用 `@maputnik/core`，状态与命令全部来自 `@maputnik/cordis` 服务，扩展入口统一通过 `ctx.ui`（`UiService`）。

## 设计原则

1. **组件不持有样式状态**：组件通过 `useStyleState(ctx)` / `useSpecState(ctx)` 读取响应式状态，通过 `ctx.style.*` 命令修改样式。
2. **逻辑与视图分离**：可复用的数据变换放在 `@maputnik/core`；组件内的纯逻辑（如快捷键、分组、键盘导航）尽量提取为可单测函数或组件外部模块。
3. **装配即插件**：面板、工具栏项、图层编辑器扩展分组与表达式预设都以 `ctx.ui` 注册表的方式挂载，注册函数返回注销函数，配合 `ctx.effect` 在插件卸载时自动清理。
4. **对齐 React 行为与键名**：所有交互细节（草稿输入、组合框键盘、弹窗焦点、错误横幅、`data-wd-key`）尽可能与 React 原版一致，方便浏览器回归脚本复用。

## 目录结构

```text
packages/vue-ui/src/
├── index.ts                 公共导出（组件、composables、UiService、i18n、插件）
├── context.ts               cordisContextKey / vueCordisPlugin / useCordis
├── composables/
│   ├── useStyleState.ts     订阅 style/changed、style/selection、style/sources、style/history
│   └── useSpecState.ts      订阅 spec/changed
├── services/ui-service.ts   ctx.ui（UiService）
├── i18n.ts + locales/zh.json
├── labels.ts                 enumOptionLabel / formatLayerType（枚举值与图层类型中文化）
├── code-editor-phrases.ts    CodeMirror 折叠/搜索/诊断/补全中文短语（EditorState.phrases）
├── styles/index.css         统一 mut- 前缀样式（入口 "@maputnik/vue-ui/style.css"）
├── plugins/
│   ├── layer-list.ts        layerListPlugin（left，order 10）
│   └── layer-editor.ts      layerEditorPlugin（center，order 20）
├── components/
│   ├── FieldBlock.vue / SpecDoc.vue
│   ├── SpecValueInput.vue / NumberInput.vue / ColorInput.vue / EnumInput.vue
│   ├── ArrayInput.vue / DynamicArrayInput.vue / VariableAnchorOffsetCollectionInput.vue
│   ├── AutocompleteInput.vue / UrlInput.vue / FontListInput.vue / SpritePicker.vue
│   ├── JsonLiteralInput.vue / JsonCodeEditor.vue
│   ├── FunctionButtons.vue / FieldFunction.vue / ZoomFunctionPanel.vue / DataFunctionPanel.vue / ExpressionProperty.vue
│   ├── FilterEditor.vue / SingleFilterEditor.vue / FilterBlock.vue / PropertyGroup.vue
│   ├── LayerList.vue / LayerEditor.vue / LayerEditorMenu.vue
│   └── modals/ (ModalShell、ModalSettings、ModalSources、SourceTypeEditor、ModalOpen、ModalExport、ModalAddLayer、ModalGlobalState、ModalShortcuts、ModalDebug、ModalCodeEditor)
└── test-utils.ts            createTestContext / mountWithCordis
```

## 上下文与响应式桥接

### vueCordisPlugin 与 useCordis

```ts
// main.ts
app.use(vueCordisPlugin, ctx);

// 任意组件
const ctx = useCordis(); // 返回注入的 Cordis Context
```

`vueCordisPlugin` 通过 Vue 的 `provide` 注入 `ctx`，`useCordis()` 在组件上下文中取回；测试工具 `mountWithCordis` 也用它注入测试 Context。

### useStyleState

```ts
export interface StyleState {
  style: ShallowRef<StyleSpecificationWithId>;
  dirtyStyle: ShallowRef<StyleSpecificationWithId | undefined>;
  errors: ShallowRef<MappedError[]>;
  selectedLayerIndex: Ref<number>;
  selectionRevision: Ref<number>;
  sources: ShallowRef<Record<string, SourceWithLayers>>;
  canUndo: Ref<boolean>;
  canRedo: Ref<boolean>;
  layers: ComputedRef<StyleLayer[]>;
  selectedLayer: ComputedRef<StyleLayer | undefined>;
}
```

`useStyleState(ctx)` 订阅 `style/changed`、`style/selection`、`style/sources`、`style/history`，在组件卸载时自动注销监听。`selectionRevision` 是图层编辑器重置折叠状态的关键信号。

### useSpecState

`useSpecState(ctx)` 订阅 `spec/changed`，返回 `spec / fonts / sprites / spriteCatalog` 四个 `ShallowRef`，同样在作用域销毁时注销。

## UiService（`ctx.ui`）扩展点

```ts
export type PanelArea = "left" | "center" | "right";

export interface PanelContribution {
  id: string;
  area: PanelArea;
  title: string;
  order?: number;
  component: Component;
  props?: Record<string, unknown>;
}

export interface ToolbarItemContribution {
  id: string;
  title: string;
  order?: number;
  component: Component;
}

export interface EditorGroupContribution {
  id: string;
  title: string;
  order?: number;
  when?: (layer: StyleLayer) => boolean;
  component: Component;
  props?: (layer: StyleLayer) => Record<string, unknown>;
}

export interface ExpressionPresetContribution {
  id: string;
  title: string;
  description?: string;
  /** 仅在返回 true 的属性规范上显示该预设（避免给不兼容类型生成非法表达式） */
  supports?: (fieldSpec: FieldSpec) => boolean;
  build: (fieldSpec: FieldSpec) => any;
}
```

`UiService` 维护四个 `shallowReactive` 注册表，排序规则是 `order ?? 100` 升序：

| 注册表 | 查询方法 | 消费者 |
| --- | --- | --- |
| `panels` | `panelsIn(area)` | `App.vue` 三栏布局 |
| `toolbarItems` | `sortedToolbarItems()` | 工具栏插件/扩展（供定制） |
| `editorGroups` | `sortedEditorGroups(layer)` | `LayerEditor.vue` |
| `expressionPresets` | `expressionPresets` | `ExpressionProperty.vue` |

所有 `register*` 方法返回注销函数：

```ts
registerPanel(panel: PanelContribution): () => void
registerToolbarItem(item: ToolbarItemContribution): () => void
registerEditorGroup(group: EditorGroupContribution): () => void
registerExpressionPreset(preset: ExpressionPresetContribution): () => void
```

### 插件示例：注册面板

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

### 插件示例：图层编辑器扩展分组

```ts
export const layerStatsPlugin: Plugin.Object = {
  name: "layer-stats",
  inject: ["ui", "style"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerEditorGroup({
      id: "layer-stats",
      title: "图层统计",
      order: 90,
      when: layer => layer.type === "fill",
      component: LayerStats,
      props: layer => ({ layerId: layer.id }),
    }));
  },
};
```

分组组件会收到 `props(layer)`，并可通过 `useCordis()` 读取 `ctx.style` / `ctx.spec` / `ctx.map`。

### 插件示例：表达式预设

应用级插件 `apps/vue/src/plugins/expression-presets.ts` 通过 `ctx.ui.registerExpressionPreset` 注册了「随缩放渐变」「按 kind 匹配」「读取 name 字段」三个预设；`ExpressionProperty.vue` 自动渲染按钮并在点击时调用 `preset.build(fieldSpec)` 写回表达式值。

## 默认面板插件

| 插件 | 注册内容 | 键/区域 |
| --- | --- | --- |
| `layerListPlugin` | 图层列表面板 → `LayerList`（标题「图层」） | `left`，`order: 10` |
| `layerEditorPlugin` | 图层编辑器面板 → `LayerEditor`（标题「图层编辑器」） | `center`，`order: 20` |
| `mapPreviewPlugin`（`apps/vue`） | 地图预览 → `MapPreview`（标题「地图预览」） | `right`，`order: 30`，`inject: ["ui", "map"]` |

## 组件实现要点

### 输入控件族

- `FieldBlock.vue`：统一字段包装（标签、文档折叠、操作插槽、错误、主体）；可见标签带稳定 id 并自动用 `aria-labelledby` 关联主体内未显式命名的 `input` / `select` / `textarea`（跳过 hidden、已有 `aria-label` / `aria-labelledby` 或被 `<label>` 包裹的控件；`MutationObserver` 覆盖动态插入控件）；文档按钮带 `field-doc-button-<label>`、`aria-expanded` 与带字段名、随展开状态同步的本地化 `aria-label`/`title`（「展开属性文档：字段名」/「收起属性文档：字段名」）。
- `SpecDoc.vue`：支持可选 `docOverride` 本地化覆盖（`ModalGlobalState` 空态用中文说明并保留 `global-state` 文档链接），SDK 支持表行标签经 `t(row.key)` 查词典（如 `basic functionality` →「基础功能」）；`ModalShell` 与 App 的 Escape 处理会忽略已被内部控件 `preventDefault()` 的 keydown，避免 CodeMirror 搜索面板按 Escape 时连带关闭弹窗。
- `SpecValueInput.vue`：按 `FieldSpec` 分派到 `NumberInput` / `EnumInput` / `ColorInput` / `ArrayInput` / `DynamicArrayInput` / `VariableAnchorOffsetCollectionInput` / `FontListInput` / `SpritePicker` / `AutocompleteInput` / `UrlInput` / `JsonLiteralInput` 等；枚举标签通过 `enumOptionLabel()` 中文化（覆盖全部 72 个 style-spec 枚举值，例如 `点/线/线中心`、`地面/绝对`、`自动/视口 Y/源`、`从不/始终/协作`、`无/大写/小写`）且未收录值回退首字母大写，`visibility` 的 `visible`/`none` 显示为「显示/隐藏」；`DynamicArrayInput` 与 `VariableAnchorOffsetCollectionInput` 的选项同样经 `enumOptionLabel()` 中文化（`水平/垂直`、`中心/左/右/顶部/左上…`）；`LayerEditor`、`ModalAddLayer` 与 `LayerList` 的图层类型选项经 `formatLayerType()` 显示为「背景/填充/线/符号/栅格/圆/三维填充/热力图/山体阴影/颜色浮雕」而 `value` 保持原始规范类型（图层列表类型徽标与校验错误徽标的 `title`/`aria-label` 同步中文化）；短枚举（≤3 项且标签总长 ≤20）因此呈现为原生单选框组；`FontListInput` 的输入与移除按钮带本地化行号名称，未设置 `text-font` 时按规范 `default` 展示默认字体栈并可编辑/移除（与 React `InputFont` 对齐）；第三十三轮起布尔字段仅在 `modelValue === true` 时显示已勾选「是」，畸形真值（如 `"bad"`、`1`、对象、数组）显示未勾选「否」而不是误呈现为「是」。第三十四轮起 `DynamicArrayInput` 字符串数组行仅展示字符串值（对象/数字等畸形元素显示为空而不是 `[object Object]`），`SourceTypeEditor` 的 GeoJSON `cluster` / `lineMetrics` / `generateId` 仅在严格 `=== true` 时勾选并显示「是」，畸形真值显示未勾选「否」并在点击后写回 `true`。 第三十五轮起 `string` / `resolvedImage` / `formatted` 仅渲染字符串值（数字/布尔/对象/数组畸形值显示为空，如 `text-field: 42` 显示为空而非 `42`）；`FontListInput` 仅展示字符串字体项，畸形数组项显示空行并在编辑后过滤写回纯字符串数组，非数组畸形 `text-font` 显示空列表而不冒充默认字体栈；`ArrayInput` 仅保留类型匹配的槽位值，畸形元素按空槽处理并写回干净数组。 第三十六轮起 `DynamicArrayInput` 仅将槽位类型匹配的值视为有效（数字须为有限 number，枚举须为命中白名单的字符串，string/color/url 须为字符串），畸形项显示为空行且枚举无效项经 `EnumInput(allow-empty)` 显示禁用占位「无值」而不回退首项；编辑、添加或删除任一行时会过滤畸形项并写回干净数组。
- `NumberInput.vue`：草稿式数字输入（`type="text" inputmode="decimal"`），范围模式同时渲染滑块与文本框，`data-wd-key` 保留在容器并派生 `-range` / `-text`；范围滑块 `aria-label` 使用本地化「范围」后缀。
- `ColorInput.vue`：色块 + 文本联动，颜色面板支持 HSV/Alpha 与 RGBA/HEX 通道、遮罩关闭、视口边界钳制与 RTL 定位；触发输入带 `aria-haspopup="dialog"` / `aria-expanded` / `aria-controls`，Enter/ArrowDown 打开本地化 `role="dialog"` 并将焦点移入饱和度/明度面板（等待定位 visible 后聚焦），饱和度/明度区域与色相/透明度滑块支持方向键、Shift 10 步、Home/End 等键盘调整并暴露 ARIA 值，面板内 Enter/Escape 关闭并归还触发输入焦点且阻止全局 keyup 失焦。
- `SpritePicker.vue`：搜索、键盘循环、空间不足向上翻转、36px 固定预览并适配 DPR 图集；最多渲染 80 个匹配项，超出时底部提示继续输入以缩小范围，无匹配显示空态，并补齐 `aria-activedescendant` / `aria-controls` / `aria-autocomplete` 与高亮项滚动可见。
- `AutocompleteInput.vue`：组合框输入，大小写不敏感过滤、方向键高亮、Enter 选择、Escape/Tab/外部点击关闭、空间不足向上翻转；菜单展开时 Escape 在 keydown 与配对的 keyup 上阻断冒泡，只关闭菜单而不关闭所在弹窗；最多渲染 200 个匹配项，超出时底部显示剩余数量提示，无匹配显示空态，高亮项通过 `scrollIntoView({ block: "nearest" })` 保持可见。
- `UrlInput.vue`：输入过程中实时协议/CORS 校验并派发 `input`，失焦或 Enter 才提交 `update:modelValue`，让打开弹窗可直接按 Enter 加载。
- `JsonCodeEditor.vue`：CodeMirror 6 封装，支持 JSON 语法校验、`lintByType` 语义诊断与 lint gutter；`LayerEditor` 使用 `layer`、`ExpressionProperty` 使用 `expression`、`ModalCodeEditor` 使用 `style`；通过 `Compartment` + `EditorView.contentAttributes` 将 `ariaLabel` 写到 `.cm-content`（默认 `JSON editor`，各调用方传入字段标签或本地化名称）并在 prop 更新时重配置。

### 函数与表达式

- `FieldFunction.vue` 根据值形态分派字面量 / zoom 函数 / 数据函数 / 表达式，并通过 `FunctionButtons.vue` 提供转换按钮。
- `getDataType` 先识别 zoom / 数据函数与 style-spec 表达式（`isExpression`），再判断数组 / padding / variableAnchorOffsetCollection 字面量；因此 `numberArray` / `colorArray` / `array` 属性转换出的 `["literal", …]` 表达式以及 `colorArray` 的 zoom 函数不会被误判回字面量输入，表达式编辑器可正常打开。
- `ZoomFunctionPanel.vue` / `DataFunctionPanel.vue` 分别编辑 zoom 与数据函数：类型、base、属性/默认值、停靠点表与转换按钮；第三十五轮起 `DataFunctionPanel` 的 `property` 仅展示字符串、停靠点 zoom 仅展示数字、分类输入值仅展示原始值，畸形对象/数组显示为空而不是 `[object Object]`/`NaN`，`stops` 非数组（如 `identity` 携带畸形 stops）不渲染停靠点表格，编辑后写回干净函数。
- 函数互转与停靠点编辑使用空值合并（`??`）而非真值判断，字面量或停靠点输出为 `0`、`false`、空串时不会被规范默认值吞掉；数据函数 `default` 为 `0`/`false` 时也保留（只有 `undefined`/`null`/空串才删除字段）。
- 两个函数面板的停靠点行使用稳定 key（对应 React 版 `ZoomProperty` / `DataProperty` 的 stop refs）：修改 zoom 使停靠点按 zoom 重排时，行 DOM、聚焦中的输入框与输出值跟随原停靠点移动，不会出现显示值串行或两行显示同一 zoom。
- `ExpressionProperty.vue` 集成 CodeMirror 表达式编辑器、撤销/删除表达式按钮和 `ctx.ui.expressionPresets` 预设按钮区。
- 无默认值属性（如 `fill-outline-color`、`fill-pattern`、`fill-sort-key`、`line-dasharray`、`icon-overlap`、`text-variable-anchor`、`text-variable-anchor-offset`、`text-writing-mode`、`fill-extrusion-roof-*`、`background-pattern`）转表达式时，`makeExpression` 通过 `findDefaultFromSpec` 按规范类型生成合法 literal 占位：颜色 `#000000`、数字 `0`、布尔 `false`、枚举取第一个可选值、`resolvedImage` 为 `""`、带 `values` 的数组取 `[第一个值]`、普通数组 `[1, 1]`、`variableAnchorOffsetCollection` 为 `["center", [0, 0]]`；避免生成样式校验报错的 `["literal", null]`，撤销/删除表达式也可正常回到字面量或规范默认值。
- `symbol` 图层的常规布局分组包含 `visibility`（React 版按 `symbol-` 前缀过滤会漏掉该字段），可见性单选「显示/隐藏」可正常切换。

### 过滤器

`FilterEditor.vue` 组合 `FilterBlock.vue` 与 `SingleFilterEditor.vue`，支持简单条件、`all` / `any` / `none` 组合与嵌套、向表达式过滤器转换，以及旧式 `has` / `!has` 提示；每行属性/运算符/值与删除按钮使用带行号的本地化无障碍名称（`过滤器 N 属性/运算符/值`、`删除过滤器块 N`），属性占位符为「属性」。畸形过滤器（`["all", {"a":1}]`、`["all", null]`、`["all", "bad"]`、`["any", 123]`、非法旧式参数或嵌套畸形等）会回退到表达式编辑器并保留原始 JSON，不再渲染为可视化面板；表达式模式会把 `filter[n]` 校验错误聚合到过滤器字段下方内联展示（中文）并同步保留在底部错误栏。

### 图层列表与图层编辑器

- `LayerList.vue`：前缀分组折叠、倒序展示、选中高亮、错误徽标、拖拽排序、行内复制/删除/显隐、分组头 `aria-controls` 与稳定的行 id；快速添加下拉选项与行内类型徽标通过 `formatLayerType()` 中文化（徽标 `title` 同步使用中文类型名）；头部筛选框 `layer-list-filter` 按 id/type/source/source-layer 不区分大小写筛选（type 同时匹配原始值与中文类型名），筛选时计数显示 `匹配数 / 总数`、自动展开匹配分组并禁用折叠全部与拖拽，无匹配显示空态与清除按钮，`Escape` 清除；列表行使用 `content-visibility: auto` 降低大数据量绘制成本。
- `LayerEditor.vue` + `LayerEditorMenu.vue`：基础字段、折叠分组、Layer options 菜单键盘交互、扩展分组渲染、字段文档与错误提示；头部筛选框 `layer-editor-property-filter` 按基础字段 key/标签、分组标题/ID、属性名与本地化标签筛选，自动展开匹配分组，属性分组仅渲染命中属性，无匹配显示空态与清除按钮，清空后恢复原折叠状态。畸形 `paint`/`layout`/`metadata` 分组（字符串、数组等非对象值）在属性编辑、显隐切换、类型切换与备注写入时由 `@maputnik/core` 的 `copyPropertyGroup` 重建为干净对象，不会展开字符串/数组下标；备注框仅显示字符串类型 `metadata["maputnik:comment"]`，非字符串内容显示为空而不是 `[object Object]`。
- 当 `selectionRevision` 递增（显式切换选中图层）时重置所有折叠分组为展开；移动/重命名当前图层不会递增该值，折叠状态保持。

### 弹窗

所有弹窗基于 `ModalShell.vue` 统一外壳（标题、关闭按钮、`data-wd-key` 与 `maputnik-modal-error` 错误样式），包括：打开、导出、数据源、源类型编辑器、样式设置、添加图层、全局状态、快捷键、调试弹窗与代码编辑器。`ModalShell` 打开时把焦点移入对话框，`Tab` / `Shift+Tab` 在最顶层弹窗内循环，关闭时把焦点归还给触发元素；`App.vue` 仅在 `Escape` 目标是可编辑控件或地图画布时执行 blur，避免关闭弹窗后的 keyup 误清除归还的焦点。大数据场景下，`ModalGlobalState` 通过 `footer` 插槽固定展示变量数量与添加按钮；`ModalSources` 在数据源超过 3 个时显示吸顶筛选器 `modal:sources.filter`、匹配计数徽标与无匹配空态；状态行与数据源卡片使用 `content-visibility: auto`。第三十三轮起，`ModalSettings` 在根 `metadata` 为畸形值时显示 `modal:settings.invalid-metadata` 中文警告，`ModalGlobalState` 在根 `state` 为畸形值时显示 `modal:global-state.invalid-root` 中文警告与空态；两者的 `metadata` / `light` / `terrain` / `sky` / `transition` / `projection` 与全局状态读取均只接受纯对象，编辑或添加时从空对象重建，不展开字符串/数组下标。第三十四轮起 `ModalSettings` 的名称/所有者/访问令牌与 `ModalExport` 的访问令牌仅展示字符串值，畸形值显示为空；`ModalGlobalState` 跳过原始值/`null`/数组条目并显示列出无效 key 的 `modal:global-state.invalid-entries` 中文重建警告，编辑或添加变量时重建干净 `state` 并移除无效条目；`ModalExport` 的 HTML 导出捕获异常并在状态区提示失败。第三十五轮起 `ModalSettings` 的 `terrain.source` 仅展示字符串值，对象/数组等畸形值显示为空而不是 `[object Object]`，编辑后写回字符串并保留 `exaggeration` 等其它地形字段。 第三十六轮起 `SourceTypeEditor` 的瓦片源 `minzoom` / `maxzoom` / `tileSize` 仅在有限数字时原样显示，缺省显示规范默认值（0 / 22 / 512），对象/字符串等畸形值显示为空并仅以占位符提示默认值，编辑后写回数值；`DynamicArrayInput` 的畸形项编辑/添加/删除清理规则同步覆盖数据源 `tiles` 字符串数组。

紧凑密度约定：界面默认采用高密度桌面排版，相关覆盖集中放在 `packages/vue-ui/src/styles/index.css` 与 `apps/vue/src/styles.css` 末尾的「紧凑密度」段落中，保留既有浅/深主题 token、焦点环与可访问名称。工具栏高 44px；输入/选择框 27px、多行文本 44px、按钮 26px、图标按钮 24px；图层列表头部/新增/筛选行约 39/38/28px，图层行 28px（`content-visibility` 固有高度同步为 28px）；图层编辑器头部 72px、分组标题 27px、字段块 61px；弹窗正文内边距 12/14px、最大高度 90vh，数据源卡片约 315px、样式画廊卡片约 92px（缩略图 64px）；地图 HUD/搜索框/地图控件分别为 26/34/28px。新增组件应沿用这些尺寸；如需调整，优先在紧凑段落内覆盖并复用现有 token。

筛选反馈与弹窗密度约定：图层/数据源/属性筛选命中的文字使用 `.mut-highlight__match`（`--mut-accent-soft` 底、`--mut-accent-fg` 字，不改变 `textContent`）；属性筛选时字段标签旁以 `.mut-field__key` / `.mut-function__key` 展示原始 key（如 `line-color`）。地图右上角 `.maplibregl-ctrl-top-right` / `.mapboxgl-ctrl-top-right` 为右对齐纵向 flex 控件栈（内边距 10px、间距 8px），OpenLayers 以 `.ol-zoom { top: 42px }` / `.ol-rotate { top: 108px }` 对齐缩放胶囊；设置与导出弹窗的四个访问令牌字段按 2×2 网格排布；数据源卡片内 GeoJSON 编辑器 `.cm-editor` 最大高度 200px。

错误交互约定：

- `ModalAddLayer` 的错误显示在顶部 `.mut-modal-error.maputnik-modal-error` 横幅中，带关闭按钮，修改 ID 时自动清除。
- `ModalOpen` URL 为空时禁用加载按钮（按 Enter 仍提示错误）。
- `ModalOpen` / `ModalCodeEditor` 的错误元素同时带 `maputnik-modal-error` 类。

## i18n

```ts
export const supportedLanguages = { zh: "简体中文" } as const;
export const locale: Ref<SupportedLanguage>;
export function getLanguage(): SupportedLanguage;
export function setLanguage(language: string): boolean;
export function t(key: string, params?: Record<string, string | number>): string;
```

- 词典位于 `packages/vue-ui/src/locales/zh.json`，收录 React 版 `translation.json` 的全部 key 并补齐 Vue 新增文案（当前 837 个 key，覆盖 10 种图层全部 99 个字段标签、全部 72 个 style-spec 枚举值标签与 10 种图层类型名称）；`labels.ts` 提供共享的 `enumOptionLabel()` 与 `formatLayerType()` 供输入控件、动态数组、锚点集合、图层编辑器与添加图层弹窗统一使用；字段文档按钮（带字段名的展开/收起文案）、访问令牌字段中文标签与文档链接、字体列表行号名称、`NumberInput` 范围后缀、`LayerEditorMenu` 的「图层选项」、`ModalAddLayer` / `ModalOpen` / `ModalSources` 错误关闭与输入标签、`ColorInput` 取色对话框/滑块、`SpecValueInput` 字段默认名、过滤器/动态数组/锚点/全局状态带行号控件、数据源复选框「是/否」与经纬度坐标无障碍文案也统一走 `t()`。新增 42 个 key 覆盖 CodeMirror 折叠/搜索/诊断/补全短语（`Fold line`/`Unfold line`/`No diagnostics`/`Find`/`Replace` 等）、设置投影与光源锚点（墨卡托/地球/垂直透视、地图/视口）、调试开关（显示瓦片边界/显示碰撞框/显示过度绘制检查/调试工具箱）、数据源类型与地址标签、切片方案（Slippy/OSGeo）、空白样式与全局状态空态说明（`SpecDoc` 支持 `docOverride` 覆盖，SDK 行标签通过 `t(row.key)` 查词典）；再新增 33 个 key 由 `mapControlLocale()` 生成并接入 `MapServiceConfig.controlLocale`，覆盖 MapLibre / Mapbox 导航、版权、定位、全屏、比例尺、Logo 与画布标题、滚动缩放/触摸平移拦截提示，以及自定义缩放读数「缩放：」、OpenLayers 调试浮层「光标：」「中心：」「旋转：」与「重置旋转」，四引擎控件 `title`/`aria-label` 与 Mapbox 1.13 画布 `aria-label` 全部中文化；调试设置入口与弹窗标题通过 `mapSettingsTitleKey()` 随渲染器显示「MapLibre 设置 / Mapbox 设置 / OpenLayers 设置」，OSM 链接说明句使用全角句号 `.` → `。`，地图错误条通过 `formatMapErrorText()` 折算为中文并复用 `formatStyleErrorMessage()` 本地化样式校验错误；`JsonCodeEditor` 在 `EditorState.phrases` 注入 `code-editor-phrases.ts` 的翻译，并在诊断中通过 `formatJsonSyntaxError()` / `formatStyleErrorMessage()` 中文化 JSON 语法与样式语义错误；`FieldBlock`、`FilterEditor`、`App` 底部错误栏、`ModalOpen` 与 `AppToolbar` 同样复用这两个格式化函数。本轮再新增 9 个 key（752 → 761）覆盖函数类型选项（`Interpolate`/`Categorical`/`Interval`/`Exponential`/`Identity` → 插值/分类/区间/指数/恒等）与旧式过滤器关键字运算符（`in`/`!in`/`has`/`!has` → 属于/不属于/存在/不存在）；`ZoomFunctionPanel` / `DataFunctionPanel` 通过 `enumOptionLabel()` 渲染中文选项但提交原始函数类型值，`SingleFilterEditor` 通过 `t(op)` 渲染中文运算符标签但提交原始运算符值，符号运算符保持原样。第二十四轮再新增 7 个 key（761 → 768）覆盖属性文档 SDK 支持表的俯仰范围与本地字体行标签（`0-60 degrees` / `0-85 degrees` / `0-180 degrees` → `0–60 度 / 0–85 度 / 0–180 度`，`omit to use local fonts` → 省略以使用本地字体）以及状态单元格（`no` / `supported` / `wontfix` → 否 / 支持 / 不计划支持），`SpecDoc` 仅翻译这三种状态值，版本号与问题链接缩写（如 `#165`）保持不变。第二十五轮再新增 51 个 key（768 → 819）扩展 `style-error.ts` 的错误中文化：支持 `array<T>` / `array<T, N>` 参数化类型与重载签名列表、分类函数多行提示、表达式解析/插值/变量/分支/替换函数、format、相机上下文、raster-dem 自定义编码与 resampling 冲突等模板，并将 `[0]:` / `[1][0]:` 前导下标错误路径归一化后再翻译；`formatStyleErrorMessage` 规则增至覆盖上述全部模板并通过 8 组单测。第二十六轮再新增 2 个 rgba 通道越界 key（819 → 821），支持多行合并错误逐行翻译，`ZoomFunctionPanel`/`DataFunctionPanel` 通过 `error` prop 内联展示保留 `stops[n][m]` 子路径的字段错误；规则覆盖增至 10 组单测。第二十七轮再新增 7 个 key（821 → 828）：`Unnamed layer` / `Unnamed` / `Unknown type` / `Invalid layer` / `Invalid layer entry`、无效图层条目说明句与 `constants` 弃用提示，用于缺失 id/type、非对象图层与 `constants` 校验错误的中文回退文案。第二十八轮再新增 5 个 key（828 → 833）：`Invalid source entry`（数据源条目无效（需要对象））、根 `sources` 无效说明句与 3 条数据源错误标签模板（`Sources` / `Source` / `Source field`，使用 detail / id / field 占位符），`ModalSources` 根无效警告/无效条目卡片与 `formatStyleErrorMessage` 数据源错误路径中文化统一使用这些文案。第二十九轮再新增 1 个 key（833 → 834）：根 `layers` 无效说明句（当前样式的图层结构无效（需要数组）），`LayerList` 以 `layer-list.invalid-root` 警告与空态提示用户添加图层重建列表或到代码编辑器修复。第三十轮未新增词典 key（仍为 834 个），根 `version` 与根级字段校验错误复用现有必填、枚举与类型模板中文化（如 `缺少必填属性 "version"`、`version: 需要以下值之一：[8]，实际为 9`）。第三十一轮未新增词典 key（仍为 834 个），`translateTypePhrase` 将 `, or ` 归一为 ` or `，使复合布尔类型错误「需要字符串、数字或布尔值，实际为空值」不再残留英文。第三十三轮再新增 2 个 key（834 → 836）：`ModalSettings` 根 `metadata` 重建警告与 `ModalGlobalState` 根 `state` 重建警告说明句。第三十四轮再新增 1 个 key（836 → 837）：`ModalGlobalState` 条目级畸形重建警告说明句（列出无效条目 key）。
- 缺省回退 key 本身；组件通过 `t()` 读取文案，切换 `locale` 后自动重新渲染；`params` 支持 `{name}` 与 `\{\{name\}\}` 占位符插值（例如 `{count} validation errors`、`Imported {name}`、`\{\{label\}\} row \{\{row\}\} X offset`）。
- 界面操作控件统一使用内联 SVG `Icon`（包含新增的 `rotate-ccw`），不再使用 `✕`/`＋`/`↩`/`×` 等依赖系统字体的字形符号。
- 新增语言时在 `supportedLanguages` 与 `locales` 中登记即可。

## 样式

`@maputnik/vue-ui/style.css` 指向 `packages/vue-ui/src/styles/index.css`，全部类名以 `mut-` 为前缀，不与 React 版的 SCSS 冲突。应用入口 `apps/vue/src/main.ts` 引入该样式表以及三个地图库的 CSS（MapLibre、Mapbox、OpenLayers）。

## 测试约定

组件测试与组件同目录（多数为 `Component.vue` ↔ `Component.test.ts`，小型输入组件可集中在 `InputControls.test.ts` / `FieldInputs.test.ts` / `modals/modals.test.ts`），使用 Vitest + happy-dom + `@vue/test-utils`，通过 `createTestContext(initialStyle?)` 创建含 `SpecService` / `StyleService` / `UiService` 的 Context，用 `mountWithCordis()` 挂载组件。测试既断言渲染，也断言事件载荷以及「组件 → Cordis 服务 → 状态变化」闭环。详见 [测试策略与 React 对齐](/design/testing/)，扩展步骤见 [扩展开发指南](/maintenance/extending/)。