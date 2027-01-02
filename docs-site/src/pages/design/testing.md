---
title: "测试策略与 React 对齐"
description: "单元/组件/浏览器回归测试金字塔、Playwright 对齐脚本、data-wd-key 与行为对齐方法。"
---

# 测试策略与 React 对齐

Vue 版的目标是“功能颗粒度对齐 React 原版”，因此测试分为三层：**单元测试**验证 core 逻辑、**组件/应用测试**验证 Vue 交互与服务联动、**无头浏览器回归**验证真实页面与地图引擎行为。

## 测试金字塔

| 层级 | 工具 | 范围 | 典型命令 |
| --- | --- | --- | --- |
| 逻辑单测 | Vitest | `@maputnik/core`、`@maputnik/cordis`、`@maputnik/map` 的服务与工具函数 | `npm run test-workspace` |
| 组件/应用测试 | Vitest + happy-dom + `@vue/test-utils` | `@maputnik/vue-ui` 全部组件与弹窗、`@maputnik/vue-app` 外壳/工具栏/地图预览/组合式函数 | `npm run test-workspace` |
| 类型检查 | `vue-tsc` / `tsc --noEmit` | 五个 workspace 包 | `npm run typecheck-workspace` |
| 浏览器回归 | 无头 Chromium（Playwright / 本地脚本） | 真实页面交互、下拉与输入、弹窗、URL 深链、地图引擎切换 | 手动运行脚本，见 [测试与浏览器回归](/maintenance/testing/) |
| 文档站构建验证 | Batfish build + 本地检查 | `docs-site/` 静态页面、搜索索引、导航、front matter、站内链接与锚点 | `npm run docs:check && npm run docs:build` |

## 当前自动化测试规模

最近一次全量运行（`npm run test-workspace`）的覆盖情况：

| 包 | 测试文件 | 用例数 | 重点覆盖 |
| --- | --- | --- | --- |
| `@maputnik/core` | 11 | 123 | 图层（含 heatmap `source-layer` 与重复复制唯一 `-copy-N` ID、畸形条目跳过、`getSourcesForLayerType` 跳过原始值/数组）、属性函数（含无默认值属性类型安全表达式占位、数组/colorArray 表达式与 zoom 数据函数形态识别）、过滤器、校验（含 `state`/`font-faces` 自有 `constructor` 键规避 style-spec 误判并还原错误路径、嵌套错误路径归一化并保留 `stops[n][m]` 子路径、同字段错误合并去重、`layers[i]` 根级错误映射到 `id`/`type`/`source`/图层级 key、`buildDirtyStyle` 剔除结构性无效图层与畸形 `sources` 根字段/条目并剔除引用无效源的图层）、表达式 lint、样式工具、规范查询、urlopen / diff / hashStyle（含撤销/重做可读差异消息，`addLayer` / `addSource` 不出现 `[object Object]`）、PMTiles 源目录、source 模式识别、引擎目录与版本解析、访问令牌解析（Stadia `api_key` 幂等/查询串/替换与源目录 Token 注入，畸形 `sources`/`glyphs`/`metadata` 安全保留）、`fetchSourceCatalog` 跳过畸形根字段/条目且不触发请求、全局状态原型属性名保留、矢量目录 `prototype` 同名图层与字段安全读写、HTML 导出内联样式 `</script>` 转义、根级 `layers` 畸形校验与 `buildDirtyStyle` 空数组回退、`getStyleLayers` 安全读取以及 `LocalStorageStyleStore.getStoredStyle` 区分空白样式与无数据、第三十轮根 `version` 与根字段畸形校验/`buildDirtyStyle` 预览归一与清理/`getStoredStyle` 保留非法 `version`、第三十一轮 `checkIfSimpleFilter` 旧式结构严格判定（畸形 `filter` 回退表达式编辑器并保留原值）、第三十二轮 `copyPropertyGroup` 使畸形 `paint`/`layout`/`metadata` 在写入、删除、显隐切换与类型切换时重建为干净对象、第三十三轮 `setStyleSectionProperty`/`setStyleMetadataProperty` 重建畸形根分区与根 `metadata`、`setDefaultValues`/`getAccessToken` 保留畸形 `metadata` 不展开下标、`getGlobalStateVariables` 对畸形根 `state` 返回空数组；第三十四轮 `getGlobalStateVariables` 跳过非对象条目、`exportBaseName`/`createExportHtml` 对非字符串 `name` 回退样式 ID / `Map` 标题不抛错、`getAccessToken` 仅采纳字符串令牌值 |
| `@maputnik/cordis` | 2 | 28 | StyleService 提交/历史/选中/图层命令（含移动其他图层跨过选中项保持选中图层、复制图层唯一 ID、heatmap 自动带入 `source-layer`）/源目录合并（含 `constructor`/`toString`/`__proto__` 原型同名键）/diff infos，StyleService 与 sourceCatalogPlugin 畸形 `sources` 容错（保留畸形 sources、errors/dirtyStyle/sourceCatalog 安全、addSource 恢复合法且 dirtyStyle 清空、修复后正常抓取 `vector_layers`），SpecService、assetCatalogPlugin、畸形根 `layers` 容错（保留原值、空列表命令安全、新增图层/撤销恢复、`selectLayerById` 跳过无效条目）、第三十轮畸形根 `version`/根字段保留与 `dirtyStyle` 清理 |
| `@maputnik/map` | 8 | 96 | MapService 生命周期、预览样式同步（含 `state`/`font-faces` 自有 `constructor` 键时跳过 MapLibre 内部 `validateStyle` 误判、普通样式恢复校验、检查器 `buildInspectStyle` 跳过畸形图层、原始值/`null`/数组 `sources` 与引用无效 source 的图层/高亮层，`buildPreviewStyle` 清洗畸形 sources 与图层并在根无效时回退空 sources/补背景占位层，PMTiles 改写与 MapService 源签名/空样式同步对畸形 sources 防护；MapLibre / OpenLayers 预览将原型同名 source / layer ID 重映射为安全预览别名，仅 source ID 不安全时仍重写 `layer.source`，查询参数/返回要素/目录探测/检查器高亮还原原始 ID）与 metadata 访问令牌解析（Stadia `api_key` / MapTiler `{key}`）、错误通道、相机/控件、`controlLocale` 合并进 MapLibre / Mapbox v3 / 1.13 `locale` 与 OpenLayers 后端、Mapbox 1.13 画布 `aria-label` 本地化覆盖、`ZoomControl` 中文全角冒号紧贴数值与 `formatMapLabelValue`、要素事件、查询/投影、运行时目录探测（含原型同名矢量图层）、检查器/调试/搜索、Mapbox GL v3 与 1.13 / 1.13-webgl2 fork、PMTiles 全引擎（含 `__proto__` 源 ID）、OpenLayers 预览重映射与刷新、OpenLayers 自定义键盘导航（缩放/100px 平移/±15° 旋转/修饰键与未就绪安全返回）、畸形根 `layers` 下预览补背景层与检查器样式容错、第三十轮 `buildPreviewStyle`/`buildInspectStyle` 根 `version` 归一与无效相机字段清理 |
| `@maputnik/vue-ui` | 28 | 254 | 全部输入控件、函数面板、过滤器、图层列表（含分组筛选、匹配计数、空态、同名类型徽标去重与窄侧栏头部可访问标签、第二十七轮畸形图层安全行模型/回退文案/筛选/删除）、图层编辑器（含属性筛选与自动展开、heatmap `source-layer` 补齐、缺 id 内联错误与修复、缺失/未知类型禁用占位项、非对象无效条目面板）、HighlightText 无包裹节点 DOM 契约与高亮、Layer options 菜单、全部弹窗与数据源编辑器（含添加图层 heatmap 的 `source-layer` 选择与 GeoJSON 留空、添加图层顶部错误、数据源筛选、全局状态固定底栏/重复与空 key 校验/JSON 字符串引号展示、快捷键帮助含全局状态、折叠分组保留选中图层、调试 maxZoom 关闭前 flush、画廊缩略图降级占位）、i18n 占位符插值、`mapControlLocale()` 33 个地图控件键与关键中文译文、`mapSettingsTitleKey()` 按渲染器映射标题并本地化（含内联 `mapboxgl@1.13`）、ModalDebug 渲染器感知标题与中文全角句号 OSM 说明句、style-spec 枚举值与图层类型中文化（单选/下拉/动态数组/锚点选项与添加图层类型标签）与全套 SVG 图标、代码编辑器 `ModalCodeEditor` 使用 `lint-type="style"` 的 style-spec 语义校验、自动补全 200 项/精灵 80 项上限与高亮滚动、字体/精灵、i18n、UiService 插件、data-wd-key 嵌套结构、`FieldBlock` 自动 `aria-labelledby` 关联与跳过规则、CodeMirror `.cm-content` 无障碍名称随 `ariaLabel` 更新、弹窗关闭焦点恢复与本地化无障碍文案、颜色选择器键盘打开/对话框与滑块 ARIA/Enter-Escape 焦点归还、字段默认本地化标签、symbol 图层 visibility、无默认值属性表达式占位与撤销、过滤器/数组/锚点/全局状态带行号唯一名称、数据源复选框「是/否」与经纬度坐标命名、函数停靠点稳定行 key 与清空 zoom 不重排、数据函数 property 源字段自动补全、`downloadText` 下载触发与异步释放 object URL、弹窗内自动补全 Esc 仅关菜单不关弹窗（含 keyup 不冒泡到 window）、`FontListInput` 规范默认字体栈展示与编辑/删除、`SpecValueInput` 为未设置 `text-font` 传入默认字体栈、`JsonLiteralInput` Enter 提交后失焦 `change` 去重与空值不重复提交、快捷键帮助按渲染器隐藏 OpenLayers 俯仰项并显示二维说明、CodeMirror 折叠/搜索/诊断/补全中文短语、SpecDoc `docOverride` 与 SDK 行标签中文化、Escape 仅在未被内部控件消化时关闭弹窗、`style-error.ts` 11 组错误中文化单测（参数化数组与重载签名、表达式解析/插值/替换函数、下标错误路径、相机上下文、变量与类型转换、rgba 通道越界、多行合并错误逐行翻译、`sources` 根/条目/字段路径中文化）、数据源弹窗畸形 sources 容错（根无效警告、新增数据源重建、原始值/空值条目提示与删除、未知类型仍显示不支持）、`ZoomFunctionPanel`/`DataFunctionPanel` 内联展示保留子路径的字段校验错误、`LayerList` 根 `layers` 无效警告与添加图层恢复、第三十一轮畸形过滤器回退表达式编辑器与 `filter[n]` 内联错误聚合、第三十二轮备注框仅渲染字符串 `metadata["maputnik:comment"]`（畸形 metadata/对象备注不显示 `[object Object]`，修改/清空写回干净 metadata）、第三十三轮 `SpecValueInput` 畸形布尔真值显示未勾选「否」、`ModalSettings` 根 `metadata` 警告与畸形根分区/元数据编辑重建、`ModalGlobalState` 根 `state` 警告与添加变量重建干净 state；第三十四轮 `SourceTypeEditor` 数据源布尔字段严格按 `true` 显示（畸形真值未勾选「否」）、`DynamicArrayInput` 字符串数组畸形元素显示为空、`ModalSettings`/`ModalExport` 仅显示字符串名称/所有者/令牌且 HTML 导出捕获异常、`ModalGlobalState` 跳过畸形条目并显示 `modal:global-state.invalid-entries` 中文重建警告；第三十五轮 `DataFunctionPanel` 畸形 `property`/停靠点 zoom/分类输入值/字符串输出显示为空而非 `[object Object]`/NaN 且非数组 stops 不渲染停靠点表、`SpecValueInput` 字符串字段仅展示字符串且 `FontListInput` 畸形数组项显示空行/非数组不冒充默认字体栈、`ArrayInput` 仅保留类型匹配槽位、`ModalSettings` 的 `terrain.source` 对象/数组显示为空且编辑写回字符串；第三十六轮 `DynamicArrayInput` 按槽位类型与枚举白名单校验有效值（数字须为有限 number、枚举须为命中白名单的字符串、string/color/url 须为字符串），畸形项显示为空行或「无值」下拉，编辑、添加或删除时仅保留合法槽位并写回干净数组；`EnumInput` 新增 `allowEmpty` 使无效枚举显示禁用占位「无值」而不回退首项；`SourceTypeEditor` 瓦片源 `minzoom`/`maxzoom`/`tileSize` 仅在有限数字时原样显示，缺省显示规范默认值（0 / 22 / 512），对象/字符串等畸形值显示为空并仅以占位符提示默认值，编辑后写回数值 |
| `@maputnik/vue-app` | 10 | 66 | 演示样式、表达式预设插件（`supports` 字段类型过滤、数值渐变范围夹取、生成结果 style-spec 校验）、App 外壳（分栏/快捷键与弹窗打开时抑制后台字母键/URL/多弹窗/消息面板）、工具栏与溢出（含主题切换与持久化、下载 JSON 走导出序列化填充令牌并替换非法文件名、渲染器感知设置入口标题与内联 Mapbox 归一化）、`map-error` 错误文案折算（网络失败/HTTP 状态码/未知错误原文）、`map-popup` 弹窗边缘翻转/钳制纯函数、MapPreview（含搜索竞态/清空在途请求/瓦片加载错误中文提示且保留 `ctx.map.error` 原始诊断、查询词改写立即收起旧结果并取消请求、组合框键盘导航与 ARIA 语义、错误态不声明缺失 listbox、弹窗地图像素锚点跟随与移出视野关闭）、工具栏导入拒绝缺失/数组 sources、非对象 JSON、null/缺 id/type 图层与原始值 source 且不改动当前样式、useSidebarLayout（含分隔手柄预留）、toolbar-layout、useMapState；App/工具栏在 OpenLayers 下优先聚焦可键盘交互的地图容器并可回退 `#skip-target-map`、MapPreview GeoJSON 空 `sourceLayer` 弹窗标题；第三十四轮工具栏畸形样式名回退样式 ID /「未命名样式」 |
| **合计** | **59** | **567** | 全部通过 |

新增测试后请同步更新本表与 `packages/README.md` 的测试统计。

## 逻辑层测试（core / cordis / map）

### 纯函数与 store

- core 测试直接构造样式对象调用函数，断言返回值与不可变性（旧对象未被修改）。
- 引擎版本解析测试覆盖 `engineFromMetadata`、`enginesForRenderer`、`normalizeEngineVersion`、内联后缀 `mapboxgl@1.13` / `mapboxgl@1.13-webgl2` 与回退规则。
- `RevisionStore` 与 `undoMessages` / `redoMessages` 在 `urlopen-diff.test.ts` / `style.test.ts` 中验证。

### 服务测试

- `StyleService` 测试通过 Cordis `new Context()` + `ctx.plugin(...)` 注册，捕获 `ctx.on("style/changed")` 等事件断言载荷与触发次数。
- `MapService` 测试大量使用配置注入：`createMap`（伪 MapLibre 实例）、`loadMapboxGl`、`createOpenLayersBackend`，不依赖真实 WebGL 环境即可验证 attach/detach、样式应用、事件路由与故障恢复。
- 插件测试验证 `ctx.effect` 注销行为以及异步抓取请求的序号防过期逻辑（注入 `fetchImpl`）。

## Vue 组件测试

### 测试工具

`packages/vue-ui/src/test-utils.ts` 提供：

```ts
const ctx = createTestContext(initialStyle?);
// 创建包含 SpecService / StyleService / UiService 的 Context；
// 不传 initialStyle 时使用内置最小测试样式 testStyle()

mountWithCordis(Component, ctx, { props, slots, stubs });
// 通过 vueCordisPlugin 注入 Context 并挂载组件
```

- 每个组件都有对应测试，多个小型输入组件可共享同一个测试文件（例如 `InputControls.test.ts`、`FieldInputs.test.ts`、`modals/modals.test.ts`，多数独立组件同目录为 `Component.test.ts`）。
- 测试断言包括：渲染结构（标签、文档折叠、错误提示、按钮禁用态）、事件载荷（`emitted()` 校验）、组件 → Cordis 服务 → 状态变化的闭环（如点击图层列表后 `ctx.style.selectedLayerIndex` 变化）。
- `JsonCodeEditor.vue` 在 happy-dom 下做真实 CodeMirror 6 冒烟，并断言 `ariaLabel` 写到 `.cm-content`；`ModalCodeEditor` 测试断言其以 `lintType="style"` 挂载；其他组件测试可用 `stubs: { JsonCodeEditor: ... }` 轻量替换。无头 Chromium 回归需额外验证无效样式出现 `.cm-lint-marker-error` / `.cm-lintRange-error`、修复后标记清除。
- 表达式预设等扩展点测试通过 `ctx.ui.registerExpressionPreset(...)` 注册、断言按钮出现与点击结果、注销后断言按钮消失。

### 应用层测试

`apps/vue/src` 的测试覆盖：

- `App.test.ts`：应用外壳、可拖拽分栏、消息面板、多弹窗、URL 哈希、快捷键（含 `m` 聚焦 OpenLayers 地图容器及不可聚焦时回退 `#skip-target-map`）、打开弹窗 URL 保留；
- `AppToolbar.test.ts`：品牌、视图切换、语言选择、跳过链接（含 OpenLayers 回退 `#skip-target-map`）、溢出菜单、渲染器感知设置标题（OpenLayers / 内联 `mapboxgl@1.13`）；
- `MapPreview.test.ts`：`ctx.map.attach/detach` 调用、样式同步、错误关闭、瓦片 `AJAXError` 中文错误条与原始 `ctx.map.error` 保留、控件、搜索竞态与清空在途请求；
- `map-error.test.ts`：网络失败、HTTP 401/403/404/429/5xx/400 与未知错误原文的纯函数折算；
- `demo-style.test.ts`、`toolbar-layout.test.ts`、`useMapState.test.ts`、`useSidebarLayout.test.ts`：演示样式、工具栏布局算法与组合式函数。

## 浏览器级回归

由于 happy-dom 不提供真实布局与 WebGL，Vue 版在开发过程中使用无头 Chromium 对本地预览（`npm run vue:dev` 或构建后的 `vite preview`）做深度回归。覆盖场景包括：

- 图层列表：分组折叠/展开、选中与 URL 深链、复制/删除/显隐、拖拽排序、重命名与重复 ID / 非法 paint 校验、图层类型切换与 paint 清理；
- 快捷键与弹窗：单键快捷键、多弹窗、Escape 关闭、输入框聚焦抑制、打开弹窗空 URL 禁用与 Enter 提示、添加图层错误横幅与关闭；
- 无障碍与焦点：设置/数据源/添加图层/调试/导出/全局状态/代码编辑器/图层编辑器等视图全部控件均有可访问名称（原生控件通过 `aria-label`、`aria-labelledby` 或外层 `<label>`），`Escape`（含输入框内）与关闭按钮关闭后焦点归还触发按钮，Tab/Shift+Tab 锁定在最顶层弹窗内，CodeMirror `.cm-content` 无障碍名称与字段标签/本地化文案一致；图层属性不再暴露原始英文 key，过滤器两行/动态数组/锚点/全局状态删除按钮名称唯一且带行号，数据源复选框显示「是/否」并带「聚合/线条度量/生成要素 ID」名称，图片坐标带「左上角坐标 经度/纬度」；
- 工具栏：溢出菜单、下载/导入 JSON、演示与空白样式；
- 无障碍滤镜与侧栏拖拽（键盘/双击重置/窄视口约束）；
- 地图交互：要素弹窗、检查器悬停/点击固定与关闭、搜索定位与空提交清理、使用当前地图视图；
- 全部输入控件：数字草稿 `"0."` 与越界恢复、范围滑块吸附与键盘步进、颜色选择面板通道/遮罩/视口钳制/RTL、颜色输入 Enter/ArrowDown 打开对话框并聚焦饱和度面板、Tab 顺序（饱和度/明度→色相→透明度→HEX）、SV/色相/透明度键盘调整与 `aria-valuenow`/`aria-valuetext` 更新、Enter/Escape 关闭并归还触发输入焦点且 keyup 不冒泡到全局、SpritePicker 键盘/翻转/DPR、自动补全组合框、URL 即时校验与 Enter 提交；
- 图层编辑器：Layer options 菜单键盘与禁用项、触发按钮/菜单本地化「图层选项」aria、字段文档按钮本地化 aria、范围滑块「范围」后缀、折叠状态在切换图层时重置/移动重命名保持、表达式编辑器 `.cm-content` `aria-label` 对齐字段标签；
- 全量属性表达式：逐个切到 10 种图层类型（`fill` / `line` / `symbol` / `circle` / `heatmap` / `fill-extrusion` / `raster` / `hillshade` / `color-relief` / `background`，共 159 个规范字段、142 个表达式/高程转换按钮、17 个无按钮字段），逐一点击转换按钮并以 style-spec `validateStyleMin` 校验生成的每个表达式，随后执行撤销/删除并核对回到字面量；再逐个点击全部 205 个 ∑ 数据函数 / Z 缩放函数按钮并校验其转出的表达式，确认无 `["literal", null]`、无非法占位、无控制台错误；同时核对 `symbol` 图层 `visibility` 的「显示/隐藏」切换与全字段中文标签；
- 函数面板深度交互：fill-opacity 字面量 `0` 转 Z 缩放函数 / ∑ 数据函数后停靠点输出保持 `0`；修改 zoom 触发重排时行与聚焦输入跟随停靠点、缩放/数据函数停靠点重排后输出值不串行；添加/删除停靠点与剩一个停靠点退化字面量；数据函数 `default=0` 保留；数据函数 ⇄ 缩放函数保留 `base`、清空 base；数据函数转表达式、interpolate 表达式撤销禁用、删除回退规范默认值；identity 数据函数转 `[`get`, prop]` 表达式并可撤销回 identity；全程样式校验通过、0 控制台错误（Windows 无头 Chromium 43 项检查）；
- 弹窗与数据源：设置弹窗字段、Vector source ID 映射、全局状态变量增删、数据源类型切换字段隔离/校验/添加图层组合框 source 与 source-layer；
- 引擎切换：MapLibre / Mapbox GL JS v3 令牌缺失与填写 / 1.13 / 1.13-webgl2 / OpenLayers 的挂载、投影、调试弹窗与视图重置。
- 第十一轮回归（39 项检查）：带 `constructor` 全局状态变量与 `font-faces` 条目、`__proto__`/`constructor`/`toString` 状态键的样式通过编辑器校验并在真实 MapLibre 预览中加载且无错误浮层；数据源 toggle、全局状态编辑/重载/导出往返保持自有键；图层复制/删除/撤销后校验仍通过；撤销状态栏展示可读的 `Undo addLayer red before green` 而非 `[object Object]`。
- 第十二轮回归（22 项检查）：JSON 载入含 `__proto__`/`constructor`/`toString` source 与 layer ID 的样式后在真实 MapLibre 正常加载并绘制（0 page/console errors、无地图错误浮层、校验通过），点击地图中心弹窗显示并选中原始 `toString` 图层，`constructor` 矢量源的过滤器属性自动补全列出 `class`/`depth`，导出 JSON 保留自有 `__proto__` 源与全部原始图层 ID 且不含 `__maputnik_*` 预览别名。
- 第十五轮回归（25 项检查）：OpenLayers 地图容器带 `tabindex="0"`、`m` 将焦点移入容器并显示键盘焦点外框、调试工具箱显示 center/rotation、`+`/`Shift++`/`-`/`Shift+-` 缩放 12→13→15→14→12、`ArrowUp`/`ArrowLeft` 平移约 100px（中心 23.14→23.17、113.26→113.23）且反向按键还原、`Shift+ArrowRight`/`Shift+ArrowLeft` 旋转 0.26→0.00 rad、快捷键帮助在 OL 下显示 10 项地图快捷键与二维渲染器说明且不含俯仰项、Escape 关闭；在设置弹窗切回 MapLibre 后 OL 容器移除 `tabindex`、MapLibre canvas 可被 `m` 聚焦、键盘 `+` 仍可缩放、快捷键帮助恢复 12 项且无 OL 说明；GeoJSON 图层检查器属性弹窗标题显示 `src-geo` 而非 `src-geo:`；全程 0 页面异常、0 控制台错误。
- 第十六轮回归（28 项检查）：符号图层的类型下拉选项全部中文化（`背景/填充/线/符号/栅格/圆/三维填充/热力图/山体阴影/颜色浮雕`）且当前选中「符号」；图层列表快速添加下拉选项同样中文化，行内类型徽标显示中文名（第二十一轮起 `title` 也同步中文化），筛选框既支持中文类型名高亮也兼容原始英文类型名；编辑器内无残留英文枚举标签；`symbol-placement` 单选为「点/线/线中心」、`symbol-height-anchor` 单选为「地面/绝对」、`symbol-z-order` 单选为「自动/视口 Y/源」、`text-transform` 单选为「无/大写/小写」、`icon-overlap` 单选为「从不/始终/协作」，`text-justify`/`icon-text-fit`/`text-rotation-alignment`/可变锚点下拉与 `text-writing-mode` 动态数组均中文化；可见性单选仍为「显示/隐藏」；选择「线中心」写入 `layout["symbol-placement"] = "line-center"`，原生单选框方向键 `point → line → point`；按中文标签「圆」「符号」切换类型并回写 `circle`/`symbol`；Add Layer 弹窗类型选项同样中文化；0 页面异常、0 控制台错误。
- 第十七轮回归（22 项检查）：设置投影选项「未定义/墨卡托/地球/垂直透视」与光源锚点「无值/地图/视口」中文化且选择后回写原始枚举值；调试弹窗标题「MapLibre 设置」与开关「显示瓦片边界/显示碰撞框/显示过度绘制检查」中文化且保留原始 `modal:debug.*` test id；数据源 ID 占位符「源ID」、数据源类型中文地址选项（TileJSON 地址/瓦片 URL/PMTiles）与瓦片方案「XYZ（Slippy 切片命名方案）/TMS（OSGeo 规范切片方案）」；画廊「空白样式」中文化且「Americana」等品牌名保留；添加图层占位符「图层 ID」；全局状态空态中文说明（保留 `expressions/#global-state` 链接）与 SDK 行「基础功能」；图层 JSON 编辑器与代码编辑器折叠提示「折叠代码行/展开代码行」；CodeMirror 搜索面板占位符「查找/替换」、选项「区分大小写/正则表达式/全词匹配」与按钮「下一个/全部替换」；搜索面板按 Escape 只关闭面板不关闭弹窗；0 页面异常、0 控制台错误。
- 第十八轮地图控件本地化回归（37 项检查）：MapLibre / OpenLayers / Mapbox GL JS 1.13 / Mapbox GL JS v3 四引擎映射均无挂载错误；MapLibre 画布 `aria-label=地图`、缩放读数「缩放：13.00」（全角冒号容器 gap=0px）、放大「放大」/缩小「缩小」/指北针「拖动旋转地图，点击重置正北」/版权「切换版权信息」的 `title` 与 `aria-label` 中文化，点击放大后读数更新为「缩放：14.00」；OpenLayers 地图区域 `aria-label=地图视图`、`.maputnik-ol-zoom`「缩放：13.00」、默认缩放/旋转/版权按钮中文标题、点击放大后覆盖层「缩放：14.00」，开启调试工具箱后浮层标签为「光标：」「中心：」「旋转：」且显示真实坐标/中心/旋转读数；Mapbox GL JS 1.13 与 v3 的画布 `aria-label=地图`、缩放读数「缩放：13.00」且 gap=0px、放大/缩小/指北针/版权中文标题、Logo `aria-label=地图标志`，v3 点击放大后读数「缩放：14.00」；0 页面异常、0 应用控制台错误（仅排除 Mapbox v3 `events.mapbox.com` 遥测请求被环境拒绝的噪声）。
- 第十九轮渲染器设置与错误提示回归（48 项检查）：MapLibre / OpenLayers / Mapbox GL JS 1.13 / Mapbox GL JS v3 四引擎工具栏 `nav:maplibre-settings` label/title 与 `ModalDebug` 标题分别显示「MapLibre 设置」「OpenLayers 设置」「Mapbox 设置」「Mapbox 设置」，内联 `mapboxgl@1.13` 同样归一化为「Mapbox 设置」且 GL 开关与地图渲染正常；调试开关按渲染器显示（GL 三开关 / OpenLayers 仅调试工具箱）；OSM 链接说明句为「在 OSM 中打开。在 openstreetmap.org 上打开当前视图」，无英文半角句点且提示句 `margin-inline-start=3px`；坏瓦片源下 MapLibre 错误条为「网络请求失败：<url>」、Mapbox 1.13 裸 `Failed to fetch` 为「网络请求失败」、Mapbox v3 为「网络请求失败：<url>」，均无 `AJAXError`/`Failed to fetch`，role=alert 且点击关闭后消失；四引擎最小 200px 地图面板搜索栏 `bottom: 40px`，Mapbox v3 Logo 与搜索栏不重叠；窄面板下错误条底部 82px 位于搜索栏上方不重叠；0 页面异常、0 应用控制台错误（坏瓦片请求失败与 Mapbox 遥测作为预期网络噪声排除）。
- 第二十轮回归（16 项检查）：style-spec 校验/表达式/函数错误、CodeMirror 样式语义诊断、JSON 语法诊断与远程样式加载错误均显示中文模板并保留错误路径/行列/HTTP 状态码，0 页面异常。
- 第二十一轮回归（11 项检查）：图层类型徽标 `title` 与可见中文名一致（不再暴露原始英文类型），校验错误徽标 `title`/`aria-label` 为「N 个校验错误」，图层编辑器标题使用全角冒号「图层：'id'」，0 页面异常。
- 第二十二轮回归（20 项检查）：旧式过滤器关键字运算符显示「属于/不属于/存在/不存在」并写回原始 `in`/`!in`/`has`/`!has`，函数类型下拉显示「插值/分类/区间/指数/恒等」并写回原始 `interpolate`/`categorical`/`interval`/`exponential`/`identity`；选择「属于」写回 `["all",["in","kind","poi"]]`、选择「存在」写回 `["all",["has","kind"]]` 并隐藏参数框，选择「分类」生成合法数据函数且撤销恢复缩放函数，0 页面异常。
- 第二十三轮回归：快捷键帮助弹窗地图快捷键方向键帽显示为 `↑/↓/←/→`（`Shift`/`+`/`-` 保持标准键名），MapLibre 与 OpenLayers 模式均无英文 `Up/Down/Left/Right` 残留，快捷键数量（12/10）与中文说明不变，0 页面异常；同步修正文档中过时的徽标 `title`、词典与测试统计描述。
- 第二十四轮回归：设置弹窗「字形URL」属性文档的 SDK 支持表行标签显示「基础功能 / 省略以使用本地字体」，版本号 `0.0.16/0.1.1/0.1.0/5.11.0` 与问题链接 `#165` 保持原样；「俯仰角」属性文档显示「0–60 度 / 0–85 度 / 0–180 度」且无 `degrees`/`omit to use local fonts` 英文残留，表格无横向溢出，0 页面异常；`SpecDoc` 单测同时覆盖缺失单元格「否」、`supported`/`wontfix` 状态与链接保留。
- 第二十五轮回归（17 项检查）：校验错误栏与字段内联错误显示中文模板——raster-dem 自定义编码提示「在 ... 中，仅当 "encoding" 设置为 "custom" 时才能使用 ...。当前编码：...」、`raster-dem` 数据源对应的「山体阴影 / 颜色浮雕」图层类型名、图层同时设置 `resampling` 与 `raster-resampling` 的冲突说明、格式化文本错误、无效颜色值、`get` 重载签名「参数类型需要为（字符串） | （字符串，对象），实际为（）」、分支标签重复/非整数、插值严格升序与 pitch 相机上下文错误均无英文模板残留；代码编辑器对未知变量、分类函数多行提示与 `get` 签名显示中文诊断；0 页面异常。
- 第二十六轮回归（10 项检查）：底部错误栏保留并中文化 `stops[0][0].value` / `stops[1][0].value` / `stops[1][1]` 子路径、分类函数提示与 `Invalid rgba value [300, 0, 0, 1]` 通道越界提示；labels 数据函数面板与 zoom 函数面板内联显示保留子路径的多条错误（`white-space: pre-line`，5 行/79px）；dot 表达式字段内联显示 `get` 参数与 rgba 越界中文错误；简单过滤器行内错误与无错误字段不误报；0 页面异常。
- 第二十七轮回归（23 项检查）：畸形/缺字段图层不再让编辑器或预览崩溃——缺 `id`/缺 `type` 样式恢复保留用户样式，图层列表显示中文回退（「未命名图层 / 未知类型 / 无效图层」）与禁用操作，编辑器顶部显示「图层：…」并在 ID 字段展示必填错误、补齐后恢复；缺失/未知类型下拉显示禁用「未知类型」占位项并可修复；`null`/原始值图层条目显示「无效的图层条目」说明与删除按钮，不参与前缀分组且不导致本地存储或 `?style=` 恢复失败；底部错误栏把 `layers[i]` 根级错误映射到「图层 未命名图层：缺少必填属性 "id"」「图层 'no-type'：必须提供 "type" 或 "ref"」「图层 #0：需要对象，实际为空值」并可切换选中图层；`constants` 弃用错误中文化为「constants 字段自 v8 起已弃用」；地图预览画布正常、全程 0 页面异常。
- 第二十八轮回归（23 项检查）：畸形 `sources` 根字段与条目容错——`sources: null` 保留原样式/本地存储与背景图层，底部错误栏显示「数据源：需要对象，实际为空值」且标题显示「1 个校验错误」，地图预览无错误条；数据源弹窗显示「当前样式的数据源结构无效（需要对象）」警告与空状态（`modal:sources.invalid-root`），新增 `fresh` GeoJSON URL 数据源后重建合法 `sources` 对象、警告消失并恢复校验通过；`sources` 含合法 GeoJSON 与数字/`null`/未知 `type` 条目时页面不白屏、4 个图层保留，底部错误栏中文显示「数据源 'badNumber'：需要对象，实际为数字」「数据源 'badNull'：需要对象，实际为空值」「数据源 'badBogus' 的字段 'type'：需要以下值之一：…」，弹窗显示「数据源条目无效（需要对象）」与「不支持的数据源类型」，删除数字条目后本地存储仅移除该项并保留其他源，合法多边形继续渲染且无地图错误；畸形源下切换检查器视图正常；孤立无效条目逐个删除后错误栏清空并恢复「校验通过」；`sources` 为非空数组/缺省/字符串分别显示中文校验错误、不回退演示样式且预览稳定；全程 0 页面异常。
- 第二十九轮回归（19 项检查）：根级 `layers` 畸形容错与空白样式持久化——`layers: null`/对象/字符串/数字/缺失均保留用户样式与本地存储原始值，不回退演示样式，底部错误栏显示中文校验错误（`layers: 需要数组，实际为…` / `缺少必填属性 "layers"`），图层列表显示「当前样式的图层结构无效（需要数组）」警告（`layer-list.invalid-root`）与空态，地图预览显示「预览已忽略无效属性」并保留画布，无地图错误与页面异常；`layers: null` 下代码编辑器可打开并显示原始 `layers: null`、检查器视图切换正常；选择「背景」后点击添加图层重建合法 `layers` 数组并写入本地存储，警告与错误清空、恢复校验通过且刷新后保持；合法空白样式（`layers: []`）、工具栏「新建空白样式」、删除最后一个图层三种路径刷新后均保持空白样式与空状态；全部 24 组浏览器回归（历史 21 组 + 第二十七至二十九轮）共 553/553 项通过（历史 21 组 488/488；本轮 19 项，另含第 27 轮 23 项、第 28 轮 23 项）。
- 第三十轮回归（31 项检查）：根级 `version` 与样式根字段容错——`version` 缺失/`null`/字符串/非 8 数字/对象均保留用户样式与本地存储原值，刷新不回退演示样式，底部错误栏显示中文必填/枚举错误，地图预览显示「预览已忽略无效属性」且画布正常、无地图错误条（预览 `version` 归一为 8），在代码编辑器编辑后自动修复为 `version: 8` 并恢复「校验通过」；`center`/`zoom`/`bearing`/`pitch`/`name`/`glyphs`/`sprite`/`light`/`terrain`/`sky`/`transition`/`projection` 畸形值保留原值与完整图层列表，中文校验错误无英文模板残留，地图预览不再报引擎错误；混合畸形根字段下设置弹窗与检查器模式正常，0 页面异常。全部 25 组浏览器回归（历史 24 组 + 第三十轮）共 584/584 项通过（历史 24 组 553/553）。
- 第三十一轮回归（23 项检查）：畸形过滤器回退表达式编辑器并保留原始 JSON——9 种畸形 `filter`（`["all",{a:1}]`、`["all",null]`、`["all","bad"]`、`["any",123]`、`["none",[]]`、嵌套畸形、`["==",123,"x"]` 等）均显示表达式编辑器、保留原值、无 `.mut-single-filter`/`.mut-filter-unsupported` 与渲染/控制台异常，底部错误栏与字段下方内联错误均为中文且无英文模板残留，图层列表与地图预览正常并显示「预览已忽略无效属性」；删除无效表达式后恢复校验通过并写回 `["all"]`；合法旧式过滤器仍使用可视化面板，合法嵌套过滤器仍显示不支持提示并可升级，合法表达式过滤器原值保持不变；0 页面异常。全部 26 组浏览器回归（历史 24 组 + 第三十、三十一轮）共 607/607 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项）。
- 第三十二轮回归（17 项检查）：畸形图层 `paint`/`layout`/`metadata` 分组容错——畸形 `paint` 字符串/数组加载时保留原值并显示中文校验错误与「预览已忽略无效属性」，编辑 `fill-opacity` 后仅写回单一合法属性（无 `"0"`/`"1"`/`"2"` 垃圾键）并恢复校验通过；畸形 `layout` 字符串/数组切换显隐后重建仅含 `visibility` 的布局对象，隐藏/显示状态、`aria-pressed` 与校验同步恢复；畸形 `metadata` 字符串/数组/对象备注显示为空、写入备注重建干净 metadata、清空删除 metadata，无 `[object Object]`；畸形 `paint`/`layout` 切换图层类型清理为空对象；正常对象编辑、显隐与备注回归保持；0 页面/控制台异常。全部 27 组浏览器回归（历史 24 组 + 第三十至三十二轮）共 624/624 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项）。
- 第三十三轮回归（17 项检查）：畸形根 `metadata`/样式分区/`state` 与布尔值容错——根 `metadata` 字符串或数组加载保留原值并显示「校验通过」，设置弹窗显示中文重建警告（`modal:settings.invalid-metadata`），切换渲染器或写入访问令牌后重建只含新字段的干净 `metadata`（无 `"0"`/`"1"` 下标垃圾键）且警告消失；`light`/`terrain`/`sky`/`transition`/`projection` 混合字符串与数组畸形加载保留 5 个原值并显示 5 条中文对象错误、地图预览正常，逐项编辑后 5 个分区均重建为只含新属性的干净对象、底部错误清空并恢复校验通过；根 `state` 字符串/数组显示中文对象错误，全局状态弹窗显示中文重建警告（`modal:global-state.invalid-root`）与空态而不展开 `0`/`1`/`2` 伪变量，添加变量后重建 `{ key1: { default: "value" } }` 并恢复校验通过；`fill-antialias` 为畸形字符串/数字时校验报告中文布尔错误，复选框保持未勾选「否」而非误显示「是」，点击后写回合法 `true`、显示「是」并恢复校验通过；全程 0 页面/控制台异常。全部 28 组浏览器回归（历史 24 组 + 第三十至三十三轮）共 641/641 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项）。
- 第三十四轮回归（16 项检查）：畸形根 `name`/`owner`/`glyphs`/`sprite`、metadata 访问令牌、数据源布尔字段、视频源字符串数组与全局状态条目容错——根 `name` 对象/数字/数组时工具栏回退显示样式 ID，设置弹窗名称/所有者/字形/精灵输入仅显示字符串或原始 JSON 而不出现 `[object Object]`，底部保留 3 条中文类型错误，保存 JSON / 生成 HTML / 工具栏快速下载均回退 `r34.json` / `r34.html` 并提示已保存、无未捕获异常，编辑名称后恢复字符串并清除 name 错误；根 `name` 与 `id` 均畸形时工具栏显示「未命名样式」、HTML 导出回退 `style.html`；畸形 metadata 访问令牌输入为空且不显示 `[object Object]`，写入后重建为字符串；数据源 `cluster`/`lineMetrics`/`generateId` 畸形真值显示未勾选「否」并保留 3 条中文布尔错误，点击后写回 `true`、显示「是」并恢复校验通过；视频源 `urls` 对象元素输入为空而不是 `[object Object]`，编辑为合法 URL 后恢复字符串数组并通过校验；全局状态混合条目仅显示合法变量并显示列出无效 key 的中文重建警告（`modal:global-state.invalid-entries`），编辑或添加变量后移除畸形条目并重建干净 `state`，仅畸形条目时为空态加警告且添加后不产生空对象条目；全程 0 页面异常（视频源编辑仅出现 example.com 外部视频 CORS 网络日志）。全部 29 组浏览器回归（历史 24 组 + 第三十至三十四轮）共 657/657 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项、第三十四轮 16 项）。
- 第三十五轮回归（6 项检查）：畸形数据函数、字符串/字体数组与地形字段容错——畸形 `fill-opacity` 数据函数（`property` 对象、`stops[0][0].zoom` 对象、分类输入值对象、`default` 对象）在面板中显示为空行而不是 `[object Object]`/`NaN`，底部中文校验与地图预览错误保留，逐项编辑后写回干净函数（`property=kind`、`stops=alpha→0.8 / b→0.5`、`default=0.8`）并清除图层错误；`symbol` 图层 `text-field=42` 显示为空而不是 `42`，`text-font=["Arial",42,true]` 显示 `Arial` 加两个空行而不是 `42`/`true`，编辑后写回字符串与 `["Arial","Noto Sans"]` 并清除对应校验错误；样式设置 `terrain.source` 为对象、`exaggeration` 为字符串时两个输入框均为空（`exaggeration` 仅显示占位 `1`）而不出现 `[object Object]`，编辑后写回 `terrain={source:"dem",exaggeration:1.5}` 并清空底部校验错误；全程 0 页面/控制台异常。全部 31 组浏览器回归（历史 24 组 + 第三十至三十六轮）共 671/671 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项、第三十四轮 16 项、第三十五轮 6 项、第三十六轮 8 项）。

- 第三十六轮回归（8 项检查）：畸形动态数组与瓦片源数字字段容错——`line-dasharray: [1,"bad",4,true]` 显示为 `1 / 空 / 4 / 空` 而非伪装数字，底部与字段内联中文错误完整且无 `NaN`/`[object Object]`，点击「添加值」过滤 `"bad"`/`true` 并写回 `[1,4,0]` 且清除该图层错误；`text-variable-anchor: ["center","bad",42]` 的三个下拉为「中心 / 无值 / 无值」，`text-writing-mode: ["horizontal","bad",1]` 仅合法项对应的原生单选框选中，编辑第一项并添加值后分别写回 `["left","center"]` 与 `["vertical","horizontal"]` 并清除该图层错误；瓦片源 `vec` 的 `minzoom`/`maxzoom` 与 `rast` 的 `minzoom`/`tileSize` 畸形值显示为空并仅以占位符提示 `0`/`22`/`512`（`rast.maxzoom=12` 正常保留），畸形 `tiles` 项显示为空行；点击瓦片 URL「添加值」过滤数字 42/对象/布尔值并写回仅含原有效 URL 与空新行的字符串数组，随后编辑数字字段写回 `vec={minzoom:3,maxzoom:6}`、`rast={minzoom:2,maxzoom:12,tileSize:256}`，底部错误与源校验错误清空，Maputnik SVG favicon 链接加载 200，全程 0 页面/控制台异常。全部 31 组浏览器回归（历史 24 组 + 第三十至三十六轮）共 671/671 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项、第三十四轮 16 项、第三十五轮 6 项、第三十六轮 8 项）。
- 第十四轮回归（36 项 OpenLayers 交互检查 + 23 项修复检查 + 像素采样）：OpenLayers 真实编辑 `circle-radius`/`circle-color`、缩放函数 ⇄ 表达式 ⇄ 删除表达式、复制/删除/撤销、调试工具箱中心与光标坐标、默认缩放按钮、Nominatim 搜索 flyTo 与 JSON 导出（36/36）；像素采样确认半径 28→48、半径 10、颜色 `#ff5500`→`#00aa55`、图层隐藏/显示均真实反映到画布（可见中心与偏移像素随之变化，0 地图/页面/控制台错误）。修复回归 23/23：heatmap 从 vector 源添加时弹窗与编辑器显示 `source-layer` 并自动/手动写入 `water`，校验通过且无地图错误；heatmap 使用 GeoJSON 源时 `source-layer` 留空且不写入图层；重复复制同一原始图层依次生成 `water-a-copy` / `water-a-copy-2` / `water-a-copy-3`，全部唯一且样式校验通过。
- 第十三轮回归（36 项检查）：MapLibre 使用仅 source ID 为 `__proto__`/`constructor`/`toString`、图层 ID 全部安全的样式，真实加载瓦片/GeoJSON（0 page/console errors、无错误浮层），点击弹窗显示原始 `center-dot` 图层并回填编辑器，`constructor` 矢量源的过滤器自动补全列出 `class`/`depth`，导出保留原始 source ID 与安全图层 ID 且无预览别名；OpenLayers 使用 source 与 layer ID 都含原型同名、`source-layer` 使用安全名的样式，真实加载并渲染 GeoJSON 图层（0 page/console errors、无错误浮层），弹窗还原原始 `constructor` 图层 ID 并可回填编辑器，切换另一图层可见性触发样式刷新后弹窗仍正确还原，导出保留原始 ID 且无预览别名。另有隔离的 18 案例引擎矩阵（OpenLayers / Mapbox GL JS 1.13）：14 个非 `source-layer` 原型名案例在修复后全部通过，4 个失败的 `source-layer` 原型名案例确认来自 `ol-mapbox-style@13` 与 Mapbox GL JS 1.13 fork 的普通对象索引限制（MapLibre / Mapbox v3 正常）。

这些浏览器验证脚本通常放在系统临时目录或作为本地验证工具使用，不进入仓库（文档站的长期回归脚本是 `docs-site/scripts/check-docs-browser.mjs`）；仓库内长期保留的是上表的 Vitest 测试套件。每次改动编辑器后应至少运行 `npm run test-workspace`、`npm run typecheck-workspace`、`npm run vue:build`，涉及真实交互的改动再补充浏览器回归。

## 如何对齐 React 新行为

1. **先从 React 版找行为基准**：读 `src/` 中对应组件/库，记录 DOM 结构、`data-wd-key`、`aria-*`、默认值、错误提示与边界处理。
2. **逻辑先下沉到 core**：若行为包含数据变换，先在 `@maputnik/core` 实现或复用已有函数，并补单测；不要只在 Vue 组件里写逻辑。
3. **服务状态放 cordis**：需要跨组件共享或驱动地图的状态变更应成为 `StyleService` / `MapService` 的方法，并派发事件。
4. **组件对齐交互细节**：包括草稿输入、键盘导航、焦点归还、禁用态、`aria-*`、`data-wd-key` 与错误元素 class。
5. **补组件测试与浏览器回归**：组件测试覆盖渲染与事件闭环；浏览器脚本覆盖真实点击、下拉、弹层位置与滚动等 happy-dom 测不到的行为。
6. **更新文档与变更日志**：更新 `CHANGELOG.md`、`packages/README.md` 与本网站对应页面（使用指南 / 设计文档 / 接口参考 / DOM 契约）。

## 常见回归陷阱

- **弹窗错误位置**：React 对照脚本常断言 `.maputnik-modal-error`；Vue 版错误元素需要同时带 `maputnik-modal-error` 类（例如 `modal-add-layer.error` 横幅），否则既有脚本失败。
- **折叠状态**：图层编辑器只应在显式 `selectLayer` 时重置折叠；用 `selectedLayerIndex` 简单 watch 会在移动/重命名时误重置，必须依赖 `selectionRevision`。
- **`shallowRef` 与原地修改**：`useStyleState` 使用 `shallowRef`，样式变化必须产生新对象引用；绝不能在服务或组件中原地 `push` / 修改 `style.layers`。
- **异步目录请求竞态**：源目录与资源目录抓取必须保留请求序号检查与 key 比较，否则快速切换样式会出现旧结果覆盖新结果。
- **地图实例泄漏**：`attach` 的异步创建若在完成前 `detach`，必须销毁迟到实例；否则测试/切换引擎后会出现多个地图或事件重复派发。
- **Mapbox 令牌**：测试 Mapbox v3 分支时应注入 `loadMapboxGl` 或通过 metadata 提供令牌，避免触发真实网络请求；缺少令牌路径本身也应有测试覆盖。
