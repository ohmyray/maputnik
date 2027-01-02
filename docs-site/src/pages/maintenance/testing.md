---
title: "测试与浏览器回归"
description: "workspace 单测、类型检查、构建验证、无头 Chromium 回归与新增测试编写规范。"
---

# 测试与浏览器回归

本页是提交改动前的验证清单与测试编写指南。测试分层与 React 对齐方法见 [测试策略与 React 对齐](/design/testing/)。

## 提交前最低验证清单

在仓库根目录依次执行：

```bash
# 1. 全量单元测试 + 组件测试（5 个 workspace 包）
npm run test-workspace

# 2. 全量类型检查
npm run typecheck-workspace

# 3. Vue 应用生产构建（含 vue-tsc）
npm run vue:build
```

最近一次基准结果（供回归对比）：

| 包 | 测试文件 | 用例数 |
| --- | --- | --- |
| `@maputnik/core` | 11 | 123 |
| `@maputnik/cordis` | 2 | 28 |
| `@maputnik/map` | 8 | 96 |
| `@maputnik/vue-ui` | 28 | 254；第三十六轮 `DynamicArrayInput` 按槽位类型与枚举白名单校验有效值（数字须为有限 number、枚举须为命中白名单的字符串、string/color/url 须为字符串），畸形项显示为空行或「无值」下拉，编辑、添加或删除时仅保留合法槽位并写回干净数组；`EnumInput` 新增 `allowEmpty` 使无效枚举显示禁用占位「无值」而不回退首项；`SourceTypeEditor` 瓦片源 `minzoom`/`maxzoom`/`tileSize` 仅在有限数字时原样显示，缺省显示规范默认值（0 / 22 / 512），对象/字符串等畸形值显示为空并仅以占位符提示默认值，编辑后写回数值 |
| `@maputnik/vue-app` | 10 | 66 |
| **合计** | **59** | **567** |

任何用例数减少或新增失败都需要在提交说明中解释原因。新增测试后同步更新本表、[测试策略与 React 对齐](/design/testing/) 与 `packages/README.md`。

第二十五轮回归（17 项检查）：校验错误栏与字段内联错误显示中文模板——raster-dem 自定义编码提示、`raster-dem` 数据源对应的「山体阴影 / 颜色浮雕」图层类型名、`resampling` 与 `raster-resampling` 冲突说明、格式化文本错误、无效颜色值、`get` 重载签名「参数类型需要为（字符串） | （字符串，对象），实际为（）」、分支标签重复/非整数、插值严格升序与 pitch 相机上下文错误均无英文模板残留；代码编辑器对未知变量、分类函数多行提示与 `get` 签名显示中文诊断；0 页面异常。

第二十六轮回归（10 项检查）：复现 labels 旧式数据函数与 dot 表达式/rgba 越界场景——底部错误栏保留并中文化 `stops[0][0].value` / `stops[1][0].value` / `stops[1][1]` 子路径、分类函数提示与 `Invalid rgba value [300, 0, 0, 1]` 通道越界提示，无英文模板残留；labels 数据函数面板与 zoom 函数面板内联显示保留子路径的多条错误（`white-space: pre-line` 多行排版，5 行/79px）；dot 表达式字段内联显示 `get` 参数与 rgba 越界中文错误；简单过滤器行内错误与无错误字段不误报；0 页面异常。

第二十七轮回归（23 项检查）：覆盖畸形/缺字段图层容错——缺 id、缺 type、`null` 图层、非对象条目、重复 id 与 `?style=` URL 载入场景下恢复/校验/编辑/删除/预览均不崩溃，列表与编辑器回退文案及内联错误中文化，底部错误栏根级错误映射正确，`constants` 弃用提示中文化，0 页面异常。

第二十八轮回归（23 项检查）：覆盖畸形 `sources` 根字段与条目容错——`sources: null`/非空数组/缺省/字符串、原始值/`null`/数组/未知 `type` 条目下保留用户样式与图层列表、无页面异常与地图错误，底部错误栏显示中文数据源错误，数据源弹窗显示根无效警告或「数据源条目无效（需要对象）」/「不支持的数据源类型」并提供新增/删除修复，删除无效条目后恢复校验通过，合法数据源图层在预览中继续渲染，畸形源下检查器视图正常；0 页面异常。

第二十九轮回归（19 项检查）：覆盖根级 `layers` 畸形容错与空白样式持久化——`layers: null`/对象/字符串/数字/缺失均保留用户样式与本地存储原始值，底部错误栏显示中文校验错误，图层列表显示 `layer-list.invalid-root` 警告与空态，地图预览保留画布且无错误条，代码编辑器/检查器视图不崩溃；添加图层后重建合法数组并刷新保持；合法空白样式、工具栏「新建空白样式」与删除最后一个图层三种路径刷新后均保持空白样式与空状态；0 页面异常。全部 24 组浏览器回归（历史 21 组 + 第二十七至二十九轮）共 553/553 项通过。

第三十轮回归（31 项检查）：覆盖根级 `version` 与根字段畸形容错——`version` 缺失/`null`/字符串/非 8 数字/对象保留样式与存储原值、刷新不回退演示样式、中文必填/枚举错误、地图预览无错误并可通过代码编辑器自动修复为 8；`center`/`zoom`/`bearing`/`pitch`/`name`/`glyphs`/`sprite`/`light`/`terrain`/`sky`/`transition`/`projection` 畸形字段保留原值、图层完整、中文错误且地图预览无错误；设置弹窗与检查器模式正常，0 页面异常。全部 25 组浏览器回归（历史 24 组 + 第三十轮）共 584/584 项通过（历史 24 组 553/553）。

第三十一轮回归（23 项检查）：覆盖畸形图层 `filter` 容错与复核——9 种畸形过滤器（对象/`null`/原始值/畸形组合子项/非法旧式参数）保留原始 JSON、回退表达式编辑器、无可视化面板与渲染异常，底部错误栏和字段内联错误均中文化且无英文模板残留，地图预览显示「预览已忽略无效属性」；删除无效表达式后恢复校验通过并写回 `["all"]`；合法旧式过滤器可视化面板、合法嵌套过滤器升级提示与合法表达式原值保持不变；0 页面异常。全部 26 组浏览器回归（历史 24 组 + 第三十、三十一轮）共 607/607 项通过（历史 24 组 553/553）。

第三十二轮回归（17 项检查）：覆盖畸形图层 `paint`/`layout`/`metadata` 分组容错——畸形 `paint` 字符串/数组加载保留原值并显示中文校验错误与「预览已忽略无效属性」，编辑 `fill-opacity` 仅写回单一合法属性且无数字下标垃圾键并恢复校验通过；畸形 `layout` 字符串/数组切换显隐重建仅含 `visibility` 的 layout 对象，隐藏/显示状态、`aria-pressed` 与校验同步恢复；畸形 `metadata` 字符串/数组/对象备注显示为空、写入重建干净 metadata、清空删除 metadata，无 `[object Object]`；畸形 `paint`/`layout` 切换图层类型清理为空对象；正常对象编辑/显隐/备注回归保持；0 页面/控制台异常。全部 27 组浏览器回归（历史 24 组 + 第三十至三十二轮）共 624/624 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项）。

第三十三轮回归（17 项检查）：覆盖畸形根 `metadata`/样式分区/`state` 与布尔值容错——根 `metadata` 字符串或数组加载保留原值并显示「校验通过」，设置弹窗显示中文重建警告（`modal:settings.invalid-metadata`），切换渲染器或写入访问令牌后重建只含新字段的干净 `metadata`（无数字下标垃圾键）且警告消失；`light`/`terrain`/`sky`/`transition`/`projection` 混合字符串与数组畸形加载保留 5 个原值并显示 5 条中文对象错误、地图预览正常，逐项编辑后 5 个分区均重建为只含新属性的干净对象、底部错误清空并恢复校验通过；根 `state` 字符串/数组显示中文对象错误，全局状态弹窗显示中文重建警告（`modal:global-state.invalid-root`）与空态而不展开伪变量，添加变量后重建 `{ key1: { default: "value" } }` 并恢复校验通过；`fill-antialias` 为畸形字符串/数字时校验报告中文布尔错误，复选框保持未勾选「否」而非误显示「是」，点击后写回合法 `true`、显示「是」并恢复校验通过；全程 0 页面/控制台异常。全部 28 组浏览器回归（历史 24 组 + 第三十至三十三轮）共 641/641 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项）。

第三十四轮回归（16 项检查）：畸形根 `name`/`owner`/`glyphs`/`sprite`、metadata 访问令牌、数据源布尔字段、视频源字符串数组与全局状态条目容错——根 `name` 对象/数字/数组时工具栏回退显示样式 ID，设置弹窗名称/所有者/字形/精灵输入仅显示字符串或原始 JSON 而不出现 `[object Object]`，底部保留 3 条中文类型错误，保存 JSON / 生成 HTML / 工具栏快速下载均回退 `r34.json` / `r34.html` 并提示已保存、无未捕获异常，编辑名称后恢复字符串并清除 name 错误；根 `name` 与 `id` 均畸形时工具栏显示「未命名样式」、HTML 导出回退 `style.html`；畸形 metadata 访问令牌输入为空且不显示 `[object Object]`，写入后重建为字符串；数据源 `cluster`/`lineMetrics`/`generateId` 畸形真值显示未勾选「否」并保留 3 条中文布尔错误，点击后写回 `true`、显示「是」并恢复校验通过；视频源 `urls` 对象元素输入为空而不是 `[object Object]`，编辑为合法 URL 后恢复字符串数组并通过校验；全局状态混合条目仅显示合法变量并显示列出无效 key 的中文重建警告（`modal:global-state.invalid-entries`），编辑或添加变量后移除畸形条目并重建干净 `state`，仅畸形条目时为空态加警告且添加后不产生空对象条目；全程 0 页面异常（视频源编辑仅出现 example.com 外部视频 CORS 网络日志）。全部 29 组浏览器回归（历史 24 组 + 第三十至三十四轮）共 657/657 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项、第三十四轮 16 项）。
第三十五轮回归（6 项检查）：畸形数据函数、字符串/字体数组与地形字段容错——畸形 `fill-opacity` 数据函数（`property` 对象、`stops[0][0].zoom` 对象、分类输入值对象、`default` 对象）在面板中显示为空行而不是 `[object Object]`/`NaN`，底部中文校验与地图预览错误保留，逐项编辑后写回干净函数（`property=kind`、`stops=alpha→0.8 / b→0.5`、`default=0.8`）并清除图层错误；`symbol` 图层 `text-field=42` 显示为空而不是 `42`，`text-font=["Arial",42,true]` 显示 `Arial` 加两个空行而不是 `42`/`true`，编辑后写回字符串与 `["Arial","Noto Sans"]` 并清除对应校验错误；样式设置 `terrain.source` 为对象、`exaggeration` 为字符串时两个输入框均为空（`exaggeration` 仅显示占位 `1`）而不出现 `[object Object]`，编辑后写回 `terrain={source:"dem",exaggeration:1.5}` 并清空底部校验错误；全程 0 页面/控制台异常。全部 31 组浏览器回归（历史 24 组 + 第三十至三十六轮）共 671/671 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项、第三十四轮 16 项、第三十五轮 6 项、第三十六轮 8 项）。

第三十六轮回归（8 项检查）：畸形动态数组与瓦片源数字字段容错——`line-dasharray: [1,"bad",4,true]` 显示为 `1 / 空 / 4 / 空` 且中文校验错误完整，点击「添加值」过滤 `"bad"`/`true` 写回 `[1,4,0]` 并清除 layer 错误；`text-variable-anchor` 无效项显示「无值」下拉、`text-writing-mode` 仅合法项选中，编辑并添加后写回干净枚举数组 `["left","center"]` / `["vertical","horizontal"]`；瓦片源 `vec`/`rast` 的畸形 `minzoom`/`maxzoom`/`tileSize` 留空并仅占位显示默认值（`rast.maxzoom=12` 保留），畸形 `tiles` 项显示空行，点击添加值过滤非字符串项后写回干净 URL 数组，编辑数字字段后写回 `vec={minzoom:3,maxzoom:6}`、`rast={minzoom:2,maxzoom:12,tileSize:256}`，底部错误清空且Maputnik SVG favicon 链接加载 200，全程 0 页面/控制台异常。全部 31 组浏览器回归（历史 24 组 + 第三十至三十六轮）共 671/671 项通过（历史 24 组 553/553；第三十轮 31 项、第三十一轮 23 项、第三十二轮 17 项、第三十三轮 17 项、第三十四轮 16 项、第三十五轮 6 项、第三十六轮 8 项）。

## 运行单个测试

```bash
npm run test -w @maputnik/core -- src/engines.test.ts
npm run test -w @maputnik/vue-ui -- src/components/LayerEditor.test.ts
npm run test -w @maputnik/map -- src/mapboxgl.test.ts
npm run typecheck -w @maputnik/vue-app
```

也可以进入对应包目录执行 `npx vitest run <file>`。

## 测试环境与工具

- 测试框架：Vitest。
- Vue 组件测试：`@vue/test-utils` + happy-dom；多数独立组件同目录 `Component.test.ts`，多个小型输入组件可集中在同目录测试文件（如 `InputControls.test.ts`、`FieldInputs.test.ts`、`modals/modals.test.ts`）。
- 测试工具：`packages/vue-ui/src/test-utils.ts` 的 `createTestContext()` 与 `mountWithCordis(component, ctx, options)`；后者通过 `vueCordisPlugin` 注入测试 Context。
- Cordis 服务测试：`new Context()` + `ctx.plugin(...)`，捕获事件断言。
- 异步模块：`await ctx.start()` 后再操作服务；测试结束确保调用 `detach()` 或销毁 Context，避免监听泄漏。

## 浏览器级回归

涉及真实布局、滚动、焦点、下拉弹层、WebGL 地图交互的改动，需要额外做无头 Chromium 回归。仓库内的文档站回归脚本位于 `docs-site/scripts/check-docs-browser.mjs`；编辑器交互回归可使用本地 Chromium / Playwright 驱动脚本，临时脚本放在系统临时目录且不提交到仓库。

### 推荐流程

1. 启动开发服务器：

   ```bash
   npm run vue:dev
   ```

   或构建后运行 `npm run vue:build && npm run preview -w @maputnik/vue-app -- --port 8890`（`vite preview` 默认端口为 4173，需要显式指定 `--port 8890` 才能与开发地址一致）。

2. 用无头 Chromium 打开 <http://localhost:8890/>，执行对应回归脚本或手工检查清单。
3. 测试涉及地图引擎时，确认本地 fork 资源存在（`../mapboxgl1.13/dist` 与 `../mapbox-gl-js/dist`），否则相关引擎返回 500，页面显示错误提示，这属于预期降级路径而非测试失败。
4. 回归完成后停止开发服务器（`Ctrl+C` 或结束对应进程）。

### 按改动类型选择回归范围

| 改动区域 | 必测项 |
| --- | --- |
| 图层列表 | 分组折叠、选中、复制/删除/显隐（含重复复制自动 `-copy-2`/`-copy-3` 唯一 ID）、拖拽、重命名/重复 ID 校验、整行点击、行 id 与 aria、快速添加下拉与类型徽标中文化（`title` 同步中文类型名，校验错误徽标 `title`/`aria-label` 为中文「N 个校验错误」）、中英文类型名筛选与高亮 |
| 图层编辑器 | 字段类型切换（类型下选项中文显示为背景/填充/线/符号/栅格/圆/三维填充/热力图/山体阴影/颜色浮雕，回写原始类型值）、折叠重置仅显式切换触发、Layer options 菜单键盘与禁用项、触发按钮/菜单本地化「图层选项」aria、字段文档按钮本地化 aria、NumberInput 范围滑块「范围」aria、表达式编辑器 CodeMirror `.cm-content` 无障碍名称对齐字段标签 |
| 输入控件 | 数字草稿 `"0."` 与越界恢复、范围滑块/键盘步进、颜色面板、SpritePicker、自动补全、URL 输入 Enter 提交、style-spec 枚举值与锚点/动态数组中文选项、短枚举原生单选框与方向键切换 |
| 函数/表达式/过滤器 | 10 种图层逐一覆盖全部规范字段的 ƒ(x)/∑/Z/elevation 转换按钮、无默认值属性的类型安全 literal 占位、`0`/`false`/空串输出在函数互转与 default 编辑中保留、修改 zoom 重排时停靠点行稳定 key 不串行、撤销/删除回到字面量、停靠点增删改、表达式预设、嵌套过滤器与转表达式与 style-spec 表达式校验 |
| 弹窗 | 添加图层类型/source 过滤（含 heatmap vector 源 `source-layer` 自动带入与 GeoJSON 留空）、多弹窗、Escape、关闭后焦点归还触发按钮（含在输入框内按 Escape）、Tab/Shift+Tab 焦点循环、FieldBlock 自动标签关联、所有原生控件都有可访问名称、空 URL 禁用、错误横幅/关闭/清除、数据源字段校验、全局状态增删（含 `constructor` 等原型同名键）、调试弹窗随引擎变化、设置投影/光源锚点与调试开关中文化、数据源/添加图层占位符、切片方案与全局状态空态说明中文化、CodeMirror 搜索面板 Escape 不关闭所在弹窗 |
| 工具栏与快捷键 | 溢出菜单、视图/语言下拉、单键快捷键在输入框聚焦时抑制、撤销重做（底部差异消息对 `addLayer` / `addSource` 输出可读标识，不出现 `[object Object]`） |
| URL 与打开导出 | `modal` / `view` / `layer` 参数恢复与哈希校验、`?style=`、保存/另存为/HTML 导出 |
| 地图引擎 | MapLibre、Mapbox v3（缺令牌/填令牌）、1.13、1.13-webgl2、OpenLayers 的挂载、控件、投影、调试、PMTiles、运行时字段补全；原型同名 source / layer ID（`__proto__`/`constructor`/`toString`）在 MapLibre 与 OpenLayers 的预览别名渲染（含仅 source ID 不安全、source 与 layer ID 都不安全）、点击弹窗与查询/样式刷新还原、导出保留原始 ID；OpenLayers 与 Mapbox 1.13 的原型同名矢量 `source-layer` 属于外部引擎限制，MapLibre / Mapbox v3 支持；OpenLayers 地图容器可聚焦（`tabindex="0"`）并支持 `m` 聚焦、`+`/`-`（含 Shift 双步长）缩放、方向键 100px 平移、`Shift+方向键` ±15° 旋转、快捷键帮助隐藏俯仰并显示二维说明、切回其他渲染器清理 `tabindex` |
| 访问令牌 | `metadata` 四个 token 在地图请求（含 Stadia `?api_key=`）与源目录请求中的注入、设置内更新令牌即时生效、不写回原始样式、导出写回与剥离 |
| 代码编辑器 lint | `ModalCodeEditor` 以 `lint-type="style"` 挂载，`.cm-content` 无障碍名称为「样式 JSON」，输入 `background-color: 123` 等非法样式属性时 CodeMirror 显示语义诊断、工具栏显示校验错误；修复后标记清除且样式生效、CodeMirror 折叠/搜索/诊断/补全中文短语与搜索面板 Escape 关闭后保留弹窗 |
| 文档站 | 导航、搜索、深浅色主题、窄屏侧栏、代码块复制、404、构建产物（见下节） |

### 文档站验证

```bash
cd docs-site
npm install        # 首次或依赖变更后
npm run search-index
npm run check      # 或根目录 npm run docs:check（含本机路径、内部环境标识与公共导出覆盖检查）
npm run typecheck
npm run build
npm run serve      # 端口 8895，保持运行
# 在另一终端、仓库根目录执行：
npm run docs:smoke # Playwright 浏览器回归（约 174 项检查）
```

`docs:smoke` 会针对运行中的站点检查：首页与图标主题切换持久化、首页快捷命令复制反馈与阅读路径步骤、搜索快捷键提示与平台匹配（macOS `⌘K`、Windows/Linux `Ctrl K`）、搜索弹窗（平台快捷键 / 点击搜索、输入关键词、方向键、Enter、Esc、活动项 `aria-activedescendant`、结果计数、空状态「清除搜索」）、搜索结果章节锚点跳转、从 `navigation.ts` 读取的全部文档路由及侧栏高亮、搜索索引全部章节锚点与渲染 DOM ID 一一对应、页内目录与标题锚点、代码块复制按钮、阅读进度条/预计阅读时长/回到顶部、上一页/下一页、站内/外链行为、404 常用入口、移动端视口侧栏（锁滚动、`Escape` 关闭、焦点归还）与横向溢出、桌面关键页横向溢出，以及控制台无错误。默认地址为 `http://localhost:8895`，可用 `DOCS_BASE_URL` 修改；默认浏览器不可用时可设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`（Windows 会自动查找 `%LOCALAPPDATA%\ms-playwright` 下的 `chrome-headless-shell.exe` / `chrome.exe`）。

`npm run dev` 下 Batfish 内部会打印 React 18 `createRoot` / `childContextTypes` 弃用警告，属已知噪声，只需确认页面交互正常。

## 如何新增测试

### core 逻辑测试

- 在对应模块同目录新建或追加 `*.test.ts`，直接导入被测函数。
- 断言返回值与输入不可变性；覆盖边界（空数组、缺省值、非法输入、旧写法迁移）。
- 引擎/规则类改动要同时覆盖版本别名与回退。

### Cordis 服务与插件测试

- 使用 `createTestContext` 或手工 `Context`，注册 `SpecService`、`StyleService`、`MapService`（注入伪后端）。
- 监听事件记录载荷，断言事件触发顺序与次数。
- 插件测试用注入 `fetchImpl` 验证异步请求、缓存 key 与过期请求丢弃。

### Vue 组件测试

```ts
import { describe, expect, it } from "vitest";
import { createTestContext, mountWithCordis } from "../test-utils";
import MyComponent from "./MyComponent.vue";

it("emits update when clicked", async () => {
  const ctx = createTestContext();
  const wrapper = mountWithCordis(MyComponent, ctx, { props: { modelValue: 1 } });
  await wrapper.get('[data-wd-key="my-button"]').trigger("click");
  expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([2]);
});
```

- 优先通过 `data-wd-key` 选择元素，保持与浏览器脚本一致的定位方式。
- 既断言渲染结构（类名、aria、禁用态），也断言与 Cordis 服务的联动（如点击后 `ctx.style.selectedLayerIndex` 变化）。
- 涉及 CodeMirror 的测试可真实挂载或 stub；不要依赖异步定时器未等待的断言。

### 浏览器回归脚本

- 放在临时目录，使用 Playwright / Chromium 打开本地服务。
- 每个场景输出明确的 check 结果与截图（需要时），脚本结束打印 `N checks / M issues` 并以非零状态表示失败。
- 回归通过后再提交编辑器改动；不要把临时脚本提交进仓库，除非团队明确决定将其纳入正式测试。

## 提交前自查

- [ ] `npm run test-workspace` 全部通过，用例数未意外减少
- [ ] `npm run typecheck-workspace` 通过
- [ ] `npm run vue:build` 通过（本地 fork 缺失时仅允许对应警告）
- [ ] 涉及界面/交互的改动已做浏览器回归并停止预览服务
- [ ] 已更新 `CHANGELOG.md`、`packages/README.md` 与 docs-site 对应文档
- [ ] `docs-site` 构建通过（涉及文档改动时）
- [ ] `git status` 仅包含本次预期改动
