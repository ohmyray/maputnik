---
title: "@maputnik/vue-ui"
description: "Vue 组件导出、useStyleState / useSpecState、UiService 扩展点、i18n 与样式入口。"
---

# @maputnik/vue-ui

`@maputnik/vue-ui` 导出全部 Vue 3 组件、组合式桥接、UiService 扩展点、i18n 工具与默认面板插件。

```ts
import {
  vueCordisPlugin,
  useCordis,
  useStyleState,
  useSpecState,
  UiService,
  layerListPlugin,
  layerEditorPlugin,
  LayerList,
  LayerEditor,
  t,
  setLanguage,
  mapControlLocale,
  mapSettingsTitleKey,
} from "@maputnik/vue-ui";
import "@maputnik/vue-ui/style.css";
```

## 应用入口接入

```ts
import { createApp } from "vue";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import {
  UiService,
  layerListPlugin,
  layerEditorPlugin,
  vueCordisPlugin,
} from "@maputnik/vue-ui";

const ctx = new Context();
ctx.plugin(SpecService);
ctx.plugin(StyleService, { initialStyle });
ctx.plugin(UiService);
ctx.plugin(layerListPlugin);
ctx.plugin(layerEditorPlugin);
await ctx.start();

createApp(App).use(vueCordisPlugin, ctx).mount("#app");
```

## 上下文与组合式函数

### cordisContextKey / vueCordisPlugin / useCordis

```ts
export const cordisContextKey: InjectionKey<Context>;
export const vueCordisPlugin: VuePlugin<[Context]>;
export function useCordis(): Context;
```

`useCordis()` 在未注入 Context 的组件中调用会抛出错误；测试中可用 `mountWithCordis` 自动注入。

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

export function useStyleState(ctx: Context): StyleState;
```

订阅 `style/changed`、`style/selection`、`style/sources`、`style/history`；组件卸载时自动注销。

### useSpecState

```ts
export interface SpecState {
  spec: ShallowRef<Record<string, any>>;
  fonts: ShallowRef<string[]>;
  sprites: ShallowRef<string[]>;
  spriteCatalog: ShallowRef<SpriteInfo[]>;
}

export function useSpecState(ctx: Context): SpecState;
```

订阅 `spec/changed`。

## UiService（`ctx.ui`）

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
  /** 仅在返回 true 的属性规范上显示该预设 */
  supports?: (fieldSpec: FieldSpec) => boolean;
  build: (fieldSpec: FieldSpec) => any;
}
```

### 成员

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `panels` | `shallowReactive<PanelContribution[]>` | 所有面板注册项 |
| `toolbarItems` | `shallowReactive<ToolbarItemContribution[]>` | 工具栏项注册表（供扩展使用） |
| `editorGroups` | `shallowReactive<EditorGroupContribution[]>` | 图层编辑器扩展分组 |
| `expressionPresets` | `shallowReactive<ExpressionPresetContribution[]>` | 表达式预设 |
| `panelsIn(area)` | `PanelContribution[]` | 按 `order ?? 100` 升序返回某区域面板 |
| `sortedToolbarItems()` | `ToolbarItemContribution[]` | 按 order 排序的工具栏项副本 |
| `sortedEditorGroups(layer)` | `EditorGroupContribution[]` | 过滤 `when(layer)` 并按 order 排序 |
| `registerPanel(panel)` | `() => void` | 注册面板，返回注销函数 |
| `registerToolbarItem(item)` | `() => void` | 注册工具栏项 |
| `registerEditorGroup(group)` | `() => void` | 注册图层编辑器扩展分组 |
| `registerExpressionPreset(preset)` | `() => void` | 注册表达式预设 |

## 组件导出

| 组件 | 说明 |
| --- | --- |
| `Icon` | 统一内联 SVG 图标组件（Lucide 风格 24×24 线性图标，`name` 选择图标，`size` 控制尺寸，默认 `aria-hidden="true"`） |
| `FieldBlock` | 属性字段包装：标签、文档折叠按钮、操作插槽、错误与主体插槽；可见标签自动通过 `aria-labelledby` 关联主体内未显式命名的原生控件 |
| `SpecDoc` | 字段说明文档（Markdown 内联、枚举说明、SDK 支持表、Learn more）；支持 `docOverride` 本地化覆盖，SDK 支持表行标签经 `t(row.key)` 中文化 |
| `JsonLiteralInput` | JSON 字面量编辑 |
| `SpecValueInput` | 按 `FieldSpec` 分派到具体输入控件；第三十三轮起布尔控件仅在值严格为 `true` 时显示已勾选「是」，畸形真值（字符串、数字、对象、数组等）显示未勾选「否」并交由校验错误提示；第三十五轮起 `string` / `resolvedImage` / `formatted` 仅展示字符串值，数字/布尔/对象/数组畸形值显示为空（如 `text-field: 42` 不再显示 `42`）并支持编辑写回字符串；`text-font` 非数组畸形值显示空字体列表而不冒充规范默认字体栈（仅 `undefined` 保留默认栈）；`ArrayInput` 仅保留与槽位类型匹配的值，畸形元素按空槽处理且编辑后提交干净数组；第三十六轮起 `DynamicArrayInput` 按槽位类型与枚举白名单校验有效值（数字须为有限 number、枚举须命中选项、string/color/url 须为字符串），畸形项显示为空行或经 `EnumInput(allow-empty)` 显示「无值」下拉，编辑/添加/删除后过滤畸形项并写回干净数组 |
| `FontListInput` | 字体列表组合框（候选来自 `ctx.spec.fonts`）；支持可选 `defaultValue`，未设置 `modelValue` 时展示规范默认字体栈并允许直接编辑/删除；第三十五轮起仅将字符串项展示为字体，数组中的非字符串元素显示为空行而不是 `42`/`true`，任一次编辑过滤空行并写回纯字符串数组 |
| `SpritePicker` | 图标选择器：搜索、键盘导航、视口翻转、DPR 预览、最多渲染 80 项与空态/继续输入提示 |
| `JsonCodeEditor` | CodeMirror 6 JSON 编辑器（可配置 `lintType`：`json` / `style` / `layer` / `expression`，接入 `lintByType` 语义诊断与 lint gutter；`ariaLabel` 通过 `EditorView.contentAttributes` 写到 `.cm-content` 并随 prop 更新）；通过 `EditorState.phrases` 注入 `code-editor-phrases.ts` 中文折叠/搜索/诊断/补全短语 |
| `FunctionButtons` | 字面量右侧的函数/表达式转换按钮组 |
| `ExpressionProperty` | 表达式属性编辑器（CodeMirror + 撤销/删除 + 预设按钮） |
| `ZoomFunctionPanel` | zoom 函数面板 |
| `DataFunctionPanel` | 数据函数面板；第三十五轮起 `property` 仅展示字符串、停靠点 zoom 仅展示数字、分类输入值仅展示原始值，畸形对象/数组显示为空而不是 `[object Object]`/`NaN`；`stops` 非数组（如 `identity` 携带畸形 stops）时不渲染停靠点表格；编辑后写回干净函数 |
| `FieldFunction` | 属性值形态分派与转换入口 |
| `PropertyGroup` | 一组 paint/layout 属性 |
| `FilterEditor` | 完整过滤器编辑器（组合条件 + 简单条件） |
| `SingleFilterEditor` | 单个条件编辑 |
| `FilterBlock` | 图层过滤器折叠块 |
| `LayerEditor` | 图层属性编辑器（基础字段、折叠分组、属性筛选、扩展分组；头部菜单与筛选、范围滑块无障碍标签本地化；缺失 id 显示「未命名图层」并内联必填错误，缺失/未知 type 显示禁用「未知类型」占位项，非对象条目显示「无效的图层条目」说明与删除按钮；第三十二轮备注框仅渲染字符串 `metadata["maputnik:comment"]`，畸形 metadata/对象备注显示为空而不是 `[object Object]`，修改或清空时写回干净 `metadata` 对象或删除分组） |
| `LayerList` | 图层列表（分组、筛选、拖拽、行内操作；畸形图层安全行模型：`null`/非对象显示「无效图层」、缺 id/非字符串 id 显示「未命名图层」、缺失 type 显示「未知类型」，不参与前缀分组、禁用显隐/复制、可选中/删除，筛选匹配中文回退标签；第二十九轮根 `layers` 非数组时显示结构无效警告 `layer-list.invalid-root` 与空态，添加图层后重建合法数组并移除警告） |
| `ModalShell` | 弹窗外壳（支持 `footer` 插槽固定底栏；打开时聚焦对话框、Tab 在最顶层弹窗内循环、关闭后归还触发元素焦点） |
| `ModalSettings` | 样式设置弹窗（第三十三轮起根 `metadata` 为字符串/数组/数字/`null` 等非对象值时显示中文重建警告 `modal:settings.invalid-metadata`，`metadata` 与 `light` / `terrain` / `sky` / `transition` / `projection` computed 对畸形根分组统一回退空对象；第三十四轮起名称、所有者与全部访问令牌输入仅展示字符串值，畸形对象/数组/数字显示为空而不出现 `[object Object]`；编辑访问令牌、渲染器或任意样式分区时重建只含新属性的干净对象，不再展开 `"0"`/`"1"` 下标垃圾键；第三十五轮起 `terrain.source` 仅展示字符串值，对象/数组等畸形值显示为空而不出现 `[object Object]`，编辑后写回字符串并保留其它地形字段） |
| `ModalSources` | 数据源管理弹窗（数据源较多时提供筛选与计数；源 ID 查重按自有属性判断并明确拒绝 `__proto__`；第二十八轮支持畸形数据源容错：根 `sources` 非对象时显示结构无效警告 `modal:sources.invalid-root` 与空状态说明、新增数据源时重建合法 sources 对象，原始值/`null`/数组 source 条目显示「数据源条目无效（需要对象）」`source-invalid:<id>` 并可直接删除，未知 `type` 仍显示「不支持的数据源类型」，合法条目继续正常编辑） |
| `SourceTypeEditor` | 源类型与字段编辑；第三十四轮起 GeoJSON `cluster` / `lineMetrics` / `generateId` 仅在严格 `=== true` 时显示已勾选「是」，畸形真值（字符串/数字等）显示未勾选「否」，点击后写回 `true`；第三十六轮起 `tile_vector` / `tile_raster` 的 `minzoom` / `maxzoom` / `tileSize` 仅在有限数字时原样显示，缺省显示规范默认值（0 / 22 / 512），对象/字符串等畸形值显示为空并仅以占位符提示默认值，编辑后写回数值 |
| `ModalOpen` | 打开样式弹窗（结构校验拒绝畸形图层/source 条目） |
| `ModalExport` | 导出样式弹窗；第三十四轮起 `metadata` 非纯对象时回退空对象，访问令牌仅展示字符串值，畸形根 `name` 导出回退样式 ID / `style` 文件名且不抛错，生成 HTML 捕获异常并显示失败状态 |
| `ModalAddLayer` | 添加图层弹窗 |
| `ModalGlobalState` | 全局状态弹窗（底栏固定变量数量与添加按钮；变量 key 支持 `__proto__` 等原型属性名并保持行可见；第三十三轮起根 `state` 为字符串/数组/数字/`null` 等非对象值时显示中文重建警告 `modal:global-state.invalid-root` 与空态，不把字符串字符或数组元素展开成伪变量；点击添加变量后重建只含新变量的干净 `state` 并移除警告；第三十四轮起跳过原始值/`null`/数字/数组条目并显示列出无效 key 的中文重建警告 `modal:global-state.invalid-entries`，编辑或添加变量重建干净 `state` 时移除无效条目） |
| `ModalShortcuts` | 快捷键帮助弹窗（含 `g` 全局状态快捷键；方向键帽显示为 `↑/↓/←/→`，`Shift`/`+`/`-` 保持标准键名；可选 `renderer` prop 在 `ol` 下隐藏俯仰项并显示二维渲染器说明） |
| `ModalDebug` | 调试选项弹窗（标题按渲染器通过 `mapSettingsTitleKey()` 显示「MapLibre 设置 / Mapbox 设置 / OpenLayers 设置」，OSM 说明句使用中文全角句号；开关标签中文化并保留原始 `data-wd-key`） |
| `ModalCodeEditor` | 整份样式代码编辑器弹窗（`JsonCodeEditor` 固定 `lintType="style"`，通过 `lintStyle` 标出 style-spec 语义错误；提交前校验图层/source 条目结构，拒绝数组 `sources`、`null` 图层与原始值 source） |

### 组件接口约定

所有弹窗都不会自动渲染：应用按 `v-if="isModalOpen(...)"` 挂载，弹窗本身只声明数据 props 与 `close` 等事件（**没有** `open` prop；关闭时由应用卸载组件）。列表如下：

| 组件 | Props | Emits |
| --- | --- | --- |
| `ModalShell` | `title: string`、`size?: "sm" \| "md" \| "lg"`（默认 `md`）、`dataWdKey?: string`（关闭按钮派生 `<dataWdKey>.close-modal`）、`closeOnBackdrop?: boolean`（默认 `true`） | `close` |
| `ModalSettings` | `currentView?: { center: [number, number]; zoom: number; bearing?: number; pitch?: number }` | `close` |
| `ModalSources` / `ModalAddLayer` / `ModalGlobalState` / `ModalShortcuts` / `ModalCodeEditor` | 无 | `close` |
| `SourceTypeEditor` | `source: Record<string, any>`、`mode: SourceEditorMode` | `update:source(value)` |
| `ModalOpen` | `fileHandle?: FileSystemFileHandle \| null`、`url?: string`（支持 `v-model:url`） | `close`、`open(style, fileHandle?)`、`update:url(value)` |
| `ModalExport` | `maplibreVersion?: string`、`fileHandle?: FileSystemFileHandle \| null` | `close`、`set-file-handle(handle)` |
| `ModalDebug` | `debugOptions?: DebugOptions`、`view?: { center: [number, number]; zoom: number }`、`renderer?: string`（默认 `"mlgljs"`） | `close`、`update:debug(options)` |
| `FieldBlock` | `label?: string`、`fieldSpec?: FieldSpec`、`error?: string`、`wide?: boolean`、`highlightQuery?: string`（筛选命中高亮）、`keyHint?: string`（筛选时展示原始属性 key） | 无（使用 `actions` / 默认插槽） |
| `PropertyGroup` | `layer: StyleLayer`、`groupFields: string[]`、`errors?: MappedLayerErrors`、`highlightQuery?: string` | `change(group: "paint" \| "layout", property: string, value: unknown)` |
| `FilterEditor` / `SingleFilterEditor` | `filter`、`properties?`、`errors?` | `update:modelValue(filter)` |
| `ExpressionProperty` / `ZoomFunctionPanel` / `DataFunctionPanel` / `FieldFunction` | 属性名、`fieldSpec`、`modelValue` 等，并支持可选 `highlightQuery` 筛选高亮；`ExpressionProperty` 额外接收 `errors`、`canUndo`、`undoable` | `update:modelValue`；`ExpressionProperty` 还有 `undo`/`delete`/`focus`/`blur`，`ZoomFunctionPanel` 有 `convert-to-data`/`convert-to-expression`，`DataFunctionPanel` 有 `convert-to-expression` |
| `LayerList` / `LayerEditor` | 无 props，通过 `useCordis()` 读取 `ctx.style` / `ctx.spec` / `ctx.ui` 并响应事件 | 无 |

业务组件通常不接收 `ctx`，而是通过 `useCordis()` 获取；`SpecValueInput` / `FontListInput` / `SpritePicker` / `JsonCodeEditor` 等底层输入组件声明 `modelValue` 与 `update:modelValue`（部分额外支持 `ariaLabel`、`dataWdKey`、`fieldSpec`、`defaultValue` 等）。完整声明以各 `.vue` 文件的 `<script setup>` 为准。

### 大数据与多选项场景

- `AutocompleteInput` 最多渲染 200 个匹配项（`MAX_RENDERED_OPTIONS`），超出时在菜单底部固定显示「还有更多选项，请继续输入以缩小范围」及剩余数量；无匹配时显示 `role="status"` 的空态「没有匹配项」；方向键高亮项通过 `scrollIntoView({ block: "nearest" })` 自动滚动到可见区域，已暴露的 `role="combobox"` / `aria-controls` / `aria-activedescendant` 保持不变。
- `SpritePicker` 最多渲染 80 个匹配项（`MAX_VISIBLE_SPRITES`），同样提供剩余数量提示、无匹配空态与高亮项滚动可见，并补齐 `aria-autocomplete="list"`、`aria-controls`、`aria-activedescendant` 关联。
- `AutocompleteInput` 候选菜单展开时按 `Escape` 只关闭菜单，同时在 `keydown` 与配对的 `keyup` 上阻断冒泡，避免 `ModalShell`/`App.vue` 的全局 `Escape` 关闭所在弹窗；菜单已关闭时 `Escape` 正常冒泡以关闭弹窗。`SpritePicker` 的 `Escape` 关闭同样阻断 keydown 冒泡。
- `LayerList` 使用 `layer-list` 尺寸容器（`container-type: inline-size`）适配窄侧栏：宽度不超过 150px 时隐藏「折叠全部」按钮、把「添加图层」按钮收起为仅图标（按钮保留 `aria-label`/`title` 完整名称），并压缩快捷添加、筛选框与行内间距、隐藏行类型徽标，避免在 100px 最小侧栏宽度下横向溢出。
- `LayerList` 顶栏提供 `layer-list-filter`，按图层 id/type/source/source-layer 不区分大小写筛选并高亮命中片段（type 同时匹配原始值 `circle` 与中文类型名「圆」）；快速添加下拉选项与类型徽标通过 `formatLayerType()` 中文化（徽标 `title` 与可见文字同步使用中文类型名，校验错误徽标 `title` 与 `aria-label` 使用「{count} 个校验错误」）；筛选时计数徽标显示 `匹配数 / 总数` 并带 `aria-live="polite"`，自动展开匹配分组，禁用折叠全部与拖拽并隐藏拖拽手柄，无匹配时显示空态与 `layer-list-filter-reset` 清除按钮，`Escape` 清除后恢复原分组折叠状态并滚回当前选中图层；筛选变化时回到结果顶部，`Enter` 选中第一条匹配结果，`ArrowDown` 从筛选框进入结果首行，行内支持 `ArrowUp`/`ArrowDown`/`Home`/`End` 移动焦点；列表行启用 `content-visibility: auto`。
- `LayerEditor` 头部提供 `layer-editor-property-filter`，按基础字段 key/标签、分组标题/ID、属性名与本地化标签筛选并高亮命中片段；筛选时字段标签旁以 `.mut-field__key`/`.mut-function__key` 展示原始属性 key（`highlightQuery` 沿 `PropertyGroup`→`FieldFunction`→`FieldBlock`/`ExpressionProperty`/函数面板传递），自动展开匹配分组并禁用分组折叠，属性分组只渲染命中属性，无匹配时显示空态与 `layer-editor-property-filter-reset` 清除按钮，清空后恢复原折叠状态。
- `FieldBlock` 为可见标签生成稳定 id，并在挂载、`label` 变化与子节点变化时（`MutationObserver`）扫描主体插槽：跳过 hidden、已有 `aria-label` / `aria-labelledby` 或被 `<label>` 包裹的控件，其余 `input` / `select` / `textarea` 自动写入 `aria-labelledby`，使设置、数据源、添加图层、调试、导出、全局状态与图层编辑器的全部控件都有可访问名称。
- `ModalShell` 负责打开时聚焦对话框、Tab/Shift+Tab 在顶层弹窗内循环、卸载时归还触发元素焦点；`App.vue` 的 `Escape` keyup 仅在目标为可编辑控件或地图画布时失焦，避免误清除刚归还的按钮焦点。
- `JsonCodeEditor` 将 `ariaLabel` 写入 CodeMirror `.cm-content`；`ExpressionProperty` 传入字段标签，`LayerEditor` 的 JSON 编辑器传入 `JSON编辑器`，`SourceTypeEditor` 传入 `GeoJSON`，`ModalCodeEditor` 传入 `样式 JSON`。`LayerEditor` 在 JSON 编辑器上方显示 `layer-editor.json-error` 内联错误，数组或缺少字符串 `id`/`type` 的对象不会提交。；CodeMirror 搜索面板处理 Escape 时通过 `preventDefault()` 阻止弹窗关闭（`ModalShell` 与 `App` 的 keydown/keyup 均识别），只收起搜索面板。
- `ModalGlobalState` 使用 `ModalShell` 的 `footer` 插槽固定展示变量数量（`global-state-count`）与添加按钮；`ModalSources` 在数据源超过 3 个时显示 `modal:sources.filter` 吸顶筛选器、`mut-modal-section__count` 数量徽标（`aria-live="polite"`）与 `modal:sources.filter-reset` 空态清除按钮，并高亮数据源 ID 的命中片段；单个数据源卡片内的 GeoJSON 编辑器最大高度 200px。`ModalSettings` 与 `ModalGlobalState` 的根结构重建警告分别使用 `modal:settings.invalid-metadata` 与 `modal:global-state.invalid-root`（`role="alert"`、`.maputnik-modal-error`），在编辑元数据/样式分区或添加变量后即时消失。
- `ModalGlobalState` 状态行、`ModalSources` 数据源卡片、图层行与自动补全菜单项使用 `content-visibility: auto`；工具栏溢出菜单 `.mut-toolbar__menu` 设置 `max-height` 与 `overflow-y: auto` 以适应窄屏或大量菜单项。
- `ModalExport` 的保存状态区 `modal:export.status` 成功时使用 `role="status"`；`showSaveFilePicker` / `writeHandle` 抛出非 `AbortError` 异常（如权限拒绝）时显示「保存失败: <message>」与 `role="alert"`，并加 `.mut-modal-status--error` 错误色，后续成功保存会清除错误态；用户取消文件选择器（`AbortError`）保持静默。

## 浏览器下载辅助

```ts
export function downloadText(filename: string, content: string, mimeType?: string): void;
```

- 通过 Blob + 临时 `<a download>` 触发浏览器文件下载，创建后立即移除锚点，并**异步**调用 `URL.revokeObjectURL`（避免 Safari / Firefox 在下载真正开始前释放 object URL 导致下载失败）。
- `ModalExport` 与 `AppToolbar` 的快速下载 JSON 入口共用该工具；`AppToolbar` 还会先经 `serializeExportStyle()` / `exportBaseName()` 填充访问令牌并清理文件名。

## 插件导出

```ts
export const layerListPlugin: Plugin.Object;   // inject: ["ui"]，注册 LayerList 到 left（order 10）
export const layerEditorPlugin: Plugin.Object; // inject: ["ui"]，注册 LayerEditor 到 center（order 20）
```

## i18n

```ts
export const supportedLanguages: { zh: "简体中文" };
export type SupportedLanguage = "zh";
export const locale: Ref<SupportedLanguage>;
export function getLanguage(): SupportedLanguage;
export function setLanguage(language: string): boolean;
export function t(key: string, params?: Record<string, string | number>): string;
export const zh: Record<string, string>;
export function mapControlLocale(): Record<string, string>;
export function mapSettingsTitleKey(renderer: unknown): MapSettingsTitleKey;
export type MapSettingsTitleKey =
  | "Maplibre Settings"
  | "Mapbox Settings"
  | "OpenLayers Settings";
export function formatStyleErrorMessage(message: string, translate?: Translate): string;
export function formatJsonSyntaxError(message: string, translate?: Translate): string;
```

- `locale` 是响应式 ref，`setLanguage("zh")` 返回是否接受该语言。
- `t(key)` 读取当前语言词典，缺省回退到 `zh` 词典，再回退 key 本身；传入 `params` 时会把文案中的 `{name}` 与 `\{\{name\}\}` 占位符替换为对应值（缺失参数保留原占位符），用于「找到 2 个地点」「3 个校验错误」等动态文案。
- `mapSettingsTitleKey(renderer)` 通过 `rendererFromMetadata({ "maputnik:renderer": renderer })` 归一化后返回工具栏与调试弹窗共用的标题词条：`ol` → `OpenLayers Settings`，`mapboxgl`（含 `mapboxgl@1.13` 等内联写法）→ `Mapbox Settings`，其余回退 `Maplibre Settings`；调用方再用 `t()` 得到「MapLibre 设置 / Mapbox 设置 / OpenLayers 设置」。
- `formatStyleErrorMessage(message, translate?)` 将 MapLibre style-spec 校验、过滤器、函数与表达式错误折算为中文（覆盖基础类型/长度/范围/枚举、必填与未知属性、重复图层 ID、数据源与 `ref` 关系、glyphs/sprite/unicode/padding/projection/canvas、过滤器与表达式参数/类型/函数 stop 等模板；第二十五轮补齐参数化泛型 `array<T>` / `array<T, N>` 顶层解析、重载签名列表、分类函数多行提示、表达式解析与 `Could not parse ... from value`、未知变量、分支标签重复/非整数、插值类型/指数/贝塞尔/严格升序/字面量输入、array 断言、format、pitch/bearing 相机上下文、zoom 顶层限制、`Bare objects invalid`、数组越界与比较参数等错误，并将 `[0]:` / `[1][0]:` 前导下标纳入路径解析），保留错误路径（如 `layers[1].paint.circle-color`）与关键标识符；第二十六轮新增 rgba 通道越界模板（r/g/b 0–255、a 0–1），并支持对字段合并后的多行错误逐行翻译（保留每行子路径与分类提示）；第二十七轮新增 `constants have been deprecated as of v8` 中文模板「constants 字段自 v8 起已弃用」；第二十八轮新增 `sources` 路径错误中文化：根 `sources` → 「数据源：」模板（detail 参数）、条目 → 「数据源 '<id>'：」模板（id 与 detail 参数）、条目字段 → 「数据源 '<id>' 的字段 '<field>'：」模板（id、field 与 detail 参数）；未识别消息原样返回，供 `FieldBlock`、`FilterEditor`、`App` 底部错误栏、`JsonCodeEditor`、`ZoomFunctionPanel`、`DataFunctionPanel` 与 `formatMapErrorText` 共用。第三十一轮在 `translateTypePhrase` 中把 `, or ` 归一为 ` or `，使 `string, number, or boolean expected, null found` 翻译为「需要字符串、数字或布尔值，实际为空值」而不再残留英文 `or boolean`；`FilterEditor` 在表达式模式下把 `filter[n]` 错误聚合到 `filter` 字段并复用 `formatStyleErrorMessage` 内联展示，供畸形过滤器回退场景在字段下方显示中文错误。
- `formatJsonSyntaxError(message, translate?)` 将浏览器 `JSON.parse` 常见英文语法错误折算为中文并保留行列或字符位置，供代码编辑器 JSON 诊断、`ModalOpen` 本地/远程样式读取与 `AppToolbar` 样式导入错误复用；未识别消息原样返回。
- `mapControlLocale()` 生成 33 个地图控件本地化键值（MapLibre GL JS / Mapbox GL JS `locale` 选项的导航、版权、定位、全屏、比例尺、Logo、地图画布标题、交互拦截提示，以及 Vue 版缩放读数 `Zoom:`、OpenLayers 调试浮层 `Cursor:`/`Center:`/`Rotation:` 与 `Reset rotation`），应用入口把它作为 `MapService` 的 `controlLocale` 传入，四套引擎的按钮 `title`/`aria-label`、画布标题与缩放读数均显示中文。
- 词典文件位于 `packages/vue-ui/src/locales/zh.json`（当前 837 个 key，覆盖 10 种图层全部 99 个字段标签、全部 72 个 style-spec 枚举值的展示标签与 10 种图层类型名称，字段标签、枚举选项与表达式编辑器无障碍名称不再残留英文；枚举与图层类型通过 `labels.ts` 的 `enumOptionLabel()` / `formatLayerType()` 统一查词典，未收录值仍回退首字母大写，图层列表快速添加下拉与类型徽标同样中文化且筛选兼容中英文类型名）；`MapPreview`、`LayerList`、`AppToolbar` 中的可见文案与无障碍标签也统一走词典，界面操作控件全部使用 `Icon` 内联 SVG 图标（含 `rotate-ccw` 用于恢复表达式）；`ColorInput` 的取色对话框与滑块、`SpecValueInput` 未显式传 `ariaLabel` 时的字段默认名、`visibility` 枚举「显示/隐藏」、短枚举原生单选框（如 `点/线/线中心`、`地面/绝对`、`从不/始终/协作`）、`FieldBlock` 带字段名的文档按钮 `aria-label`/`title`、访问令牌字段中文标签与文档链接、字体列表带行号输入/移除名称、过滤器/动态数组/锚点/全局状态的带行号重复控件、数据源布尔复选框（可见「是/否」）与经纬度坐标无障碍名称同样使用本地化词典。新增 42 个 key 覆盖 CodeMirror 折叠/搜索/诊断/补全短语（`code-editor-phrases.ts` + `EditorState.phrases`）、设置投影/光源锚点、调试开关、数据源类型与切片方案标签、空白样式与全局状态空态说明；在此基础上再新增 33 个 key 覆盖地图控件本地化（导航/版权/定位/全屏/比例尺/Logo/画布标题、滚动缩放与触摸平移拦截提示、自定义缩放读数与 OpenLayers 调试浮层）；再新增 10 个 key：`Mapbox Settings` / `OpenLayers Settings` 两个渲染器标题、全角句点 `.` → `。`，以及 7 条地图错误提示模板（`Network request failed` / `Network request failed: {url}` / `Access denied (HTTP {status}): {url}` / `Resource not found (HTTP {status}): {url}` / `Too many requests (HTTP {status}): {url}` / `Server error (HTTP {status}): {url}` / `Resource request failed (HTTP {status}): {url}`）；本轮再新增 111 个 key（641 → 752）：100 个 style-spec 校验/表达式/函数错误模板与类型词条（含 `style-error.type.*` 及无效颜色值/数据表达式/缩放表达式补充词条），以及 11 个 JSON 语法错误与行列/位置占位符模板；`SpecDoc` 新增 `docOverride` 本地化覆盖与 SDK 行标签查词典；`ModalShell`/`App` 会忽略已被内部控件 `preventDefault()` 的 Escape keydown，CodeMirror 搜索面板按 Escape 仅关闭面板；本轮再新增 9 个 key（752 → 761）：函数类型 `Interpolate` / `Categorical` / `Interval` / `Exponential` / `Identity` 显示为「插值 / 分类 / 区间 / 指数 / 恒等」（`ZoomFunctionPanel` 与 `DataFunctionPanel` 复用 `enumOptionLabel()`，选项 value 仍为原始英文类型），旧式过滤器关键字运算符 `in` / `!in` / `has` / `!has` 显示为「属于 / 不属于 / 存在 / 不存在」（`SingleFilterEditor` 通过 `t(op)` 显示标签并保留原始运算符写回样式）。第二十四轮再新增 7 个 key（761 → 768）：属性文档 SDK 支持表行标签 `0-60 degrees` / `0-85 degrees` / `0-180 degrees` / `omit to use local fonts` 显示为「0–60 度 / 0–85 度 / 0–180 度 / 省略以使用本地字体」，状态值 `no` / `supported` / `wontfix` 显示为「否 / 支持 / 不计划支持」（`SpecDoc` 保留版本号与问题链接缩写）。第二十五轮再新增 51 个 key（768 → 819）：补充 `style-error.type.*`（`array<T>` / `array<T, N>` / collator / numberFormat / padding / numberArray / colorArray / projectionDefinition / variableAnchorOffsetCollection / error 等）及 raster-dem 自定义编码、resampling 冲突、表达式解析/插值/分支/变量/替换函数、format、相机上下文、数组越界等错误模板，并更新重载签名、自定义编码、不可插值类型与 raster-dem 图层类型文案。第二十六轮再新增 2 个 rgba 通道越界 key（819 → 821：`Invalid rgba value {value}: 'r', 'g', and 'b' must be between 0 and 255.` / `Invalid rgba value {value}: 'a' must be between 0 and 1.`）；`ZoomFunctionPanel` / `DataFunctionPanel` 接受字段 `error` 并复用 `formatStyleErrorMessage` 内联展示保留 `stops[n][m]` 子路径的错误，`.mut-field__error` / `.mut-inline-error` 增加 `white-space: pre-line` 以展示同字段多条错误。第二十七轮再新增 7 个 key（821 → 828）：`Unnamed layer` / `Unnamed` / `Unknown type` / `Invalid layer` / `Invalid layer entry`、无效图层条目说明句与 `constants` 弃用提示（`constants have been deprecated as of v8` → 「constants 字段自 v8 起已弃用」），`LayerList` / `LayerEditor` 对缺失 id/type 与非对象图层显示对应中文回退文案，`ModalAddLayer` 查重跳过非对象条目。第二十八轮再新增 5 个 key（828 → 833）：`Invalid source entry`、无效数据源结构说明句，以及 `Sources` / `Source` / `Source field` 三条数据源错误标签模板（使用 detail / id / field 占位符），`ModalSources` 对根 `sources` 非对象显示结构无效警告（`modal:sources.invalid-root`）并支持新增数据源重建，对原始值/`null`/数组条目显示「数据源条目无效（需要对象）」（`source-invalid:<id>`）并可直接删除。第二十九轮再新增 1 个 key（833 → 834）：无效图层结构说明句，`LayerList` 对根 `layers` 非数组显示结构无效警告（`layer-list.invalid-root`）并支持添加图层重建列表。第三十轮未新增词典 key（仍为 834 个），根 `version` 与根级字段校验错误复用现有必填、枚举与类型模板中文化。第三十三轮再新增 2 个 key（834 → 836）：`ModalSettings` 的根 `metadata` 无效并编辑重建说明句（`modal:settings.invalid-metadata`）与 `ModalGlobalState` 的根 `state` 无效并添加重建说明句（`modal:global-state.invalid-root`）。第三十四轮再新增 1 个 key（836 → 837）：`ModalGlobalState` 条目级畸形重建警告说明句（`modal:global-state.invalid-entries`，列出无效条目 key 并说明编辑/添加将重建 state 与移除无效条目）。

## 样式入口

```ts
import "@maputnik/vue-ui/style.css";
```

对应 `packages/vue-ui/src/styles/index.css`，全部类名带 `mut-` 前缀。应用还需自行引入地图引擎 CSS：

```ts
import "maplibre-gl/dist/maplibre-gl.css";
import "mapbox-gl/dist/mapbox-gl.css";
import "ol/ol.css";
```

## 插件编写示例

```ts
import type { Plugin } from "cordis";
import { defineComponent, h } from "vue";
import { useCordis } from "@maputnik/vue-ui";

const LayerInfoPanel = defineComponent({
  setup() {
    const ctx = useCordis();
    return () => h("div", `当前样式：${ctx.style.style.name}`);
  },
});

export const layerInfoPlugin: Plugin.Object = {
  name: "layer-info",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "layer-info",
      area: "right",
      title: "样式信息",
      order: 50,
      component: LayerInfoPanel,
    }));
  },
};
```

## 测试工具

`@maputnik/vue-ui` 源码中提供 `test-utils.ts`（不通过包入口导出，测试直接相对路径导入）：

```ts
createTestContext(initialStyle?: StyleSpecificationWithId): Context;
mountWithCordis(
  component: Component,
  ctx: Context,
  options?: {
    props?: Record<string, unknown>;
    slots?: Record<string, unknown>;
    stubs?: GlobalMountOptions["stubs"];
  },
): VueWrapper;
```

`createTestContext` 注册 `SpecService`、`StyleService`（默认使用最小测试样式 `testStyle()`）与 `UiService`；`mountWithCordis` 通过 `vueCordisPlugin` 注入 Context 并挂载组件。测试工具不通过包入口导出，详见 [测试策略与 React 对齐](/design/testing/)。
