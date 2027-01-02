---
title: "编辑器界面与操作"
description: "Vue 版编辑器三栏布局、工具栏、图层列表、属性面板与地图预览操作说明。"
---

# 编辑器界面与操作

Vue 版编辑器沿用 Maputnik 的经典三栏布局，交互、无障碍属性与 `data-wd-key` 尽量贴近 React 原版，便于现有用户与自动化脚本平滑迁移。

## 整体布局

```text
┌──────────────────────────────── toolbar ───────────────────────────────┐
│ 品牌 / 撤销重做 / 验证状态 / nav:* 入口 / 视图 / 语言 / 溢出菜单       │
├──────────────┬──────────────────────────┬───────────────────────────────┤
│ 左侧：图层   │ 中间：图层编辑器         │ 右侧：地图预览                │
│ LayerList    │ LayerEditor              │ MapPreview                    │
│              │                          │                               │
├──────────────┴──────────────────────────┴───────────────────────────────┤
│ 底部消息面板（有校验错误或撤销/重做 diff 信息时出现）                  │
└────────────────────────────────────────────────────────────────────────┘
```

三个面板都通过 Cordis 插件注册到 `ctx.ui`：

| 区域 | 面板插件 | 组件 | 默认宽度 / 排序 |
| --- | --- | --- | --- |
| `left` | `layerListPlugin` | `LayerList` | 200px / `order: 10` |
| `center` | `layerEditorPlugin` | `LayerEditor` | 370px / `order: 20` |
| `right` | `mapPreviewPlugin`（应用级插件） | `MapPreview` | 自适应剩余空间 / `order: 30` |

`App.vue` 只负责用 `ctx.ui.panelsIn(area)` 取得面板列表并渲染，所以新增面板不需要修改应用外壳。

## 可拖拽三栏布局

- 左/中之间以及中/右之间各有一条拖拽手柄（`.mut-resize-handle`）。
- 支持指针拖拽、方向键微调、`Shift + 方向键` 大步长、`Home` / `End` 跳到边界、双击手柄恢复默认宽度。
- 最小宽度：图层面板 100px、编辑面板 150px、地图至少保留 200px；窄视口会自动按比例收缩（`normalizeSidebarWidths`）。
- 宽度保存在 `localStorage` 的 `maputnik:vue:sidebar-layout` 中，刷新后恢复。

## 顶部工具栏

工具栏由 `AppToolbar.vue` 渲染，结构对应 React 版：

1. **品牌区**：Maputnik 标志链回首页，并显示版本号。
2. **撤销 / 重做**：`toolbar-undo`、`toolbar-redo`，状态由 `style/history` 驱动。
3. **校验状态徽标**：`toolbar-validation`，点击可打开底部消息区/定位错误。
4. **核心入口**（按 React 优先级排列，空间不足时收进 `nav:menu` 溢出菜单）：
   - `nav:open` 打开样式
   - `nav:export` 导出
   - `nav:code-editor` 代码编辑器
   - `nav:sources` 数据源
   - `nav:settings` 样式设置
   - `nav:global-state` 全局状态
   - `nav:inspect` 检查器
   - `nav:language` 语言选择（`maputnik-lang-select`）
   - `nav:maplibre-settings` 渲染器/引擎设置入口
   - `nav:help` 快捷键帮助
5. **地图视图选择**：`maputnik-select`，包括普通地图、检查器，以及色觉无障碍滤镜（绿色弱、红色弱、蓝色弱、全色盲）。
6. **Vue 版附加入口**：载入演示样式、新建空白样式、导入/导出 JSON 等，排在核心入口之后一起参与溢出计算。
7. **Toast 提示**：`toolbar-toast`，用于导入/保存等操作反馈。

响应式溢出由 `apps/vue/src/toolbar-layout.ts` 的 `calculateVisibleToolbarCount` 计算，始终为 `nav:menu` 预留位置。

## 左侧：图层列表

`LayerList.vue` 负责：

- 顶部 **Add Layer** 按钮打开添加图层弹窗（`layer-list:add-layer`）。
- 图层按前缀分组（例如 `road-*`、`water-*`），默认折叠；选中项保持可见，删除图层后仍按存活 id 保留展开状态。分组头带 `layer-list-group:<prefix>-<startIndex>` 与 `aria-controls`。
- 列表倒序展示（与 Mapbox 样式绘制顺序一致，最上层在前）。
- 每行支持：点击整行选中、点击名称选中（`layer-list-item:<id>:name`）、复制（`:copy`）、删除（`:delete`）、显隐切换（`:toggle-visibility`）、拖拽排序；拖动其他图层跨过当前选中图层时，选中状态仍跟随原图层 ID。
- 行 id 为 `layers-list-<id>-<occurrence>`；重复 id 时用 occurrence 区分。
- 有校验错误的图层显示错误数量徽标；选中项高亮并在切换后自动滚动到可见区域。
- 图层列表区域本身是 `role="navigation"`，带本地化 `aria-label`。

图层行还有行内快速操作区（快速类型选择 `layer-type-select` 与添加按钮 `layer-add`，属于 Vue 版便捷入口）。

## 中间：图层编辑器

选中图层后，`LayerEditor.vue` 显示：

- 头部 **Layer options** 下拉菜单（`skip-target-layer-editor` 触发），菜单项包含删除图层、复制图层、隐藏/显示、上移、下移（键名 `menu-delete-layer`、`menu-duplicate-layer`、`menu-hide-layer`、`menu-move-layer-up`、`menu-move-layer-down`）。支持方向键、Home/End、Enter/Space、Escape、Tab 与外部点击关闭，禁用项自动跳过。
- 折叠分组：
  - 图层基础信息（ID、类型、数据源、source-layer、min/max zoom、备注）
  - 过滤器
  - 绘制属性（paint）
  - 布局属性（layout）
  - JSON 编辑器
  - 插件扩展分组（来自 `ctx.ui.registerEditorGroup`）
- 用户**显式切换选中图层**时全部分组重置为展开；移动或重命名当前选中图层不会重置折叠状态（由 `StyleService.selectionRevision` 控制）。
- 各字段的输入方式根据样式规范类型自动分派，详见 [图层、属性与数据源](/usage/editing/)。
- 字段文档按钮显示 `FieldBlock` 中的属性说明（`field-doc-button-<label>`，`aria-expanded` 表示展开状态，无障碍名称与 `title` 使用带字段名的本地化文案「展开属性文档：字段名」/「收起属性文档：字段名」）。

选定图层的详细编辑操作见下一篇文档。

## 右侧：地图预览

`MapPreview.vue` 不直接接触任何地图引擎实例，全部通过 `ctx.map` 与 `useMapState` 驱动：

- 左上角搜索框（`map-search-input` / `map-search-submit`）：输入地名后调用 `ctx.map.search()`，结果列表使用 `map-search-result:<index>`；点击结果飞行定位（`flyToSearchResult`）。手动改写查询词会立即收起上一次的结果、激活项与错误提示并取消在途请求（加载态恢复为「搜索」），之后按 `Enter` 会按新查询词重新搜索而不是选中旧地点。
- 自定义缩放读数与导航控件由 `MapService` 统一创建：MapLibre 为 `maplibre:ctrl-zoom`，Mapbox GL 引擎为 `mapboxgl:ctrl-zoom`。
- 检查器徽标 `map-inspect-badge`：在检查器模式下显示。
- 要素弹窗：点击/悬停要素时显示 `feature-layer-popup` 与 `feature-property-popup`，可查看要素属性。弹窗默认出现在点击点右下侧，靠近地图右/下边缘时自动翻转到另一侧并钳制在地图容器内（窄面板下最大宽高同步收敛到容器可用空间）；地图平移/缩放后按要素经纬度重新投影并跟随锚点，锚点移出地图可视区域时自动关闭弹窗。
- 地图错误提示：例如 Mapbox v3 缺少访问令牌时，会显示本地化指引而不是创建空白地图；瓦片/样式请求失败时会把 MapLibre `AJAXError`、Mapbox `Failed to fetch` 折算为中文并保留 HTTP 状态码与 URL（`ctx.map.error` 保留原始错误供诊断）。
- 地图画布容器带 `maplibre:map` / `maplibre:container` 键名。

## 视图模式

工具栏的地图视图选择对应 `MapViewMode`：

| 视图 | 行为 |
| --- | --- |
| 地图（`map`） | 普通预览，`ctx.map.setInspectMode(false)` |
| 检查器（`inspect`） | 高亮可交互要素并显示检查器徽标，`setInspectMode(true)` |
| 绿色弱 / 红色弱 / 蓝色弱 / 全色盲滤镜 | 给应用根节点加 `mut-app--view-filter-<name>` 类，用 CSS 滤镜模拟色觉差异 |

切换渲染器时界面会自动回到普通地图视图（与 React 版一致）；OpenLayers 下检查器选项不可用。

## 底部消息面板

当样式校验有错误，或撤销/重做产生了 diff 说明时，底部会出现消息面板：

- 校验错误格式为 `Layer '<id>': <message>`，点击可选中对应图层并定位问题。
- 撤销/重做信息来自 `style/infos` 事件（`undoMessages` / `redoMessages`）。

## 多弹窗与快捷键

- 支持同时打开多个弹窗；弹窗栈会同步到 URL 查询参数 `modal=a,b,c`。
- `Escape` 关闭全部弹窗，并把焦点归还给打开弹窗的触发控件（在输入框内按 `Escape` 也一样）；例外是弹窗内组合框候选菜单展开时，第一次 `Escape` 只关闭候选菜单（keydown 与 keyup 均不冒泡到弹窗/全局关闭逻辑），第二次 `Escape` 才关闭弹窗。未打开弹窗时，`Escape` 仅在焦点位于可编辑控件或地图画布时让它失焦。输入框或 CodeMirror 聚焦时不会触发单键快捷键；其他弹窗打开时也会忽略后台单键快捷键（仅保留 `?` 快捷键帮助与 `Escape` 关闭）。
- 完整快捷键、打开/导出流程见 [打开、导出与快捷键](/usage/import-export-shortcuts/)。

## 紧凑布局

- 默认采用紧凑桌面密度：顶部工具栏高 44px，输入框/下拉框 27px、多行文本 44px、按钮 26px、图标按钮 24px；图层列表行高 28px，图层编辑器头部 72px、字段块约 61px，同屏可容纳更多图层和属性。
- 弹窗正文内边距收紧为 12px / 14px，最大高度 90vh；数据源卡片、全局状态行与样式画廊卡片同步收紧（画廊缩略图高 64px），长列表仍保持固定底栏、吸顶筛选与内部滚动。
- 地图预览左上角 HUD、地点搜索框与地图缩放/导航控件同步收紧到 26px / 34px / 28px，浅色与深色主题、键盘焦点环与各控件的可访问名称保持不变。
- 地图右上角缩放胶囊与导航按钮在 MapLibre / Mapbox 下对齐为同一右缘的纵向控件栈，OpenLayers 同步调整控件间距不再重叠；样式设置与保存样式弹窗的四个访问令牌字段按 2×2 排布，单个数据源卡片内的 GeoJSON 编辑器最高 200px，避免撑开整个数据源弹窗。

## 大数据样式与筛选

- 筛选框输入的命中片段会在图层名、类型徽标、分组前缀、属性标签/分组标题和数据源 ID 上高亮；属性筛选时字段标签旁会显示原始属性 key（如 `line-color`），方便同时按中文名称或规范字段名定位。
- 图层列表顶部筛选框 `layer-list-filter` 可按图层 id、类型、source 或 source-layer 不区分大小写筛选；筛选时图层计数显示 `匹配数 / 总数` 并作为实时区域播报，自动展开匹配分组并暂时禁用折叠全部与拖拽，切换筛选条件回到结果顶部；`Esc` 或清除按钮恢复原来的分组折叠状态并滚回当前选中图层。
- 键盘操作：筛选框按 `Enter` 选中第一条匹配图层，按 `ArrowDown` 进入结果列表；列表行内可用 `ArrowUp` / `ArrowDown` / `Home` / `End` 在可见图层间移动焦点，`Enter`/空格选中。
- 图层编辑器头部属性筛选框 `layer-editor-property-filter` 可按字段名、中文标签或分组标题筛选；筛选时自动展开匹配分组，属性分组只保留命中的属性，基础字段只保留命中项，无匹配时显示空态与清除按钮，清空后恢复原来的折叠状态。
- 自动补全下拉最多渲染 200 个候选、图标选择器最多渲染 80 个候选，超出时底部提示「还有更多选项，请继续输入以缩小范围」并显示剩余数量；无匹配时显示「没有匹配项」，方向键高亮项会自动滚动到可见区域。
- 全局状态变量弹窗底栏固定显示变量数量与「添加变量」按钮，长列表滚动时仍可直接添加；数据源超过 3 个时弹窗顶部显示吸顶筛选框与数量徽标，支持 `Esc` 清除和无匹配空态。

## 语言与无障碍

- 界面文案通过 `@maputnik/vue-ui` 的 `t()` 读取，当前内置简体中文词典（837 个 key，覆盖 10 种图层全部 99 个字段标签），语言选择器位于工具栏 `nav:language` / `maputnik-lang-select`；函数类型下拉（插值/分类/区间/指数/恒等）与旧式过滤器关键字运算符（属于/不属于/存在/不存在）显示中文标签，写回样式时仍使用原始英文值；属性文档的 SDK 支持表行标签（如「0–60 度」「省略以使用本地字体」）与状态值（否/支持/不计划支持）同样中文化；校验栏、字段内联错误与代码编辑器语义诊断中的 style-spec/表达式/函数错误均经 `formatStyleErrorMessage()` 折算为中文，第二十五轮补充参数化数组与重载签名、表达式解析/插值/变量/分支、相机上下文、raster-dem 自定义编码与 resampling 冲突等模板并保留原始错误路径；第二十六轮再补充 rgba 通道越界提示，并让缩放/数据函数面板与表达式字段内联展示保留 `stops[n][m]` / `[n]` 子路径的错误，多行合并错误逐行中文化。第二十七轮补充畸形/缺字段图层容错：本地存储或 `?style=` 恢复时保留含 `null`/原始值/缺 `id`/缺 `type` 图层条目的用户样式而不整份回退；图层列表与编辑器对缺失/无效条目显示中文回退标签（「未命名图层」「未知类型」「无效图层」「无效的图层条目」），列表可定位与删除无效条目，编辑器可补齐缺失 `id`/选择类型或删除非对象条目，底部错误栏把 `layers[i]` 根级错误映射到具体图层或字段。第二十八轮补充畸形 `sources` 容错：根 `sources` 为 `null`/数组/字符串或缺失、source 条目为原始值/`null`/数组/缺少或未知 `type` 时不再白屏或回退演示样式，底部错误栏显示中文数据源错误，数据源弹窗给出根无效警告或条目无效提示并支持新增/删除修复，预览只保留合法数据源与图层继续渲染。第三十轮补充根级 `version` 与根字段容错：`version` 缺失/`null`/字符串/非 8 数字/对象时保留样式并在底部显示中文必填/枚举错误，地图预览忽略非法版本并继续渲染；`center`/`zoom`/`bearing`/`pitch`/`name`/`glyphs`/`sprite`/`light`/`terrain`/`sky`/`transition`/`projection` 等畸形根字段保留原值供修复，但预览副本会清理无效字段与子对象，不再出现地图引擎错误条；所有根字段校验错误均沿用现有 `missing required property` / `expected one of` / 类型模板中文化，词典仍为 834 个 key。第三十一轮补充畸形过滤器容错与复合类型中文化：非法 `filter` 结构回退表达式编辑器并保留原值，表达式字段下方内联显示中文错误；`string, number, or boolean expected, null found` 等复合布尔类型提示不再残留英文 `or boolean`。第三十二轮补充畸形属性分组容错：`paint`/`layout`/`metadata` 为非对象（字符串、数组、数字、布尔值、`null`）时加载保留原值并显示中文校验错误，编辑属性、切换显隐、修改/清空备注或切换图层类型后会重建为干净对象，不再产生 `"0"`/`"1"` 等下标垃圾键；畸形 `metadata` 备注框显示为空而不是 `[object Object]`。第三十三轮补充畸形根 `metadata`/样式分区/`state` 与布尔值容错：根 `metadata` 畸形时样式设置弹窗显示中文重建警告（词典新增 2 个 key，834 → 836），编辑访问令牌或渲染器后重建干净 `metadata`；畸形 `light`/`terrain`/`sky`/`transition`/`projection` 逐项编辑后重建干净对象；根 `state` 畸形时全局状态弹窗显示中文重建警告与空态，不展开伪变量，添加变量后重建干净 `state`；畸形布尔真值在复选框中显示未勾选「否」而不是「是」。第三十四轮补充畸形样式名/访问令牌/数据源布尔字段/动态字符串数组/全局状态条目容错：工具栏与设置/导出弹窗仅以字符串展示样式名、所有者和访问令牌，畸形名称回退样式 ID 或「未命名样式」，导出保存/HTML 与快速下载回退 `r34`/`style` 文件名且不抛异常（词典新增 1 个 key，836 → 837）；数据源布尔复选框严格按 `true` 显示「是」，畸形真值显示未勾选「否」；视频源字符串数组中的对象元素显示为空而非 `[object Object]`；全局状态弹窗跳过原始值/`null`/数组条目并显示列出无效 key 的中文重建警告，编辑或添加变量时重建干净 `state` 并移除无效条目。第三十五轮补充畸形数据函数、字符串/字体数组与地形字段容错：数据函数非字符串 `property`、非数字停靠点 zoom、非原始值分类输入值与字符串输出显示为空而不是 `[object Object]`/`NaN`，编辑后写回干净函数；`text-field: 42` 与 `text-font` 中的数字/布尔元素显示为空而不是 `42`/`true`，编辑后写回字符串/纯字符串数组；样式设置 `terrain.source` 对象值显示为空而不是 `[object Object]`，编辑后写回字符串并保留其它地形字段。第三十六轮补充畸形动态数组与瓦片源数字字段容错：`line-dasharray`、`text-variable-anchor`、`text-writing-mode` 等动态数组中的畸形基本类型项显示为空行或「无值」下拉，编辑/添加/删除后过滤畸形项并写回干净数组；瓦片源 `minzoom`/`maxzoom`/`tileSize` 为对象或字符串时显示为空并仅用占位符提示默认值（0 / 22 / 512），畸形 `tiles` 项显示空行，点击添加值过滤非字符串项，编辑数字后写回真实数值。同时为页面补充 Maputnik SVG favicon，正常浏览器标签页显示品牌图标且不再请求缺失的 `/favicon.ico`。
- 工具栏右侧 `toolbar-theme-toggle` 可在浅色与深色主题间切换，偏好保存在 `localStorage` 的 `maputnik:vue:theme`；首次访问跟随系统 `prefers-color-scheme`，深色主题同步覆盖弹窗、CodeMirror 代码编辑器与地图控件。
- 工具栏提供键盘跳转链接：`root:skip:layer-list`、`root:skip:layer-editor`、`root:skip:map-view`，分别跳到图层列表、图层编辑器与地图预览。
- 主要交互控件都有 `aria-label`、`aria-expanded`、`aria-current` 等属性；`FieldBlock` 会把可见字段标签自动通过 `aria-labelledby` 关联到主体内未显式命名的输入框/下拉框/文本域，因此设置、数据源、添加图层、调试、导出、全局状态与图层编辑器中的原生控件都具备可访问名称。
- 弹窗打开时焦点进入对话框，`Tab` / `Shift+Tab` 在最顶层弹窗内循环，`Escape` 或关闭按钮关闭后焦点回到触发按钮；弹窗内的无障碍文案（如「图层选项」「关闭错误提示」「范围」「样式文件」「样式URL」「源ID」「源类型」）与 CodeMirror 内容区的可访问名称也使用本地化词典；颜色输入支持 Enter/ArrowDown 打开取色对话框、Tab 在饱和度/明度→色相→透明度→HEX→RGBA 间移动、方向键/Shift/Home/End/PageUp/PageDown 调整取色滑块，Enter/Escape 关闭后焦点回到颜色输入；过滤器、动态数组/锚点与全局状态删除按钮等重复控件带行号的本地化名称，复选框状态显示「是/否」。
- 完整键名与语义见 [DOM 契约与 data-wd-key](/api/dom-contracts/)。
