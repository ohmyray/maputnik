---
title: "故障排查"
description: "本地引擎资源缺失、Mapbox 令牌、测试环境、构建失败与常见问题定位。"
---

# 故障排查

本页汇总开发与维护 Vue + Cordis 版本时的常见问题与排查方式。

## 编辑器启动与页面

### 页面空白或控制台报 Buffer 未定义

- 现象：加载后页面报 `Buffer is not defined` 或 style-spec 校验失败。
- 原因：部分 style-spec 浏览器内校验依赖 Node 风格 `Buffer`。
- 排查：确认 `apps/vue/src/main.ts` 顶部有 `window.Buffer = Buffer`（来自 `buffer` 依赖），并且入口在挂载前执行。

### 端口被占用

- Vue 编辑器默认 8890（`apps/vue/vite.config.ts` 的 `server.port`）；React 原版 8888；文档站 8895。
- 现象：启动报 `Port 8890 is already in use` 或打开的是旧进程页面。
- 处理：结束监听该端口的旧进程（macOS / Linux 可用 `lsof -nP -iTCP:8890 -sTCP:LISTEN` 找到 PID，Windows 可用 `Get-NetTCPConnection -LocalPort 8890`），或临时改用其他端口：`npm run dev -w @maputnik/vue-app -- --port 8891`。
- 文档站端口冲突：`npm run dev -- --port 8900` 不适用于当前脚本（`batfish start --port` 写死在 npm script 中），可临时修改 `docs-site/package.json` 或直接运行 `npx batfish start --config batfish.config.cjs --port 8900`。

### `npm run vue:dev` 或 `vue:build` 找不到依赖

- 确认在仓库**根目录**执行过 `npm install`，不要在 `apps/vue` 中单独安装（会破坏 workspace 提升）。
- 若新增了依赖，删除根 `node_modules` 后重新 `npm install`，或使用 `npm install -w @maputnik/vue-app <pkg>`。

## 地图与渲染器

### MapLibre 正常但 Mapbox 预览显示“需要访问令牌”

- 这是预期行为：Mapbox GL JS v3 强制要求令牌。
- 在样式设置中填写 `maputnik:mapbox_access_token`，或启动时传 `VITE_MAPBOX_ACCESS_TOKEN=pk...`。
- 填写后 `MapService` 会自动重新挂载；如果仍不恢复，切到其他渲染器再切回，或检查令牌是否有效（Mapbox 自身错误会被归一化为 `MAPBOX_ACCESS_TOKEN_REQUIRED`）。
- 不想使用令牌时可把引擎版本切到 `1.13` 或 `1.13-webgl2`（本地 fork，无需令牌）。

### 选择 Mapbox 1.13 / 1.13-webgl2 后请求 `engines/...` 返回 500

- 现象：浏览器 Network 中 `engines/mapbox-gl-1.13/mapbox-gl.js` 或 `engines/mapbox-gl-1.13-webgl2/mapbox-gl.js` 返回 500，响应文本为 `asset not found: ...`。
- 原因：`apps/vue/vite.config.ts` 默认从仓库同级目录读取 `../mapboxgl1.13/dist` 与 `../mapbox-gl-js/dist`，这些 fork 的 `dist` 不存在。
- 处理：
  1. 在对应 fork 仓库构建 `dist`；或
  2. 设置环境变量 `MAPUTNIK_MAPBOXGL_1_13_DIR=/path/to/mapboxgl1.13/dist`、`MAPUTNIK_MAPBOXGL_WEBGL2_DIR=/path/to/mapbox-gl-js/dist` 后重启开发服务器；或
  3. 临时改用其他引擎版本。
- 构建时缺少目录只会产生警告，不影响其他资源输出；但对应引擎在运行时仍返回 404/500。

### WebGL2 fork 在浏览器中无法初始化

- 确认浏览器/环境支持 WebGL2；不支持时 fork 内部回退 WebGL1，但某些 headless 环境无 GPU 时 WebGL 仍可能整体不可用。
- 地图渲染验证优先在本机带 GPU 的桌面 Chromium 中执行，比纯无头环境更可靠。

### OpenLayers 检查器不可用 / pitch 不生效

- 预期限制：OpenLayers 后端不支持 MapLibre 的检查器与 pitch，`setPitch` 为 no-op，检查器视图自动切回普通地图；缩放/导航控件使用 OpenLayers 自带控件，`addZoomControl` 为 no-op。

### PMTiles 无法加载

- 确认源 URL 是 `pmtiles://...` 或原始 `.pmtiles` 地址，并且服务器允许跨域访问（CORS）与 Range 请求。
- 不同引擎加载方式不同（见 [渲染器与引擎版本](/usage/engines/)）：Mapbox v3 需要从 Mapbox CDN 加载内置 `mapbox-gl-pmtiles-provider`，离线环境可能失败；1.13 / webgl2 fork 在主线程读取归档，跨域/CORS 问题会进入 `ctx.map.error`。
- 观察 `ctx.map.error` 与 `map/error` 事件内容。

### 地图字段不补全 / source-layer 下拉为空

- 检查 `ctx.style.sourceCatalog` 是否包含目标 source 的 `layers` 与 `fields`。
- TileJSON/PMTiles 目录抓取依赖网络与 CORS；`sourceCatalogPlugin` 只在 source 的 `[id, type, url]` 变化时重新抓取，可修改源 URL 触发或刷新。
- 运行时探测依赖矢量瓦片真正加载并触发 `data` 事件，有默认 5000ms 节流；可以在调试时把 `MapService` 配置的 `sourceAnalysisThrottleMs` 设为 `0` 或更小值。
- `layerWatcherPlugin` 必须注册，否则 `map/vectorlayers` 不会写入 `sourceCatalog`。

## 编辑交互与测试

### `npm run test-workspace` 失败

- 先确认 Node 版本符合要求，且从根目录执行过 `npm install`。
- 单测之间可能共享 Cordis 事件或全局状态：检查失败用例是否漏了清理（`off()`、`detach()`、`wrapper.unmount()`）。
- Vue 组件测试中如需 `CodeMirror` 行为不可用时，确认测试是否合理地 stub 了 `JsonCodeEditor`；不要在 happy-dom 中依赖真实布局尺寸（`getBoundingClientRect` 返回 0，相关逻辑应有可注入尺寸或用 mock）。
- 涉及 `ResizeObserver` / `matchMedia` 的组件在测试环境需确认有对应 polyfill 或守卫。

### 浏览器回归中弹窗断言找不到 `.maputnik-modal-error`

- 检查错误元素是否同时带有 `maputnik-modal-error` 类（Vue 自身样式类为 `.mut-modal-error`）。
- 添加图层弹窗错误位于顶部横幅（`modal:add-layer.error`），修改 ID 输入后会自动清除，脚本断言顺序需对应。

### 切换到选中图层后折叠分组没有重置 / 被误重置

- 重置逻辑监听 `selectionRevision` 而非 `selectedLayerIndex`；只有显式 `selectLayer` 才会递增该值。
- 若发现移动/重命名图层导致折叠重置，检查是否误通过 `selectLayer` 重新选层，或在 `LayerEditor` 中直接 watch 了 `selectedLayerIndex` / `selectedLayer`。
- 组件测试与浏览器脚本应同时覆盖“显式切换重置”和“移动/重命名保持”。

### 空 URL 时打开弹窗按钮可点击 / 按 Enter 没反应

- 预期行为：URL 为空时 `modal:open.url.button` 为 `disabled`，但按 `Enter` 仍应触发校验错误提示；`UrlInput` 输入过程中实时校验并派发 `input`，失焦或 `Enter` 才提交 `update:modelValue`。
- 检查 `ModalOpen` 是否把 Enter 事件绑定在表单/输入框上，以及 `UrlInput` 的草稿保留逻辑。

## 文档站（Batfish）

### `npm run search-index` 报 `Missing docs page`

- `scripts/generate-search-index.mjs` 的 `pages` 列表里登记了某篇文档，但 `src/pages/` 下缺少对应 `.md` 文件。
- 或者 `navigation.ts` 中某个 `href` 在搜索索引脚本中没有对应条目（会报 `Navigation entries without markdown pages`）。
- 处理：补齐 Markdown 文件，或同步修改 `navigation.ts` 与 `scripts/generate-search-index.mjs` 的 `pages` 数组（两边路由与顺序应一致）。

### `npm install` 报 React peerDependencies 冲突

- 确认是在 `docs-site/` 内安装，而不是根目录。文档站使用独立 React 18 依赖；不要将其加入根 workspaces。
- 若 npm 因缓存或锁文件版本不一致报错，可删除 `docs-site/node_modules` 后用 `npm ci` 重装（`package-lock.json` 已提交）。

### `npm run typecheck` 报找不到 `node` 类型或 Batfish 类型

- `tsconfig.json` 设置 `"types": ["node"]`，需要 `@types/node` 在 `docs-site` 的 devDependencies 中。若缺失，执行 `cd docs-site && npm install -D @types/node`。
- Batfish 2.4.10 不提供 TypeScript 类型导出，配置与组件不要从 `@israyyo/batfish` 导入类型；页面/包装器 props 使用本地类型（`src/types.ts`）。若 `tsc` 报 TS2835（需要 `.js` 扩展名），检查 `docs-site/tsconfig.json` 是否为 `module: ESNext` + `moduleResolution: Bundler`。

### `batfish build` 报 `Your configuration module must export a function that returns an object.`

- Batfish 2.4.10 CLI 通过 `require()` 加载配置且要求 `module.exports` 本身就是函数；`batfish.config.mts` 的 ESM 默认导出会被视为 `{ default: fn }`。处理：使用 `batfish.config.cjs` 并 `module.exports = function ...`。

### `batfish build` 报 `require is not defined in ES module scope`

- 原因：`docs-site/package.json` 设置了 `"type": "module"`，而 Batfish 编译出的 `dist/assets/static-render-pages.js` 含 `require`。处理：移除 `docs-site/package.json` 的 `type` 字段。

### `batfish build` 报 `Cannot read properties of undefined (reading 'load')`

- 原因：`cheerio` 被解析到 1.0+ 稳定版，`postcss-html-filter` 里的 `_cheerio.default.load` 取不到默认导出。处理：固定 `cheerio@1.0.0-rc.12`（已写入 `docs-site/package.json` 的 dependencies，重新 `npm install` 即可）。

### 构建成功但缺少首页 `index.html` 与 `404.html`

- Batfish 2.4.10 页面发现只支持 `{js,md}` 扩展名；`src/pages/index.tsx` / `404.tsx` 会被当作静态文件原样复制。处理：页面入口使用 `index.js` / `404.js`（JSX 与 TypeScript 组件仍放在 `src/components/`）。

### `batfish start` / `npm run docs:dev` 报 `htmlWebpackPlugin is not defined`

- 现象：开发服务器首页返回 `HtmlRspackPlugin: failed to render template from string: ReferenceError: htmlWebpackPlugin is not defined`（`dist` 生产构建不受影响）。
- 原因：Batfish 2.4.10 的 dev HTML 模板使用 `htmlWebpackPlugin` / `webpackConfig` 模板变量，而 `@rspack/core@2.3.7` 的 `HtmlRspackPlugin` 只提供 `htmlRspackPlugin`。
- 处理：执行 `cd docs-site && npm run postinstall`（或重新 `npm install` / 直接 `npm run dev`），把仓库的 `scripts/batfish-dev-template.ejs` 同步到 `node_modules/@israyyo/batfish/dist/webpack/html-webpack-template.ejs`；`dev` 脚本每次启动前也会自动同步。

### dev 控制台出现 React `createRoot` / `childContextTypes` 警告

- 这些警告来自 Batfish 2.4.10 内部的 React 18 依赖（`react-helmet`、router 等），以 `console.error` 形式输出，但不影响页面功能；生产构建（`npm run build` + `serve-static`）不会出现。验证时应区分这些固定警告与页面自身报错。

### `batfish build` 失败或页面不显示样式

- 确认 `batfish.config.cjs` 的 `pagesDirectory` / `stylesheets` / `inlineJs` / `wrapper` 路径都使用 `siteRoot` 拼接的绝对路径（相对路径在不同启动目录下会失效）。
- `jsxtremeMarkdownOptions.wrapper` 必须是默认导出的 React 组件文件（`.tsx`），并接收 `location`、`frontMatter`、`children`。
- 检查 Markdown front matter 的 YAML 引号是否合法（中文标题含冒号时建议用英文双引号包裹）。
- 构建产物在 `docs-site/dist`；`serve` 使用 `batfish serve-static --config batfish.config.cjs`，不要直接打开本地 `file://` 页面（`hijackLinks` 与搜索请求需要 HTTP 服务）。

### 搜索弹窗提示索引加载失败

- 确认 `docs-site/dist/search-index.json` 存在（构建脚本会在 `build` 前生成并复制到根路径）。
- 若站点部署在子路径，检查 `search-dialog.tsx` 中写死的 `/search-index.json` 是否应改为带 base 的路径。
- 本地开发时直接访问 `http://localhost:8895/search-index.json` 验证可访问。

### 主题闪烁或按钮无效

- 确认 `batfish.config.cjs` 的 `inlineJs` 包含 `src/theme-init.js`，且 `site-chrome.tsx` 的 `ThemeToggle` 使用相同的存储键 `maputnik-docs-theme`。
- 隐私模式或禁用存储时初始化脚本已 try/catch，不影响页面渲染，但主题选择不会持久化。

## 环境与工具问题

### Windows 下构建或浏览器回归失败

- 终端命令：PowerShell 与 cmd 直接执行 `npm run docs:check` / `npm run docs:build` 等脚本即可，不要把 bash 的 `export`、`pkill` 或 POSIX 临时目录路径等写法直接搬过来。设置环境变量的 PowerShell 写法为 `$env:DOCS_BASE_URL = "http://localhost:8895"`，cmd 写法为 `set DOCS_BASE_URL=http://localhost:8895`。
- 找不到 Chromium：在仓库根执行 `npx playwright install chromium`；`docs:smoke` 会自动查找 `%LOCALAPPDATA%\ms-playwright` 下的 `chrome-headless-shell.exe` 或 `chrome.exe`，也可以用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定浏览器完整路径（PowerShell：`$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = "<浏览器可执行文件完整路径>"`）。
- 提示 Node 版本不符合要求：`docs-site` 需要 Node `^20.19.0 || >=22.12.0`（Batfish 2.4.10 要求）；配置文件 `batfish.config.cjs` 依赖的 rehype 插件已改为 `src/rehype-docs-links.cjs`，不再依赖 Node 直接加载 `.ts`。
- 路径与换行：不要把文档元数据或脚本参数改成 Windows 反斜杠；脚本内部使用 `node:path` 处理磁盘路径，路由统一用 `/`，`check-docs.mjs` / `generate-search-index.mjs` 已兼容 CRLF 换行。
- `postinstall` 同步 dev 模板失败或缺失：进入 `docs-site` 执行 `npm run postinstall`（脚本通过 Node 模块解析定位 Batfish，不依赖固定 `node_modules` 路径）；`npm run dev` 启动前也会再次同步。

### 在错误的机器或目录执行命令

- 本项目依赖已经执行过 `npm install` 的仓库工作区与 `node_modules`；在远程机器、容器或多设备间切换后，先确认当前所在机器、仓库路径和 Node/npm 版本，再执行命令。
- 不同操作系统（macOS / Windows / Linux）的工作目录与路径格式不同，不要复用其他机器上的绝对路径；先 `cd` 到当前机器上的仓库根目录，或使用当前环境可访问的绝对路径。
- 文档与脚本中统一使用相对仓库根目录的命令；本机路径可通过 `pwd`（macOS / Linux）或 `Get-Location`（Windows）确认。

### 推送被拒或推到错误远端

- 仓库 `origin` 指向上游 `maplibre/maputnik`，**不要**直接 `git push origin`。
- 推送 fork 使用：
  ```bash
  git push https://github.com/ohmyray/maputnik.git feat/vue-cordis-workspace
  ```
- 若远端有新提交导致 non-fast-forward，先 `git pull https://github.com/ohmyray/maputnik.git feat/vue-cordis-workspace` 合并并解决冲突，重新验证后再推送。

### 工作区出现未预期文件

- `docs-site/node_modules`、`docs-site/dist`、`docs-site/.batfish_tmp` 已由 `docs-site/.gitignore` 忽略。
- 本地回归脚本、截图、benchmark raw 数据不要提交；确认 `git status --short` 只包含本次改动后清理或加入忽略。
