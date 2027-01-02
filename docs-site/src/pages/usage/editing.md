---
title: "图层、属性与数据源"
description: "图层、paint/layout 属性、表达式/函数、过滤器、数据源、样式设置与全局状态编辑指南。"
---

# 图层、属性与数据源

本页按编辑对象说明 Vue 版编辑器提供的全部编辑入口。所有修改都会经过 `ctx.style`（StyleService）的统一提交流程，因此每一步都会同步触发校验、地图预览更新、持久化与撤销历史。

## 图层操作

### 添加与删除

- **添加**：点击图层列表顶部 **Add Layer**，在弹窗中选择图层类型（只列出当前 style-spec 支持的图层类型，选项中文显示为「背景 / 填充 / 线 / 符号 / 栅格 / 圆 / 三维填充 / 热力图 / 山体阴影 / 颜色浮雕」，`value` 仍为规范原始类型）、填写唯一 ID、选择兼容的数据源；图层列表左上角的快捷添加下拉同样使用中文类型名；除 `background` 外都必须选数据源；除 `background` / `raster` / `hillshade` / `color-relief` 外显示 `source-layer`（含 `heatmap`：使用 vector 源时自动选首个 vector layer，使用 GeoJSON 源时可留空）。
- **类型显示与筛选**：图层行右侧类型徽标显示中文类型名（鼠标悬停 `title` 同步显示中文类型名，如「填充」「符号」；校验错误徽标提示「N 个校验错误」）；图层筛选框既可按中文类型名（如「圆」「符号」）也可按原始英文类型值（如 `circle`、`symbol`）匹配并高亮。
- **删除 / 复制 / 显隐 / 移动**：使用图层行内按钮或图层编辑器头部的 **Layer options** 菜单。复制出的副本 ID 默认追加 `-copy`；若已存在则依次使用 `-copy-2`、`-copy-3`…，不会产生重复图层 ID。
- **拖拽排序**：在图层列表中拖拽行手柄；`ctx.style.moveLayer({ oldIndex, newIndex })` 不仅修正选中索引，还能在拖动其他图层跨过选中项时保持同一选中图层（ID 不变）。
- **重命名**：在图层编辑器 ID 字段修改；重名或非法 ID 会在字段与消息面板给出校验错误。

### 基础字段

| 字段 | 说明 |
| --- | --- |
| 图层 ID | 样式内唯一；重复时会在字段下方报错 |
| 图层类型 | 选项按中文图层类型展示（背景/填充/线/符号/栅格/圆/三维填充/热力图/山体阴影/颜色浮雕），切换类型时自动清理新类型不支持的 paint / layout 属性与过滤器 |
| 数据源 | 组合框自动补全，列出样式中所有 source 及 `source-layer` 目录 |
| source-layer | 除 `background` / `raster` / `hillshade` / `color-relief` 外的图层可用（含 `heatmap`；vector 源必须提供，GeoJSON 源可留空）；候选项来自 TileJSON 与地图运行时探测结果的并集 |
| Min / Max zoom | 范围滑块 + 数字输入，`data-wd-key` 为 `min-zoom` / `max-zoom` 及 `.input` 后缀 |
| 备注（comment） | 写入图层 metadata `maputnik:comment`，键名 `layer-comment` |
| 过滤器 | 见下文「过滤器」 |
| 绘制属性 / 布局属性 | 按 `ctx.spec` 的定义分组渲染，见下文「属性输入」 |
| JSON 编辑器 | 直接编辑当前图层 JSON，带 `lintByType` 语义诊断；提交前要求是包含字符串 `id` 与 `type` 的对象，数组或缺少必需字段时显示 `layer-editor.json-error` 且不修改图层 |

### 图层扩展分组

插件可以通过 `ctx.ui.registerEditorGroup({ id, title, order, when(layer), component, props(layer) })` 向图层编辑器追加自定义分组：

- 分组头带 `data-wd-key="layer-editor-group:<title>"`。
- `when(layer)` 返回 `false` 时该分组隐藏。
- `props(layer)` 返回值作为组件 props 传入，组件可通过 `useCordis()` 访问 `ctx.style` / `ctx.spec` / `ctx.map`。

## 属性输入

`SpecValueInput.vue` 根据字段规范（`FieldSpec.type` 等）分派到对应的输入控件，组件全部带 `spec-field:<field>` / `spec-field-input:<field>` 键名（由 `FieldBlock` 统一包装）：

| 规范类型 | 输入控件 | 行为要点 |
| --- | --- | --- |
| `number` | `NumberInput` | `type="text" inputmode="decimal"` 草稿输入：保留 `"0."`、越界文本等草稿，仅合法值实时提交，失焦规范化或恢复；范围字段（如 zoom）同时渲染滑块与文本框，按步长吸附，键盘 ±步长，滑块无障碍名称带本地化「范围」后缀 |
| `boolean` | 开关/复选框 | 未设置时显示规范默认值，可见状态文本为「是/否」，无障碍名称使用本地化字段标签；提交写入显式布尔值 |
| 短 `enum` | 原生单选框组 | 选项 ≤ 3 且标签总长 ≤ 20 时使用原生 radio 单选框，例如图层可见性「显示 / 隐藏」、布局位置「点 / 线 / 线中心」、高度锚点「地面 / 绝对」、排序键「自动 / 视口 Y / 源」、文本转换「无 / 大写 / 小写」、重叠「从不 / 始终 / 协作」；支持方向键在组内切换 |
| 长 `enum` | 原生下拉选择 | 无空选项，按规范枚举值渲染并全部中文化（如文本对齐「自动 / 左 / 中心 / 右」、旋转对齐「地图 / 视口 / 视口字形 / 自动」、图层对齐「地图 / 视口」、文本适配「无 / 宽度 / 高度 / 宽高」） |
| `color` | `ColorInput` | 色块 + 文本联动，支持 `#rgb` 短 hex 展开；点击色块/输入或按 `Enter`/`ArrowDown` 打开取色对话框（`role="dialog"`），焦点进入饱和度/明度面板，可按 `Tab` 依次到色相、透明度与 HEX/R/G/B/A；饱和度/明度用方向键（Shift 10 步），色相/透明度支持方向键、`Shift`、`Home`/`End`、`PageUp`/`PageDown`；面板输入框按 `Enter` 或任意处按 `Escape` 关闭并归还颜色输入焦点；支持遮罩关闭、视口边界钳制与 RTL 定位 |
| 固定数组 | `ArrayInput` | 仅在全部槽位填写完整时提交；未完成时保留各槽位草稿，父组件回传 `undefined` 不清空；槽位无障碍名称为「字段名 序号」或传入的 `itemAriaLabels`（如「左上角坐标 经度」）；仅保留与槽位类型匹配的值，畸形元素按空槽显示并在编辑后提交干净数组 |
| 动态数组 | `DynamicArrayInput` | 按元素类型（number / string / url / enum / color）渲染行，支持增删；删空提交 `undefined`；enum 选项同样中文化（如 `text-writing-mode` 的「水平 / 垂直」）；行输入与删除按钮名称带行号（如「移除数组项目 1」） |
| 锚点偏移集合 | `VariableAnchorOffsetCollectionInput` | 成对编辑锚点与偏移，锚点选项中文化为「中心 / 左 / 右 / 顶部 / 底部 / 左上 / 右上 / 左下 / 右下」，行内控件使用本地化的「… 第 N 行锚点/第 N 行 X 偏移/第 N 行 Y 偏移」名称，删除按钮带行号 |
| 字体列表 | `FontListInput` | 组合框自动补全，候选项来自 `ctx.spec.fonts`（由 glyphs metadata 动态注入）；输入框名称为「字体 1」等带行号的本地化名称，移除按钮为「移除字体 N」；未显式设置 `text-font` 时按规范 `default` 展示可编辑的默认字体栈（如 `Open Sans Regular` / `Arial Unicode MS Regular`），只有实际编辑或删除后才写回 `layout.text-font`；畸形数组中的非字符串项显示为空行而不是 `42`/`true`，任一次编辑过滤畸形项并写回纯字符串数组，非数组畸形 `text-font` 显示空列表而不冒充默认字体栈 |
| 图标（sprite） | `SpritePicker` | 下拉搜索 + 键盘循环（上下/Enter/Escape/Tab）、空间不足向上翻转、36px 固定预览并适配 DPR 图集 |
| 字符串 | 普通输入或 `AutocompleteInput` | 支持组合框自动补全（来源/字段等），大小写不敏感过滤、方向键高亮、Enter 选择、Escape/Tab/外部点击关闭；候选菜单展开时按 `Escape` 只关闭菜单并拦截对应的 keyup，不会连带关闭所在弹窗，再次按 `Escape` 才关闭弹窗；`string` / `resolvedImage` / `formatted` 仅展示字符串值，数字/布尔/对象/数组畸形值显示为空而不是强转文本（如 `text-field: 42` 显示为空） |
| URL 字符串 | `UrlInput` | 输入时实时做协议 / CORS 校验并派发 `input`，失焦或 Enter 才提交 `update:modelValue` |
| 复杂字面量 | `JsonLiteralInput` | 直接编辑 JSON 字面量 |

每个字段由 `FieldBlock.vue` 包装：标签、文档折叠按钮（`field-doc-button-<label>`，无障碍名称与 `title` 为「展开属性文档：字段名」/「收起属性文档：字段名」，随展开状态同步）、操作插槽、错误提示与主体插槽。可见标签带稳定 id，并自动为插槽内未显式命名的 `input` / `select` / `textarea` 写入 `aria-labelledby`（已有 `aria-label` / `aria-labelledby`、被 `<label>` 包裹或 hidden 的控件不覆盖；动态控件由 `MutationObserver` 补齐）。文档内容来自 `SpecDoc.vue`：内联 Markdown 链接/代码/加粗、枚举值说明、SDK 支持表与 Learn more 链接。

设置弹窗的投影（「未定义 / 墨卡托 / 地球 / 垂直透视」）与光源锚点（「无值 / 地图 / 视口」）、调试弹窗开关（「显示瓦片边界 / 显示碰撞框 / 显示过度绘制检查 / 调试工具箱」）、数据源/添加图层占位符、数据源类型与切片方案、打开样式画廊「空白样式」、全局状态空态说明及 CodeMirror 折叠/搜索面板提示均已中文化；CodeMirror 搜索面板内按 Escape 仅关闭搜索面板，不关闭所在弹窗。校验栏、字段内联错误与代码编辑器语义诊断中的 style-spec/表达式/函数错误统一经 `formatStyleErrorMessage()` 中文化；第二十五轮补齐参数化数组与重载签名、表达式解析/插值/变量/分支、format、pitch/bearing 相机上下文、raster-dem 自定义编码与 resampling 冲突等模板，保留原始错误路径与关键标识符；第二十六轮补齐 rgba 通道越界提示，缩放/数据函数面板内联显示保留 `stops[n][m]` 子路径的错误，底部错误栏不再丢失嵌套路径；第二十七轮补充畸形/缺字段图层容错：底部错误栏映射并中文化 `layers[i]` 根级错误（缺少 `id`/`type`/`source` 定位到对应字段或图层），`constants` 字段自 v8 起弃用提示中文化，字段内联错误在补齐 id/type 后即时消失，含 `null`/原始值/缺 id/缺 type 图层的样式可正常加载、选中、修复或删除而不崩溃，地图预览只剔除结构性无效图层并继续渲染其余有效图层。第二十八轮补充畸形 `sources` 错误中文化：底部错误栏把根 `sources` 错误显示为「数据源：需要对象，实际为空值/数组/字符串」或「缺少必填属性 "sources"」，把无效条目与字段显示为「数据源 'bad'：需要对象，实际为数字」「数据源 'bad' 的字段 'type'：需要以下值之一：…」，预览副本剔除无效 source 及引用它的图层并保留其余合法图层与背景。

## 函数与表达式

字段值可以是字面量、zoom 函数、数据函数、表达式（以及高程 elevation 函数）。`FieldFunction.vue` 根据当前值形态分派，并在字面量右侧通过 `FunctionButtons.vue` 按字段规范提供转换按钮：

- 转为表达式（`convert-to-expression`，表达式参数包含 `zoom` 时显示）
- 转为数据函数（`convert-to-data-function`，字段为 `data-driven` 时显示）
- 转为 zoom 函数（`convert-to-zoom-function`）
- 转为高程函数（`make-elevation-function`，表达式参数包含 `elevation` 且不含 `zoom` 时显示）

### Zoom 函数面板

`ZoomFunctionPanel.vue` 支持：

- 函数类型：默认 `interpolate`；对可数据驱动的字段，下拉列出 `interpolate` / `categorical` / `interval` / `exponential` / `identity`（由 `getZoomFunctionTypes` 决定），选择非 `interpolate` 类型会触发 `convert-to-data` 转为数据函数
- `base` 参数（`function-base` 与嵌套 `spec-field:base` / `spec-field-input:base`）
- zoom 停靠点表：增、删、改（缩放级别与输出值）；按 zoom 重排时行跟随停靠点移动，`0`/`false`/空串输出在函数互转时保持不变
- 转为数据函数（`convert-to-data`）/ 转为表达式（`convert-to-expression`）按钮

行包装块使用 `function-type` / `function-base` 键名，与 React 版结构一致。

### 数据函数面板

`DataFunctionPanel.vue` 支持：

- 函数类型：`getDataFunctionTypes` 返回 `categorical` / `interval` / `identity`；若字段支持插值则额外提供 `interpolate` 与 `exponential`，选择 `interpolate` 会触发 `convert-to-zoom` 转为 zoom 函数
- `base`（`identity` 类型隐藏）、`property`（要素属性名，`function-property`）、`default`（默认值，`function-default`）
- 停靠点表：属性值 → 输出值，可增删改；按 zoom 重排时行跟随停靠点移动，`default` 为 `0`/`false` 时保留；字面量 `0`/`false`/空串转数据函数或缩放函数时不会被规范默认值替换
- 转为表达式（`convert-to-expression`）按钮

`property` 输入带自动补全：当前图层 source 有字段目录（TileJSON 元数据或运行时探测字段）时使用组合框（`AutocompleteInput`）实时过滤候选项；没有字段目录时退化为普通文本输入。第三十五轮起，畸形数据函数中非字符串 `property`、非数字停靠点 zoom、非原始值分类输入值与非字符串输出在面板中显示为空而不是 `[object Object]`/`NaN`，`stops` 非数组时（如 `identity` 数据函数携带畸形 stops）不渲染停靠点表格，编辑后写回干净字段。

### 表达式编辑器

`ExpressionProperty.vue` 使用 CodeMirror 6 的 `JsonCodeEditor(lintType="expression")`：

- JSON 语法与 `lintByType` / `lintExpression` 语义诊断、lint gutter；CodeMirror 内容区 `.cm-content` 的 `aria-label` 使用当前属性字段标签（如「背景色」），方便读屏用户确认正在编辑的属性。
- 撤销表达式（`undo-expression`）与删除表达式（`delete-expression`）；无默认值属性转表达式时会生成类型安全的合法 literal 占位（颜色 `#000000`、数字 `0`、枚举首个值、`resolvedImage` 空串、带选项的数组取首项、普通数组 `[1, 1]`、`variableAnchorOffsetCollection` 为 `["center", [0, 0]]`），不会出现非法的 `["literal", null]`，撤销可正常恢复占位字面量，删除回退到样式规范默认值。
- 10 种图层共 159 个规范字段中，142 个带表达式/高程转换按钮（`FunctionButtons` 按 `zoom` / `elevation` 参数决定）；其余 17 个字段（各类型 `visibility`、`fill-layer-blend`、`line-layer-blend`、`line-gradient`、`heatmap-color`、`heatmap-geometry-mode`、`fill-extrusion-rounded-corner-distance`、`raster-layer-blend`）与 React 版一致不显示转换按钮。
- 预设按钮区：渲染 `ctx.ui.expressionPresets` 中通过 `supports(fieldSpec)`（未提供时始终显示）过滤后的预设，点击后调用 `preset.build(fieldSpec)` 并写回表达式值。应用内置「随缩放渐变」「按 kind 匹配」「读取 name 字段」三个示例预设：数值渐变输出限制在 `minimum`/`maximum` 范围内且仅对 `number`/`color` 显示；「按 kind 匹配」仅对 `data-driven` 颜色属性显示；「读取 name 字段」仅对 `data-driven` 属性显示，避免给常量或数值属性生成校验失败的表达式。

## 过滤器

过滤器编辑由 `FilterEditor.vue`、`SingleFilterEditor.vue` 与 `FilterBlock.vue` 组成：

- 简单条件：属性名（组合框自动补全，来自当前 source 字段目录，占位符「属性」）＋ 操作符（`==`、`!=`、`<`、`<=`、`>`、`>=`、`in`、`!in`、`has`、`!has` 等）＋ 值；每行控件无障碍名称为「过滤器 N 属性/运算符/值」，删除按钮为「删除过滤器块 N」。
- 组合条件：`all` / `any` / `none` 组合，支持嵌套。
- 嵌套或复杂过滤器会提示并可转换为表达式过滤器（`filter-convert-to-expression`），也支持从旧式 `has` / `!has` 写法的迁移提示。
- 图层级别入口为图层编辑器中的过滤器折叠分组（`layer-filter-button`）。

## 数据源（Sources）

工具栏 `nav:sources` 打开 `ModalSources.vue`，左侧为已定义数据源列表（`source-item:<id>`、`source-delete:<id>`），右侧为源类型编辑器 `SourceTypeEditor.vue`。

支持的源类型与模式：

| 源类型 | 可填字段 | 说明 |
| --- | --- | --- |
| TileJSON | URL | 通过 TileJSON 端点获取瓦片与矢量图层目录 |
| Tile URLs | `tiles` URL 列表、minzoom / maxzoom、scheme、tileSize | 多个瓦片 URL 可增删（`source-tile-url` / `source-tile-url-add`）；Raster DEM (XYZ URLs) 按 style-spec 不显示 `scheme`，默认 `tileSize` 为 512 |
| PMTiles | `.pmtiles` 或 `pmtiles://` URL | 源目录与源编辑器都识别两种写法；样式预览由各引擎后端特殊处理（见引擎文档） |
| GeoJSON | URL 或内联 JSON（`geojson_json`）、cluster、clusterRadius 等 | 内联 JSON 通过文本编辑；新建时默认 `data: ""` 仍显示 JSON 编辑器，不会被误判为 URL 编辑器 |
| Image | 图片 URL、coordinates | 单张图片叠加 |
| Video | 视频 URL 列表、coordinates | 多个视频 URL 可增删（`source-video-url` / `source-video-url-add`） |

数据源新增表单的 ID/类型输入使用本地化的「源ID」「源类型」名称；GeoJSON 复选框（聚合/线条度量/生成要素 ID）带本地化无障碍名称并显示「是/否」，图片/视频坐标输入带「左上角坐标 经度/纬度」等本地化名称。

通用选项：

- 源 ID 唯一性校验与 URL 校验。
- Feature ID 字段映射：`source-promote-id` / `source-promote-id-mapping`（字段块包装结构与 React 版一致）。
- Line metrics：`source-line-metrics`。
- Generate ID：`source-generate-id`。
- 新建数据源切换类型时只在同类模式间复用字段：`tilejson_*` 的 `url`、`tile_*` 的 `tiles` / 缩放 / `scheme` / `tileSize`、`geojson_json` 的 `cluster` 等；不会把 `url` 与 `tiles` 混入同一 source；编辑已有源不会把目录字段写回样式。

保存后通过 `ctx.style.addSource` / `changeSource` / `deleteSource` 提交；添加新源时按自有属性判断 ID 是否已存在（允许 `toString` 等原型链同名 ID，再次添加才判重），保留名 `__proto__` 会以明确文案拒绝。

第二十八轮补充畸形 `sources` 容错：当样式根 `sources` 为 `null`、数组、字符串或缺失时，编辑器保留原样式与校验错误，数据源弹窗显示「当前样式的数据源结构无效（需要对象）」警告（`modal:sources.invalid-root`）与空状态，新增数据源会重建合法对象；当 source 条目为原始值/`null`/数组时，对应卡片显示「数据源条目无效（需要对象）」提示（`source-invalid:<id>`）与删除按钮，未知 `type` 仍显示「不支持的数据源类型」，合法数据源与其他有效图层继续渲染，删除全部无效条目或补齐修复后校验恢复通过。

第二十九轮补充根级 `layers` 容错与空白样式持久化：当样式根 `layers` 为 `null`、对象、字符串、数字或缺失时，编辑器保留用户样式与原始畸形值（不再回退演示样式），图层列表为空并显示「当前样式的图层结构无效（需要数组）」警告（`layer-list.invalid-root`），底部错误栏显示中文校验错误（如 `layers: 需要数组，实际为空值` / `缺少必填属性 "layers"`），地图预览以背景占位继续显示且检查器模式不崩溃；点击快速添加图层会重建合法 `layers` 数组并清空警告与错误，也可在代码编辑器中修复。合法空白样式（`layers: []`）、通过工具栏「新建空白样式」创建或删除最后一个图层得到的空白样式，刷新后都会保持空白与空状态，不再被演示样式覆盖。

第三十轮补充根级 `version` 与根字段容错：样式根 `version` 缺失、为 `null`、字符串、非 8 数字或对象时，编辑器保留用户样式、图层列表与本地存储原值（刷新不再回退演示样式），底部错误栏显示中文校验错误（`缺少必填属性 "version"` / `version: 需要以下值之一：[8]，实际为 …`）；`center`、`zoom`、`bearing`、`pitch`、`name`、`glyphs`、`sprite` 与 `light` / `terrain` / `sky` / `transition` / `projection` 等根字段或根子对象出现非法值时，同样保留原始值与原样式并显示中文错误，但地图预览副本会忽略无效根字段/子对象（`buildDirtyStyle` 归一 `version: 8` 并清理错误路径），预览不再出现引擎错误条且合法图层继续渲染；在代码编辑器中进行任意编辑会按现有行为写入 `version: 8` 并清空相关错误。

第三十一轮补充畸形过滤器容错：当图层的 `filter` 结构非法（例如 `["all", {"a": 1}]`、`["all", null]`、`["all", "bad"]`、`["any", 123]`、`["none", []]` 或 `["==", 123, "x"]`）时，过滤器区域自动回退到表达式编辑器并保留原始 JSON，不再误判为旧式可视化过滤器而抛出异常；字段下方与底部错误栏同步显示中文校验错误（包括「需要字符串、数字或布尔值，实际为空值」这类复合类型提示），地图预览显示「预览已忽略无效属性」并继续渲染其他合法图层；删除无效表达式可恢复默认 `["all"]` 并通过校验，合法旧式过滤器仍使用可视化面板。

第三十二轮补充畸形属性分组容错：当图层的 `paint`、`layout` 或 `metadata` 被写成非对象（例如字符串 `"bad"`、数组 `["bad"]`）时，加载阶段保留原始样式并在底部错误栏显示中文校验错误（如「图层 'water'：需要对象，实际为字符串」）；随后编辑任一绘制/布局属性、切换显隐、修改或清空备注、切换图层类型时，编辑器会丢弃无法解析的畸形分组并只写回新属性，不再把字符串/数组下标展开成 `"0"`、`"1"`、`"2"` 等未知属性，校验随之恢复通过；畸形 `metadata` 的备注框显示为空，不会出现 `[object Object]`。

第三十三轮补充畸形根 `metadata`、样式分区、`state` 与布尔值容错：当样式根 `metadata` 为字符串、数组、数字或 `null` 时，加载阶段保留原值（此时 style-spec 不会报错），样式设置弹窗顶部显示「当前样式的 metadata 结构无效（需要对象）。编辑访问令牌或渲染器将重建 metadata，也可在代码编辑器中修复。」的中文警告；编辑访问令牌或切换渲染器后 `metadata` 重建为只含新字段的干净对象，不再把字符串字符或数组元素展开成 `"0"`、`"1"` 垃圾键。根 `light`、`terrain`、`sky`、`transition`、`projection` 为畸形值时加载保留原值并显示中文对象校验错误，地图预览继续渲染；在样式设置逐项编辑后会重建为只含新属性的干净分区并恢复校验通过。根 `state` 为畸形值时全局状态弹窗显示「当前样式的 state 结构无效（需要对象）。添加变量将重建 state，也可在代码编辑器中修复。」警告与空态，不再把字符串字符/数组元素展开为伪变量；点击添加变量后重建只含新变量的干净 `state`。图层布尔属性（如 `fill-antialias`）为 `"bad"`、`1` 等非布尔真值时，复选框保持未勾选「否」而不再错误显示为勾选「是」，校验栏与字段下方显示中文「需要布尔值，实际为字符串/数字」错误；点击复选框即写回合法布尔值并恢复校验通过。

第三十四轮补充畸形样式名、访问令牌、数据源布尔字段、动态字符串数组与全局状态条目容错：根 `name` 为对象、数字或数组时，工具栏不再显示 JSON 或 `[object Object]` 而回退显示样式 ID（无有效 ID 时显示「未命名样式」），样式设置弹窗的名称/所有者/访问令牌输入仅展示字符串值，畸形值显示为空；保存 JSON、生成 HTML 与工具栏快速下载会回退使用样式 ID 或 `style` 作为文件名（缺少样式名时 HTML `<title>` 为 `Map`）且不再抛出 `TypeError`，写入合法名称后恢复字符串显示并清除 name 错误。`metadata` 中的访问令牌或 `maputnik:mapbox_access_token` 为对象/数组等畸形值时输入框为空，点击令牌输入写回字符串后重建干净值。GeoJSON 数据源的 `cluster`、`lineMetrics`、`generateId` 为 `"bad"`、`1` 等非布尔真值时，复选框显示未勾选「否」而非「是」，点击后写回合法 `true` 并恢复校验通过。视频源 `urls` 等字符串数组包含对象元素时对应输入框显示为空，不再显示 `[object Object]`，编辑为合法字符串后校验通过。根 `state` 中的原始值、`null`、数字或数组条目不再显示为空白变量，全局状态弹窗仅显示合法对象条目并显示列出无效 key 的中文重建警告，编辑或添加变量时重建干净 `state` 并移除无效条目。

第三十五轮补充畸形数据函数、字符串/字体数组与地形字段容错：数据函数（如 `fill-opacity`）的 `property` 为对象、停靠点 `zoom` 为对象、分类输入值为对象、`default` 或输出为对象时，面板对应输入框显示为空而不是 `[object Object]` 或 `NaN`，底部与地图预览保留中文校验错误，逐项编辑后写回干净函数（`property=kind`、`stops=alpha→0.8 / b→0.5`、`default=0.8`）并清除该图层错误；`text-field: 42` 显示为空而不是 `42`，`text-font: ["Arial", 42, true]` 显示 `Arial` 加两个空行而不是 `42`/`true`，编辑后写回字符串与 `["Arial", "Noto Sans"]` 并清除对应校验错误；样式设置 `terrain.source` 为对象、`exaggeration` 为字符串时两个输入框均为空（`exaggeration` 仅显示规范默认占位 `1`）而不出现 `[object Object]`，编辑后写回 `{ source: "dem", exaggeration: 1.5 }` 并清空底部校验错误。

第三十六轮补充畸形动态数组与瓦片源数字字段容错：动态数字/字符串/颜色/枚举数组（如 `line-dasharray: [1, "bad", 4, true]`、`text-variable-anchor: ["center", "bad", 42]`、`text-writing-mode: ["horizontal", "bad", 1]`）中的畸形项显示为空行，枚举项显示「无值」且不回退首项，不再伪装为合法值；点击编辑、添加或删除任一值时会过滤畸形项并写回干净数组（`[1, 4, 0]`、`["left", "center"]`、`["vertical", "horizontal"]`）并清除对应中文校验错误。瓦片数据源的 `minzoom`、`maxzoom`、`tileSize` 对对象/字符串等畸形值显示为空并仅以占位符提示规范默认值 `0`/`22`/`512`，不再把损坏值伪装为默认数字；畸形 `tiles` 项显示空行，点击「添加值」仅保留字符串项、过滤数字/布尔/对象；编辑数字字段后写回真实数值并同步清除源错误。

对于导入或程序化构造的样式，若 source / layer ID 或图层 `source` 引用与 `Object.prototype` 属性同名（如 `__proto__`、`constructor`、`toString`），MapLibre、Mapbox 与 OpenLayers 预览都会在内部改用 `__maputnik_source_*` / `__maputnik_layer_*` 安全别名渲染（仅 source ID 不安全时也会同步改写图层 `source` 引用），避免引擎内部普通对象键冲突；图层列表、校验、地图点击/悬停弹窗、检查器、要素查询、样式刷新后的预览与源字段自动补全仍使用并显示原始 ID，保存与导出也保留原始 ID。注意：OpenLayers 与 Mapbox GL JS 1.13 / 1.13-webgl2 的底层依赖仍不支持与 `Object.prototype` 同名的矢量 `source-layer`（瓦片层名），这类图层请切换 MapLibre 或 Mapbox GL JS v3 预览。

地图要素/检查器属性弹窗的标题显示要素来源：`source`，矢量瓦片图层显示 `source: source-layer`；GeoJSON 等没有 `source-layer` 的图层只显示 `source`，不会残留孤立冒号。

## 样式设置（Style Settings）

工具栏 `nav:settings` 或 `s` 打开 `ModalSettings.vue`，包含：

- 样式基础信息：`name`、`owner`（映射到 `metadata`）、`glyphs`、`sprite`。
- 地图视图：`center`、`zoom`、`bearing`、`pitch`、`roll`，以及「从当前地图视图同步」按钮 `modal:settings.view-from-map`。
- 光照与天空 / 雾效（`light-*`、`sky-*`、`fog-*`、`atmosphere-blend`、`horizon-fog-blend` 等，取决于样式规范版本支持）。
- 地形（`maputnik:terrain_source`、`terrain-exaggeration`）。
- 投影（`projection`）。
- 渲染器：`maputnik:renderer`（`mlgljs` / `mapboxgl` / `ol`）与 `maputnik:renderer_version`（Mapbox GL JS `3` / `1.13` / `1.13-webgl2`）。
- Mapbox 访问令牌：`maputnik:mapbox_access_token`。
- 转场：`transition-delay` / `transition-duration`。
- 字体集合 `modal:settings.font-faces` 与精灵 `modal:settings.sprite`（字体名称列表）。

设置项通过 `ctx.style.setStyleProperty(key, value)`、`setStyleSectionProperty(section, property, value)` 与 `setStyleMetadataProperty(property, value)` 写入。根 `metadata` 或 `light` / `terrain` / `sky` / `transition` / `projection` 为畸形值时，弹窗只按纯对象读取并在编辑对应字段时重建干净对象，不展开数字下标垃圾键。

## 全局状态（Global State）

工具栏 `nav:global-state` 或 `g` 打开 `ModalGlobalState.vue`：

- 编辑样式根级 `state` 字段中的变量列表（`GlobalStateVariable[]`，每项含 key 与 value，存储结构为 `{ [key]: { default: value } }`；变量为空时移除 `state`）。变量 key 以自有数据属性写入，`__proto__` / `constructor` 等原型属性名也会保留且不污染对象原型。含自有 `constructor` 键的 `state`（以及 `font-faces`）不会触发编辑器校验或 MapLibre 预览的 false positive，可正常校验、保存、重载与导出。
- 支持新增/删除变量行（`global-state-add-variable`、`global-state-remove-variable`），行内字段带 `global-state-row:<index>` 等键名。
- 全局状态变量可在表达式中通过 `["global-state", "key"]` 引用；同时对应样式规范中的 `$root` 扩展。
- 空状态时展示 `SpecDoc` 说明文档。
- 根 `state` 为字符串、数组、数字或 `null` 等畸形值时，弹窗顶部显示中文重建警告与空态（不展开伪变量），点击添加变量后重建干净 `state` 并移除警告。

## 代码编辑器

工具栏 `nav:code-editor` 打开 `ModalCodeEditor.vue`：

- 使用 CodeMirror 6 编辑整个样式 JSON，内容合法时实时提交（无需额外点击应用）。
- 实时 JSON 语法与 style-spec 语义诊断（`JsonCodeEditor` 固定 `lint-type="style"`，由 `lintByType` / `lintStyle` 在编辑器中按错误路径标注）。
- 提交前要求是对象且包含 `layers` 数组与 `sources` 非数组对象，每个图层必须是包含字符串 `id` / `type` 的对象，每个 source 必须是 JSON 对象（拒绝 `null`、数组或原始值）；结构不合法时在弹窗内显示错误并保留当前样式；合法对象会补齐 `version: 8`（缺少 `id` 时沿用当前样式 id）后调用 `ctx.style.updateStyle`。

## 校验错误与提示

- 每次提交都会运行 style-spec 校验，错误经 `MappedError` 映射为图层 / 源 / 过滤器的定位信息。
- 无法直接用于地图预览的非法属性会被剔除，生成 `dirtyStyle` 交给 `ctx.map`；原始 `style` 保持不变。
- 校验错误汇总到 `ctx.style.errors`，消息面板与图层列表徽标同步更新；点击消息可跳转到出错图层。
- 撤销/重做会生成 diff 说明信息并通过 `style/infos` 展示在底部消息区；`addLayer` 显示图层 id 与 before 位置、`addSource` 显示源 id，对象参数不会被显示成 `[object Object]`。
