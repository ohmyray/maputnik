---
title: "DOM 契约与 data-wd-key"
description: "React 对齐的 data-wd-key 命名规则、图层/函数/弹窗/表单键清单与无障碍约定。"
---

# DOM 契约与 data-wd-key

Vue 版将 React 原版用于测试与外部集成定位的 `data-wd-key`、关键 CSS 类与 `aria-*` 属性作为**稳定 DOM 契约**保留。由于浏览器回归脚本与 React 对齐测试依赖这些键名，新增或修改组件时应先检查本页与 React 源码。

## 命名规则

键名基本沿用 React 原版的 `命名空间:子项` 冒号风格，部分 Vue 新增入口使用短横线风格：

| 类别 | 规则 | 示例 |
| --- | --- | --- |
| 工具栏入口 | `nav:<功能>` | `nav:open`、`nav:settings`、`nav:inspect`、`nav:language` |
| 弹窗容器 | `modal:<名称>` | `modal:settings`、`modal:sources`、`modal:add-layer`、`modal:debug` |
| 弹窗内字段 | `modal:<名称>.<字段>` | `modal:settings.sprite`、`modal:open.url.input`、`modal:debug.max-zoom` |
| 图层列表行 | `layer-list-item:<id>[:部件]` | `layer-list-item:road:name`、`layer-list-item:road:copy` |
| 图层列表分组 | `layer-list-group:<prefix>-<startIndex>` | `layer-list-group:road-0` |
| 图层行 id | `layers-list-<id>-<occurrence>` | `layers-list-road-0` |
| 图层编辑器分组 | `layer-editor-group:<title>` | `layer-editor-group:JSON 编辑器` |
| 图层字段 | `layer-editor.<field>[.input\|.select]` | `layer-editor.layer-id`、`layer-editor.layer-id.input` |
| 规范字段 | `spec-field:<field>` / `spec-field-input:<field>` | `spec-field:fill-color` |
| 字段文档按钮 | `field-doc-button-<label>` | `field-doc-button-Fill color` |
| 函数面板 | `function-<field>` / `convert-to-<kind>` | `function-type`、`function-base`、`convert-to-expression` |
| 地图容器 | `maplibre:<part>` | `maplibre:map`、`maplibre:container` |
| 要素弹窗 | `feature-<kind>-popup` | `feature-layer-popup`、`feature-property-popup` |
| 跳过链接 / 目标 | `root:skip:<target>` / `skip-target-<target>` | `root:skip:layer-list`、`skip-target-layer-editor` |
| Vue 新增便捷入口 | `toolbar-*` / `maputnik-*` | `toolbar-undo`、`toolbar-validation`、`maputnik-select` |

## 工具栏与全局

| 键名 | 位置 |
| --- | --- |
| `app-toolbar` | `AppToolbar.vue` 根 `<nav>` |
| `root:skip:layer-list` / `root:skip:layer-editor` / `root:skip:map-view` | 键盘跳转链接 |
| `skip-target-layer-list` / `skip-target-layer-editor` / `skip-target-map` | 跳转目标元素 |
| `sidebar-panel` | 左侧整体容器（图层列表 + 编辑器） |
| `inner-resize-handle` / `sidebar-resize-handle` | 列表与编辑器之间、侧栏与地图之间的分隔手柄 |
| `toolbar-undo` / `toolbar-redo` | 撤销 / 重做按钮 |
| `toolbar-validation` / `validation-status` | 校验状态徽标 |
| `toolbar-file-input` | 工具栏隐藏文件输入 |
| `toolbar-theme-toggle` | 浅色 / 深色主题切换按钮（`aria-pressed` 表示当前是否为深色） |
| `toolbar-toast` | 操作反馈 toast |
| `nav:open`、`nav:export`、`nav:code-editor`、`nav:sources`、`nav:settings`、`nav:global-state`、`nav:inspect`、`nav:language`、`nav:maplibre-settings`、`nav:help` | 工具栏入口（React 兼容键名） |
| `nav:menu` / `nav:menu-dropdown` | 溢出菜单按钮与菜单 |
| `maputnik-select` | 地图视图选择下拉 |
| `maputnik-lang-select` | 语言选择下拉 |

## 弹窗

| 键名 | 说明 |
| --- | --- |
| `modal:settings` | 样式设置弹窗 |
| `modal:settings.name` / `.owner` / `.glyphs` / `.sprite` / `.font-faces` | 设置字段 |
| `modal:settings.center-altitude` / `.zoom` / `.bearing` / `.pitch` / `.roll` | 视图字段（`center` 坐标数组使用无外层键的 `ArrayInput`，内部槽位为 `array-input:0/1`） |
| `modal:settings.view-from-map` | 从当前地图视图同步 |
| `modal:settings.projection` / `.terrain-exaggeration` / `.maputnik:terrain_source` | 投影与地形 |
| `modal:settings.maputnik:renderer` / `.maputnik:renderer_version` / `.maputnik:mapbox_access_token` | 渲染器与令牌 |
| `modal:settings.light-intensity` / `.transition-delay` / `.transition-duration` / `.atmosphere-blend` / `.fog-ground-blend` / `.horizon-fog-blend` / `.sky-horizon-blend` | 光照、转场、天空雾效 |
| `modal:sources` | 数据源弹窗 |
| `modal:sources.filter` / `modal:sources.filter-clear` / `modal:sources.filter-reset` | 数据源超过 3 个时的吸顶筛选输入、清除按钮与无匹配重置按钮（筛选时高亮源 ID 命中片段） |
| `modal:sources.add.*` | 新增数据源字段（`source_id`、`source_type`、`source_url`、`minzoom`、`maxzoom`、`scheme_type`、`tile_size`、`add_source`） |
| `source-item:<id>` / `source-delete:<id>` | 已定义源列表项与删除按钮 |
| `source-url` / `source-tile-url` / `source-tile-url-add` / `source-video-url` / `source-video-url-add` | 源 URL 与列表编辑 |
| `source-promote-id` / `source-promote-id-mapping` / `source-line-metrics` / `source-generate-id` / `source-cluster` / `source-encoding` | 源高级字段 |
| `modal:open` | 打开弹窗 |
| `modal:open.dropzone` / `.file` / `.file.input` / `.url.input` / `.url.button` / `.error` | 打开弹窗子元素（错误元素同时带 `maputnik-modal-error` 类） |
| `open:gallery:<id>` | 打开弹窗中公共样式目录项（点击按条目 URL 加载样式） |
| `public-source:<key>` | 数据源弹窗中的公共数据源按钮 |
| `modal:export` | 导出弹窗 |
| `modal:export.save` / `.save-as` / `.html` / `.status` 及 `modal:export.<token.key>` | 导出操作、状态与四项 token 输入 |
| `modal:add-layer` | 添加图层弹窗 |
| `modal:add-layer.error` / `modal:add-layer.error.close` | 顶部错误横幅与关闭按钮（横幅带 `maputnik-modal-error`） |
| `add-layer.layer-id` / `.layer-id.input` / `.layer-type` / `.layer-type.select` / `.layer-source-block` | 添加图层字段 |
| `add-layer` | 提交添加图层按钮 |
| `modal:global-state` / `global-state-add-variable` / `global-state-remove-variable` / `global-state-count` | 全局状态弹窗、固定底栏的添加/删除按钮与变量数量摘要 |
| `global-state-row:<index>` / `global-state-variable-key:<index>` / `global-state-variable-value:<index>` | 全局状态行字段 |
| `modal:shortcuts` | 快捷键帮助弹窗 |
| `modal:debug` / `modal:debug.max-zoom` / `modal:debug.debugToolbox` / `modal:debug.osm` | 调试弹窗及字段 |
| `modal:code-editor` / `json-editor` | 代码编辑器弹窗与编辑器主体（错误元素带 `maputnik-modal-error`） |

## 图层列表

| 键名 | 说明 |
| --- | --- |
| `layer-list-panel` / `layer-list.header` / `layer-list` | 面板与列表容器 |
| `layer-list:add-layer` | 列表顶部添加图层按钮 |
| `layer-list-filter` / `layer-list-filter-clear` / `layer-list-filter-reset` / `layer-list-filter-count` | 图层筛选输入（`Enter` 选中首条、`ArrowDown` 进入结果行、`Esc` 清除）、清除按钮、无匹配重置按钮与 `匹配数 / 总数` 计数徽标 |
| `layers-list-<id>-<occurrence>` | 图层行元素 id（重复 id 时用 occurrence 区分） |
| `layer-list-item:<id>` | 图层行 |
| `layer-list-item:<id>:name` | 图层名称按钮 |
| `layer-list-item:<id>:copy` | 复制图层按钮 |
| `layer-list-item:<id>:delete` | 删除图层按钮 |
| `layer-list-item:<id>:toggle-visibility` | 显隐切换按钮 |
| `layer-list-group:<prefix>-<startIndex>` | 前缀分组头 |
| `layer-type-select` / `layer-add` | 行内快速添加区（Vue 版便捷入口） |

图层列表容器带 `role="navigation"` 与本地化 `aria-label`；分组头带 `aria-controls` 与 `aria-expanded`，选中行有选中态类名与可访问名称。筛选激活时分组自动展开并显示为静态分组标题（`mut-layer-group__toggle--static`），行设置 `draggable="false"`，无匹配时显示 `role="status"` 空态与重置按钮。

## 图层编辑器

| 键名 | 说明 |
| --- | --- |
| `layer-editor` | 编辑器根元素（`role="main"` + 本地化 `aria-label`） |
| `layer-editor-property-filter` / `-clear` / `-reset` | 头部属性筛选输入、清除按钮与无匹配重置按钮（筛选时匹配分组自动展开并显示 `disabled` 分组头） |
| `layer-editor.header` | 头部（含属性筛选框 `layer-editor-property-filter`、清除 `layer-editor-property-filter-clear` 与无匹配重置 `layer-editor-property-filter-reset`） |
| `skip-target-layer-editor` | Layer options 菜单触发按钮（`aria-label` / `title` 本地化为「图层选项」） |
| `layer-editor.layer-id` / `.layer-id.input` | 图层 ID 字段与输入框 |
| `layer-editor.layer-type` / `.layer-type.select` | 图层类型字段与下拉 |
| `layer-editor.layer-source` | 数据源字段 |
| `layer-source-layer` | source-layer 字段（图层编辑器与添加图层弹窗共用 React 键名） |
| `min-zoom` / `.input`、`max-zoom` / `.input` | min/max zoom |
| `layer-comment` / `.input` | 备注 |
| `layer-filter-button` | 过滤器分组按钮 |
| `layer-editor-group:<title>` | 折叠分组头 |
| `field-doc-button-<label>` | 字段文档按钮（`aria-expanded`） |
| `spec-field:<field>` / `spec-field-input:<field>` | 规范字段包装与输入 |
| `spec-field-container:<field>` / `spec-field-doc` | 字段容器与文档区 |
| `layer-editor-menu` 相关 `menu-delete-layer` / `menu-duplicate-layer` / `menu-hide-layer` / `menu-move-layer-up` / `menu-move-layer-down` | Layer options 菜单项 |

### Layer options 菜单无障碍

- 触发按钮 `aria-label` / `title` 为本地化「图层选项」，`aria-haspopup="listbox"`、`aria-expanded`、`aria-controls` 指向菜单。
- 菜单 `role="listbox"` 且 `aria-label` 为「图层选项」，菜单项 `role="option"`、`aria-selected`，禁用项 `aria-disabled="true"` 且不响应选择。
- 关闭时 `ArrowDown` 高亮首个可用项、`ArrowUp` 高亮末个可用项；打开后 `ArrowDown` / `ArrowUp` 循环、`Home` / `End` 跳首尾、`Enter` / `Space` 选择、`Escape` 关闭并归还焦点、`Tab` 与外部点击关闭。

### 字段标签与代码编辑器无障碍

- `FieldBlock` 的可见标签带稳定 id；主体插槽内没有显式标签的 `input` / `select` / `textarea` 自动写入 `aria-labelledby`（跳过 hidden、已有 `aria-label` / `aria-labelledby` 或被 `<label>` 包裹的控件，动态控件通过 `MutationObserver` 补齐）；文档按钮 `field-doc-button-<label>` 的 `aria-label` 与 `title` 均为「展开属性文档：字段名」/「收起属性文档：字段名」，并随 `aria-expanded` 切换。
- `JsonCodeEditor` 的 `ariaLabel` 通过 `EditorView.contentAttributes` 写到 `.cm-content` 并随 prop 更新：`ExpressionProperty` 使用当前字段标签（如「背景色」），图层 JSON 编辑器使用「JSON编辑器」，GeoJSON 数据源编辑器使用「GeoJSON」，整份样式代码编辑器使用「样式 JSON」。
- `ModalShell` 在打开时聚焦对话框、`Tab` / `Shift+Tab` 在最顶层弹窗内循环，关闭后焦点归还触发元素；`App.vue` 的 `Escape` keyup 仅在目标为可编辑控件或地图画布时失焦，避免在关闭弹窗后误清除归还的按钮焦点。

### 颜色选择器与重复控件无障碍

- `ColorInput` 文本输入保留 `aria-label`（由 `SpecValueInput` 传入本地化字段名，未传时默认使用本地化字段标签），并带 `aria-haspopup="dialog"`、`aria-expanded`、`aria-controls`（打开时指向面板 id）；色块保持 `aria-hidden="true"` 并继续支持点击开关。
- 取色面板 `.maputnik-color-picker-panel` 使用 `role="dialog"` 与本地化 `aria-label`（如「颜色 取色器」）；打开时（Enter 或 ArrowDown）焦点在面板完成 fixed 定位与可见后移入 `.mut-color-picker__sv`，Tab 顺序为饱和度/明度（`role="group"`，带 `aria-description="可用方向键调整"`）→ 色相 slider（`aria-label="色相"`、`aria-valuemin/max/now/valuetext`）→ 透明度 slider（`aria-label="透明度"`、`aria-valuetext` 百分比）→ HEX/R/G/B/A 通道输入（通道输入保留 `aria-label="hex"/"r"/"g"/"b"/"a"` 以兼容既有选择器）。
- 饱和度/明度方向键改变饱和度与明度（Shift 10 步），色相与透明度支持方向键/Shift/Home/End/PageUp/PageDown；面板输入框按 Enter 或任意面板内元素按 Escape 关闭并归还触发输入焦点，触发输入自身的 Escape keyup 关闭时阻止冒泡，避免全局 `Escape` 失焦。
- 重复控件使用带行号的本地化名称：简单过滤器属性/运算符/值分别为 `过滤器 N 属性` / `过滤器 N 运算符` / `过滤器 N 值`，删除按钮为 `删除过滤器块 N`（属性占位符「属性」）；动态数组与锚点偏移行内输入带行号，删除按钮为 `移除数组项目 N`，锚点偏移输入为 `… 第 N 行锚点/… 第 N 行 X 偏移/… 第 N 行 Y 偏移`；全局状态移除按钮为 `移除变量 N`。
- 设置与导出弹窗：center 数组输入为「中心 经度」/「中心 纬度」；访问令牌输入与字段标签为「MapTiler 访问令牌」/「Thunderforest 访问令牌」/「Stadia Maps API 密钥」/「LocationIQ 访问令牌」，对应字段文档按钮与 `了解更多` 外链使用 React 同款官方文档 URL；导出弹窗令牌输入 `data-wd-key` 为 `modal:export.<metadata key>`。
- 字体与可见性：symbol 图层 `text-font` 的字体输入为「字体 1」…、移除按钮为「移除字体 N」（`aria-label` 与 `title` 一致）；图层 `visibility` 枚举选项显示「显示/隐藏」（值仍为 `visible`/`none`）。
- 数据源编辑器：新增表单 ID/类型为「源ID」/「源类型」；GeoJSON 复选框 `source-cluster` / `source-line-metrics` / `source-generate-id` 的无障碍名称分别为「聚合」/「线条度量」/「生成要素 ID」，可见状态文本为「是/否」（规范布尔字段同理）；图片/视频坐标槽位带「左上角坐标 经度/纬度」等本地化名称；`ModalOpen` 文件/URL/错误关闭分别为「样式文件」/「样式URL」/「关闭错误提示」。

## 函数、表达式与过滤器

| 键名 | 说明 |
| --- | --- |
| `function-type` / `function-base` / `function-property` / `function-default` | zoom / 数据函数行包装块（内部保留 `spec-field:*`） |
| 停靠点表 | 增、删、改控件没有 `data-wd-key`，通过本地化 `aria-label` 与组件结构定位（无 `zoom-stop-add` / `data-stop-add` 键） |
| `convert-to-expression` / `convert-to-data-function` / `convert-to-zoom-function` / `make-elevation-function` | 函数转换按钮 |
| `undo-expression` / `delete-expression` | 表达式撤销/删除按钮 |
| `json-editor` | JSON / 表达式 CodeMirror 编辑器容器 |
| `filter-combining-operator` / `filter-convert-to-expression` | 过滤器组合操作符与转表达式按钮 |
| `dynamic-array-add` / `dynamic-array-remove:<index>` / `dynamic-array-item:<index>` | 动态数组操作 |
| `array-input:<index>` / `dynamic-array-number:<index>` | 数组槽位 |
| `anchor-offset-add` / `anchor-offset-row:<index>` / `anchor-offset-remove:<index>` | 锚点偏移集合 |
| `font-input` | 字体列表输入 |
| `sprite-option:<id>` / `sprite-preview:<id>` | SpritePicker 选项与预览（最多渲染 80 项，超出提示 `.mut-sprite-picker__more`，空态 `.mut-sprite-picker__empty`） |
| `.maputnik-autocomplete-menu-empty` / `.maputnik-autocomplete-menu-more` | AutocompleteInput 无匹配空态与超过 200 项时的剩余数量提示 |

## 地图预览与要素弹窗

| 键名 / 类 | 说明 |
| --- | --- |
| `map-preview-panel` | 地图预览面板根元素 |
| `map-panel` | 右侧地图面板 `<main>`（`App.vue` 提供） |
| `maplibre:map` / `maplibre:container` | 地图容器（Vue 版保持 React 键名） |
| `map-inspect-badge` | 检查器徽标 |
| `map-search-input` / `map-search-submit` / `map-search-results` / `map-search-result:<index>` | 搜索表单与结果 |
| `feature-layer-popup` / `feature-property-popup` | 要素弹窗（图层列表 / 属性列表） |
| `map-popup-layer:<layerId>` | 要素弹窗中的图层项 |
| `maplibre:ctrl-zoom` / `mapboxgl:ctrl-zoom` | 自定义缩放控件 |
| `.maputnik-ol-zoom` / `.maputnik-ol-debug` | OpenLayers 缩放文本与调试浮层（对齐 React 类名） |

## 错误元素与类名约定

- 弹窗错误统一带 `maputnik-modal-error` 类，Vue 自身样式类 `.mut-modal-error` 可同时存在，便于既有脚本用 `.maputnik-modal-error` 定位。
- 添加图层弹窗错误为顶部横幅：`.mut-modal-error.maputnik-modal-error`，带 `data-wd-key="modal:add-layer.error"`，关闭按钮 `modal:add-layer.error.close`；修改图层 ID 输入时自动清除。
- 打开弹窗空 URL 时 `modal:open.url.button` 为 `disabled`，但按 `Enter` 仍会触发校验错误提示。
- 全应用使用 `mut-` 前缀避免与 React 版样式冲突；对齐测试依赖的通用类（如 `maputnik-modal-error`、`maputnik-ol-zoom`、`maputnik-ol-debug`）保持原样。

## 新增或修改 DOM 契约的流程

1. 在 React 原版源码（`src/`）中找到对应 `data-wd-key` / `aria-*` / 类名，确认语义与层级。
2. 在 Vue 组件中按相同层级挂载（注意：键名挂在包装块还是输入控件上需逐项对齐，例如 `function-type` 在外层块、`layer-editor.layer-type.select` 在下拉本身）。
3. 更新本页与 `packages/README.md` 的键名清单。
4. 在组件测试中断言 `wrapper.find('[data-wd-key="..."]')`，必要时补浏览器回归脚本验证可见性与键盘交互。
