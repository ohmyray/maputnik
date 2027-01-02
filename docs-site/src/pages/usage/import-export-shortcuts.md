---
title: "打开、导出与快捷键"
description: "样式文件、URL、公共图库、HTML 导出、代码编辑器、全局状态、URL 深链与快捷键。"
---

# 打开、导出与快捷键

## 打开样式

工具栏 `nav:open` 或快捷键 `o` 打开 `ModalOpen.vue`。可用来源：

1. **本地文件**：点击文件选择区或把 `.json` 文件拖到拖放区（`modal:open.dropzone`、`modal:open.file`、`modal:open.file.input`）。
2. **URL**：在输入框粘贴样式 JSON 地址（`modal:open.url.input`），输入时实时校验协议与 CORS；校验通过后可直接按 `Enter` 加载，无需先失焦。输入框为空时「加载 URL」按钮（`modal:open.url.button`）处于禁用状态；按 `Enter` 仍会提示错误。加载期间显示进度状态，错误显示在 `modal:open.error`；解析时要求根节点为 JSON 对象、`version: 8`、`layers` 为数组、`sources` 为非数组对象（例如 `sources: []` 也会被拒绝）。
3. **公共图库**：从样式目录（`open:gallery:<item.id>`）选择一个公共样式，点击后按其 URL 加载并替换当前样式；数据源弹窗中的公共数据源按钮另有 `public-source:<key>` 键名。
4. **最近样式**：应用启动时会从 `LocalStorageStyleStore` 恢复最近样式；存储不可用时回退到演示样式。

另外，应用启动时支持地址栏 `?style=<URL>`：

- `main.ts` 调用 `getStyleUrlFromAddressbarAndRemoveItIfNeeded()` 读取 URL 并**立即移除查询参数**；
- 弹出确认框后通过 `loadStyleUrl` 加载（请求/解析失败会返回安全空样式）；
- 取消确认则忽略该 URL，继续恢复本地最新样式。

打开成功后调用 `ctx.style.load(style)`：替换当前样式、重置撤销历史、默认选中第 0 层，并保存到本地存储。

## 导出样式

工具栏 `nav:export` 或快捷键 `e` 打开 `ModalExport.vue`：

| 操作 | 键名 | 说明 |
| --- | --- | --- |
| 保存 | `modal:export.save` | 优先使用已持有的 File System Access 文件句柄直接写回；没有句柄时退化为下载 |
| 另存为 | `modal:export.save-as` | 文件选择器保存为新的 `.json` 文件，并记录句柄 |
| 导出 HTML | `modal:export.html` | 生成可独立打开的 HTML 预览（样式键名 `modal:export.${token.key}`） |
| 状态 | `modal:export.status` | 展示保存/导出进度与错误 |

导出内容来自当前 `ctx.style.style`（不是剔除非法属性后的 `dirtyStyle`），所以即使样式有校验错误也会原样保存，便于修正后继续编辑。

工具栏的本地文件导入（`toolbar-file-input`）与「打开样式」弹窗采用同一套结构校验：根节点必须是 JSON 对象，`version` 必须为 `8`，`layers` 必须为数组且每项是包含字符串 `id` 与 `type` 的对象，`sources` 必须为非数组对象且每个 source 都是 JSON 对象（拒绝 `null`、数组与原始值）；缺失或非法时提示「导入失败」并保留当前样式，不写入本地存储。

工具栏还提供快速下载 JSON 入口（`toolbar-download-json`，位于溢出菜单），它与导出弹窗共用 `serializeExportStyle()` 与 `exportBaseName()`：下载前会把四个访问令牌写回对应的源/glyphs URL 并从 `metadata` 中移除令牌字段，样式名中的 `/ \ : ? * < > | "` 等跨平台非法字符会被剔除，Windows 保留设备名（如 `CON`、`NUL`）会加 `_` 前缀，避免在 Windows 上保存失败。

导出弹窗与打开弹窗共享 File System Access 文件句柄（`App.vue` 的 `fileHandle`），先打开某个本地文件再导出会直接写回该文件。

## 代码编辑器

工具栏 `nav:code-editor` 打开 `ModalCodeEditor.vue`（键名 `modal:code-editor`）内嵌 CodeMirror 6：

- 语法高亮 JSON、实时语法校验与 style-spec 语义诊断（`JsonCodeEditor` 固定 `lint-type="style"`，通过 `lintByType` / `lintStyle` 在 CodeMirror 中按 `validateStyleMin` 的错误路径标出具体属性，例如 `layers[0].paint.background-color`）。
- 可展开/收起诊断面板查看每条诊断的路径与说明。
- 内容是对象、`layers` 数组每项为包含字符串 `id` / `type` 的对象且 `sources` 非数组对象中每个 source 都是 JSON 对象时，实时调用 `ctx.style.updateStyle` 提交（自动补齐 `version: 8`，缺少 `id` 时沿用当前样式 id）；数组 `sources`、`null` 图层、缺少 `id`/`type` 的图层或原始值 source 会在弹窗内显示错误并保留当前样式。
- 弹窗错误元素带 `maputnik-modal-error` 类。

## 数据源、设置与全局状态

| 弹窗 | 快捷键 | 入口键名 | 说明 |
| --- | --- | --- | --- |
| 数据源 | `d` | `nav:sources` / `modal:sources` | 管理样式 sources，见 [图层、属性与数据源](/usage/editing/) |
| 样式设置 | `s` | `nav:settings` / `modal:settings` | 样式元信息、视图、光照、投影、渲染器与引擎版本、Mapbox 令牌 |
| 全局状态 | `g` | `nav:global-state` / `modal:global-state` | 管理样式根级 `state` 全局状态变量 |
| 调试 | `!` | `modal:debug` | 瓦片边界、碰撞框、overdraw、maxZoom / OpenLayers debugToolbox |
| 快捷键帮助 | `?` | `nav:help` / `modal:shortcuts` | 快捷键列表（含 `g` 全局状态） |

弹窗标题与关闭按钮均带本地化文案与 `data-wd-key`（如 `modal:settings`、关闭按钮 `modal:*` 前缀）。

## 多弹窗、URL 状态与深链

编辑器支持同时打开多个弹窗，并把状态同步到地址栏查询参数（使用 `history.replaceState`，不产生额外历史记录）：

| 查询参数 | 含义 | 示例 |
| --- | --- | --- |
| `modal` | 打开的弹窗列表，逗号分隔 | `?modal=settings,sources` |
| `view` | 地图视图模式，默认 `map` 时省略 | `?view=inspect` |
| `layer` | `<样式哈希>~<选中图层索引>` | `?layer=123456~2` |

启动时 `restoreFromUrl()` 读取这些参数：

- `modal` 中仅接受已知弹窗名（`settings`、`sources`、`open`、`export`、`addLayer`、`globalState`、`shortcuts`、`debug`、`codeEditor`）。
- `layer` 的哈希部分必须与当前样式的 `hashStyle` 一致，索引必须在有效范围内，否则忽略（防止旧链接选中错误的图层）。
- `view` 非法值回退到 `map`。

`?style=<URL>` 用于启动时加载远端样式（见上文「打开样式」）。

## 快捷键

Vue 版快捷键在 `App.vue` 中全局监听，与 React 版保持一致：

### 通用

| 快捷键 | 行为 |
| --- | --- |
| `Cmd/Ctrl + Z` | 撤销（输入框、文本域、下拉框、`contenteditable` 或 CodeMirror 聚焦时不拦截） |
| `Cmd/Ctrl + Shift + Z` 或 `Ctrl + Y` | 重做（同上，编辑控件聚焦时不拦截） |
| `Escape` | 关闭所有弹窗并把焦点归还触发控件；无弹窗时仅在焦点位于可编辑控件或地图画布时使其失焦 |
| `?` | 打开/关闭快捷键帮助 |
| `o` | 打开/关闭「打开样式」弹窗 |
| `e` | 打开/关闭「导出」弹窗 |
| `d` | 打开/关闭「数据源」弹窗 |
| `s` | 打开/关闭「样式设置」弹窗 |
| `g` | 打开/关闭「全局状态」弹窗 |
| `i` | 在普通地图与检查器视图之间切换 |
| `m` | 聚焦地图交互面：MapLibre/Mapbox 为 `.maplibregl-canvas` / `.mapboxgl-canvas`，OpenLayers 为可聚焦的地图容器 `.mut-map-preview__canvas` |
| `!` | 打开/关闭调试弹窗 |

单键快捷键在输入框、文本域、下拉框、`contenteditable` 或 CodeMirror 中聚焦时会被忽略；其他弹窗打开时也会忽略后台单键快捷键（但仍可用 `?` 叠加打开快捷键帮助或按 `Escape` 关闭），快捷键帮助弹窗（`modal:shortcuts`）打开期间不做该编辑态抑制。`Cmd/Ctrl + Z` 系列在编辑控件聚焦时交给浏览器/控件自身处理，单键快捷键与 `Escape` 在 `keyup` 触发；弹窗打开时由 `ModalShell` 在 `keydown` 处理 `Escape` 并归还焦点，`App.vue` 的 `keyup` 仅在 `Escape` 目标为可编辑控件或 `.maplibregl-canvas` 时 blur，避免误清除刚归还的触发按钮焦点。

### 地图键盘导航（地图聚焦后）

`m` 聚焦地图后，MapLibre、Mapbox 与 OpenLayers 使用统一的键盘操作：

| 快捷键 | 行为 |
| --- | --- |
| `+` / `=` | 放大 1 级 |
| `Shift` + `+` | 放大 2 级 |
| `-` / `_` | 缩小 1 级 |
| `Shift` + `-` | 缩小 2 级 |
| 方向键 | 向上/下/左/右平移约 100 屏幕像素 |
| `Shift` + `ArrowLeft` / `ArrowRight` | 逆时针/顺时针旋转 15° |
| `Shift` + `ArrowUp` / `ArrowDown` | 调整俯仰角（仅 MapLibre / Mapbox；OpenLayers 为二维渲染器不支持） |

快捷键帮助弹窗中的方向键帽以 `↑`/`↓`/`←`/`→` 显示，`Shift` 修饰键与 `+`/`-` 保持原样。OpenLayers 后端会接管地图容器的键盘事件（`tabindex="0"`），并关闭 OpenLayers 默认键盘交互避免重复处理；快捷键帮助弹窗在 OpenLayers 下隐藏两条俯仰快捷键并显示「OpenLayers 为二维渲染器，不支持俯仰快捷键。」说明，同时保留缩放/平移/旋转 10 项地图快捷键。切回其他渲染器时会清理容器 `tabindex` 与监听。

### 图层编辑器菜单

**Layer options** 菜单（触发按钮与 `role="listbox"` 菜单的 `aria-label` 本地化为「图层选项」）支持键盘操作：`ArrowDown` / `ArrowUp` 循环移动（关闭状态下 `ArrowDown` 高亮首个可用项、`ArrowUp` 高亮末个可用项），`Home` / `End` 跳到首尾，`Enter` / `Space` 选择，`Escape` 关闭并归还焦点，`Tab` 或外部点击关闭；禁用项（例如首层不能上移、末层不能下移）会被跳过。

### 可拖拽分栏

- 手柄聚焦后用方向键调整宽度，`Shift + 方向键` 大步长，`Home` / `End` 跳到最小/最大，`Enter` 或双击恢复默认宽度。

更多界面说明见 [编辑器界面与操作](/usage/editor/)。
