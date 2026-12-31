---
title: "文档站维护"
description: "使用 @israyyo/batfish 的 docs-site 结构、配置、导航/搜索索引、主题样式与部署说明。"
---

# 文档站维护

本网站位于仓库根目录的 `docs-site/`，使用 [`@israyyo/batfish`](https://www.npmjs.com/package/@israyyo/batfish) `2.4.10` 构建为静态站点。本页说明目录结构、命令、如何新增或修改页面，以及主题与搜索的实现方式。

## 为什么是独立包

Batfish 2.4.10 的 `peerDependencies` 只声明 React 15–18，而 Maputnik 根仓库使用 React 19。为避免在根工程安装时出现 peer 冲突或影响 React 原版构建，`docs-site/` 作为**独立 npm 包**维护：

- 不在根 `package.json` 的 `workspaces` 中；
- 拥有自己的 `package.json`、`package-lock.json` 与 `node_modules/`（React 18.3 + `@israyyo/batfish@2.4.10` + `react-helmet`）；
- `package.json` **不能**设置 `"type": "module"`（Batfish 2.4.10 服务的 `static-render-pages.js` 是 CommonJS 包，会被 ESM 作用域解析失败）；配置文件因此使用 CommonJS 的 `batfish.config.cjs`（Batfish CLI 用 `require()` 读取配置并要求模块本身是函数）；
- 显式固定 `cheerio@1.0.0-rc.12`：Batfish 2.4.10 的 `postcss-html-filter` 依赖 `cheerio` 的默认导出形态，cheerio 1.0+ 稳定版改为无默认导出的导出结构会导致 `Cannot read properties of undefined (reading 'load')`；
- 根目录通过 `docs:dev` / `docs:build` / `docs:serve` / `docs:typecheck` / `docs:check` / `docs:smoke` 转发脚本调用它；
- `postinstall`（以及每次 `npm run dev` 前）会运行 `scripts/sync-batfish-dev-template.mjs`，把 `scripts/batfish-dev-template.ejs` 写入 `node_modules/@israyyo/batfish/dist/webpack/html-webpack-template.ejs`。原因见下方“Batfish 2.4.10 限制”。

## 命令

在仓库根目录：

```bash
npm run docs:dev     # 生成搜索索引、运行一致性检查并启动 Batfish 开发服务器，端口 8895
npm run docs:build   # 生成搜索索引并构建静态站点到 docs-site/dist（构建前自动执行 check）
npm run docs:serve   # 预览已构建的 docs-site/dist，端口 8895
npm run docs:typecheck # docs-site 的 tsconfig 检查
npm run docs:check   # 仅运行文档一致性检查（导航/页面/链接/搜索元数据/公共导出覆盖/跨平台脚本）
npm run docs:smoke   # 针对已启动的 docs:serve 运行 Playwright 浏览器回归
```

或进入 `docs-site/` 直接执行：

```bash
cd docs-site
npm install
npm run search-index   # 仅生成 search-index.json 并校验导航
npm run check          # 导航、front matter、H1、站内链接与搜索元数据一致性检查
npm run dev            # search-index + check + batfish start --config batfish.config.cjs --port 8895
npm run build          # search-index + check + batfish build --config batfish.config.cjs
npm run serve          # batfish serve-static --config batfish.config.cjs --port 8895
npm run smoke          # 针对已在 8895 启动的服务运行浏览器回归（需仓库根目录已安装 playwright）
npm run typecheck      # tsc --noEmit
```

> 预览结束后在终端按 `Ctrl+C` 停止 Batfish 服务即可（Windows 与 macOS/Linux 相同）。

## 跨平台（Windows / macOS / Linux）

`docs-site` 的构建、检查与回归脚本都以 Node 实现，PowerShell、cmd 与 bash 使用同一组 `npm run docs:*` 命令，不依赖 POSIX 专用的 `bash`、`cp`、`rm`、`pkill` 等命令。

- **Node 版本**：`docs-site/package.json` 声明 `engines.node` 为 `^20.19.0 || >=22.12.0`，与 Batfish 2.4.10 对齐；npm 9+（根目录使用 npm workspaces，`docs-site` 为独立包）。
- **首次安装**：在仓库根执行 `npm ci --prefix docs-site`，或 `cd docs-site` 后执行 `npm ci`。`postinstall` 会通过 Node 模块解析定位 `@israyyo/batfish` 并同步 dev HTML 模板，不写死 `node_modules` 路径分隔符。
- **插件加载**：`batfish.config.cjs` 引用的 rehype 插件使用 CommonJS 文件 `src/rehype-docs-links.cjs`，不依赖 Node 直接 `require()` TypeScript 文件，Node 20 与 Windows 均可加载。
- **路径与行尾**：脚本用 `node:path` 与 `fileURLToPath` 处理磁盘路径，路由和文档元数据统一使用 `/`；`check-docs.mjs` 与 `generate-search-index.mjs` 会归一化 CRLF/LF，Windows 上 git 转换换行符不会影响检查与搜索索引。`check-docs.mjs` 还会实际验证 `path.win32` 下的路径拼接/相对路径归一化。
- **浏览器回归**：`scripts/check-docs-browser.mjs` 在 Windows 下会自动查找 `%LOCALAPPDATA%\ms-playwright` 中的 `chrome-headless-shell.exe` / `chrome.exe`，快捷键测试在 Windows/Linux 使用 `Ctrl+K`、macOS 使用 `⌘K`；页面搜索按钮的 `<kbd>` 提示也会按平台显示 `Ctrl K` 或 `⌘K`。
- **环境变量语法**：按终端选择设置方式：PowerShell 使用 `$env:DOCS_BASE_URL = "http://localhost:8895"`，cmd 使用 `set DOCS_BASE_URL=http://localhost:8895`，bash 使用 `export DOCS_BASE_URL=...`。
- **CI 覆盖**：`.github/workflows/ci.yml` 的 `build-node` 矩阵会在 Ubuntu、Windows 与 macOS 上执行 `typecheck-workspace`、`test-workspace`、`vue:build`、`docs:check`、`docs:typecheck` 与 `docs:build`，防止平台相关回归。

## 文档一致性检查

`scripts/check-docs.mjs` 是不依赖第三方包的校验脚本，会在 `dev` / `build` 前自动执行，也可单独运行 `npm run docs:check`。它检查：

- `src/navigation.ts` 的每个条目：`href` 对应 `src/pages/<...>.md` 必须存在、`sourcePath` 必须是 `docs-site/src/pages/<...>.md`、无重复 href/sourcePath，且所有 Markdown 页面都登记在导航中；
- 每篇 Markdown：front matter 的 `title` / `description` 非空、`title` 与导航标题及正文 H1 一致、代码围栏成对闭合；
- 站内链接：忽略代码块与行内代码后，`/path/` 路由与相对文件链接必须存在；
- 文档可移植性：禁止写死本机用户目录（如 `/Users/<name>/...`、`C:\Users\<name>\...`）、`D:\Workspace\<project>` 等绝对工作区路径、POSIX 临时目录绝对路径，以及 `client:...` / `DESKTOP-...` 这类内部环境标识；文档示例统一使用相对路径或占位符；
- 公共导出覆盖：遍历 `packages/{core,cordis,map,vue-ui}/src/index.ts`（包含 `export * from`、`export { ... } from` 与本地导出列表），要求每个导出名都出现在对应的 `api/*.md` 中；
- `scripts/generate-search-index.mjs` 中 `pages` 元数据：覆盖所有页面、不指向不存在文件、标题与导航一致、描述非空；
- 跨平台兼容性：检查根目录 `docs:*` / `vue:*` / `test-workspace` / `typecheck-workspace`、`docs-site` 全部脚本以及各 workspace 包脚本，拒绝 POSIX 专用命令、Unix 绝对路径与 shell 变量/命令替换；验证 `path.win32` 的路径归一化与拼接结果，并要求 `docs-site/package.json` 声明 `engines.node`。

新增或重构文档时应先跑 `npm run docs:check`，错误信息会直接指出文件与具体不一致项。

## 浏览器回归

`scripts/check-docs-browser.mjs`（对应 `npm run docs:smoke`）是一个可选的 Playwright 冒烟脚本，针对**运行中的静态站点**验证真实渲染与交互，顺序如下：

```bash
# 终端 1：构建并预览生产产物（监听 8895）
npm run docs:build
npm run docs:serve

# 终端 2：在仓库根目录运行浏览器回归
npm run docs:smoke
```

检查范围：首页与主题切换持久化、图标主题按钮、首页快捷命令复制反馈与阅读路径步骤、搜索弹窗（点击/`⌘K`/方向键/Enter/Esc、活动项 `aria-activedescendant`、结果计数、空状态清除搜索）、搜索结果跳转到章节锚点、从 `navigation.ts` 读取的全部文档路由与侧栏高亮、搜索索引全部章节锚点与页面 DOM ID 的对应关系、TOC/标题锚点/复制按钮/上一页下一页、阅读进度/预计阅读时长/回到顶部、站内链接、外链 `target`/`rel`、404 常用入口、移动端侧栏（`visibility` 焦点隔离、锁定 body 滚动、`Escape` 关闭并归还焦点）与横向溢出、桌面关键页横向溢出以及控制台错误。

- 默认访问 `http://localhost:8895`，可用 `DOCS_BASE_URL` 指向其他预览地址；
- 优先使用 Playwright 默认浏览器；默认浏览器不可用时自动查找 Playwright 缓存中的 `chrome-headless-shell` / `chrome` / `Chromium`（Windows 缓存位于 `%LOCALAPPDATA%\ms-playwright`，匹配 `.exe`），也可用 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 显式指定；
- 失败时输出 `checks=<总数> issues=<失败数>` 与具体问题并以非零状态退出；
- 路由列表实时读取 `src/navigation.ts`，新增页面后无需维护硬编码页数。

## 目录结构

```text
docs-site/
├── package.json                 独立包定义（@maputnik/docs-site，private）
├── package-lock.json            锁定 Batfish 2.4.10、React 18 与兼容的 cheerio 1.0.0-rc.12
├── tsconfig.json                src 的 TypeScript 配置（moduleResolution: Bundler）
├── batfish.config.cjs           Batfish 配置（页面目录、输出、样式、Markdown 包装器、rehype 插件）
├── scripts/
│   ├── generate-search-index.mjs  生成并校验搜索索引与导航覆盖
│   ├── check-docs.mjs             导航、front matter、H1、链接、可移植性、公共导出覆盖与搜索元数据检查
│   ├── check-docs-browser.mjs     Playwright 文档站浏览器回归脚本（docs:smoke）
│   ├── batfish-dev-template.ejs   Rspack 兼容的 dev HTML 模板
│   └── sync-batfish-dev-template.mjs  postinstall / dev 前同步模板到 Batfish
└── src/
    ├── pages/                   Markdown 文档 + index.js / 404.js / favicon.svg / search-index.json
    │   ├── overview.md、getting-started.md
    │   ├── usage/*.md
    │   ├── design/*.md
    │   ├── api/*.md
    │   └── maintenance/*.md
    ├── components/
    │   ├── markdown-wrapper.tsx   Markdown 页面包装器（读取 frontMatter.headings）
    │   ├── docs-layout.tsx        文档布局（侧栏、右侧页内目录、代码复制、阅读进度、回到顶部、上下页、元信息）
    │   ├── site-chrome.tsx        页头、Logo、图标主题切换、页脚
    │   ├── search-dialog.tsx      站内搜索弹窗（⌘K / Ctrl+K、方向键、高亮、焦点循环、空状态）
    │   ├── home-page.tsx          首页（快捷命令复制、阅读路径步骤）
    │   └── not-found-page.tsx     404 内容与常用入口
    ├── navigation.ts              五组导航与 24 篇文档的路由/源路径定义
    ├── clipboard.ts               剪贴板复制工具（Clipboard API + textarea 回退）
    ├── search.ts                  搜索分词、评分与高亮纯函数
    ├── site-meta.ts               站点名、描述、仓库链接、分支、存储键
    ├── types.ts                   BatfishLocation 类型
    ├── rehype-docs-links.cjs      标题锚点链接与外部链接 target/rel（CommonJS，跨 Node 版本）
    ├── theme-init.js              首屏主题初始化（内联脚本，防闪烁）
    └── styles.css                 主题样式（浅色/深色变量、布局、首页、搜索、响应式）
```

## Batfish 配置要点

`batfish.config.cjs`：

```cjs
const path = require("node:path");
const rehypeDocsLinks = require("./src/rehype-docs-links.cjs");
const siteRoot = __dirname;

module.exports = function docsSiteConfig() {
  return {
    pagesDirectory: path.join(siteRoot, "src/pages"),
    outputDirectory: path.join(siteRoot, "dist"),
    temporaryDirectory: path.join(siteRoot, ".batfish_tmp"),
    stylesheets: [path.join(siteRoot, "src/styles.css")],
    inlineJs: [{ filename: path.join(siteRoot, "src/theme-init.js") }],
    hijackLinks: true,
    manageScrollRestoration: true,
    jsxtremeMarkdownOptions: {
      wrapper: path.join(siteRoot, "src/components/markdown-wrapper.tsx"),
      rehypePlugins: [rehypeDocsLinks],
    },
  };
};
```

说明：

- `pagesDirectory`：每个 `.md` 渲染为对应路由（如 `usage/editor.md` → `/usage/editor/`），`index.js` 生成首页，`404.js` 生成 `404.html`，非页面文件（`favicon.svg`、`search-index.json`）复制到站点根路径。**Batfish 2.4.10 的 `PAGE_EXT_GLOB` 只识别 `{js,md}`**：页面入口必须命名为 `.js`（可写 JSX 并导入 `src/components/*.tsx`），若命名成 `index.tsx` / `404.tsx` 会被当作非页面文件原样复制，导致缺少首页与 404。
- `jsxtremeMarkdownOptions.wrapper`：为每篇 Markdown 包裹 `DocsLayout`；front matter 的 `title` / `description` 与自动生成的 `headings` 会注入包装器，用于侧栏高亮、正文标题、右侧目录与页面 `<title>`。
- `rehypePlugins: [rehypeDocsLinks]`：给 h2–h4 标题追加 `#` 锚点链接（`heading-anchor` 类），并给外链加 `target="_blank" rel="noopener noreferrer"`。
- `inlineJs`：在 `<head>` 内联 `theme-init.js`，首屏读取 `localStorage["maputnik-docs-theme"]` 或系统深色偏好设置 `html[data-theme]`，避免主题闪烁。
- **Batfish 2.4.10 限制**：
  - 没有打包 TypeScript 类型声明（所以 `batfish.config.cjs` 不导入类型，`DocsLayout` 使用本地 `BatfishLocation` 类型），也不支持未发布的 `incremental`、`sitemap.alternates` 等选项；
  - **dev 模式模板不兼容 `@rspack/core@2.3.7`**：Batfish 自带的 `html-webpack-template.ejs` 使用旧模板变量 `htmlWebpackPlugin` / `webpackConfig`，而 Rspack 的 `HtmlRspackPlugin` 只注入 `htmlRspackPlugin`（含 `files.publicPath` / `options` / `tags`），`batfish start` 会报 `htmlWebpackPlugin is not defined`。仓库用 `scripts/batfish-dev-template.ejs` 覆盖模板，并通过 `postinstall` 与 `dev` 前的同步脚本应用（只改 `node_modules` 内的模板文件，不改 Batfish 代码）；升级 Batfish 或 Rspack 修复后可移除该变通；
  - dev 模式下 Batfish 内部会输出 React 18 的 `createRoot` / `childContextTypes` 弃用警告（来自其自带的 `react-helmet`/router 依赖），不影响功能；生产构建没有这些警告。

## 新增或修改文档页面

新增一篇文档需要同步修改三处：

1. 在 `docs-site/src/pages/<分区>/<slug>.md` 创建 Markdown 文件，顶部写 front matter：
   ```md
   ---
   title: "页面标题"
   description: "页面描述（用于 meta description、搜索摘要与首页卡片）"
   ---

   # 页面标题
   ```
2. 在 `docs-site/src/navigation.ts` 对应分组中添加 `{ title, href: "/分区/slug/", sourcePath: "docs-site/src/pages/分区/slug.md" }`（分组或入口顺序即侧栏与上一页/下一页顺序）。
3. 在 `docs-site/scripts/generate-search-index.mjs` 的 `pages` 数组添加 `[分组标题, 页面标题, 文件相对 pages 路径, 描述]`。脚本会：
   - 检查每个页面对应 Markdown 存在，缺失抛 `Missing docs page`；
   - 生成 `src/pages/search-index.json`（`{ version: 1, documents: [{ title, description, url, sections: [{ heading, anchor, content }] }] }`）；
   - 校验 `navigation.ts` 中所有 `href` 都有对应搜索文档，避免导航死链。

页面内约定：

- 使用中文清晰标题与表格；代码块标注语言（`ts`、`bash`、`text` 等）。
- 内部链接统一使用绝对路由（如 `/design/architecture/`、`/api/cordis/`），锚点链接注意标题 slug 与 `headings` 自动生成结果一致（不要手写 HTML id）。
- 页面 `<h1>` 与 front matter `title` 保持一致，便于侧栏/搜索/浏览器标题统一。
- 首页卡片链接（`src/components/home-page.tsx`）、首页快捷命令、双链等若涉及路径或命令变更需同步更新。

## 页面渲染管线

```text
Markdown (src/pages/**/*.md)
  │ jsxtreme-markdown 解析 front matter + 生成 headings
  │ rehypeDocsLinks 添加标题锚点与外链属性
  ▼
markdown-wrapper.tsx
  │ 读取 location / frontMatter.title / description / headings
  ▼
docs-layout.tsx
  ├─ Helmet：语言、标题、描述、og、favicon
  ├─ SiteHeader：导航、搜索、图标主题切换、GitHub
  ├─ Sidebar：navigation 分组，高亮当前路由并自动滚入可视区
  ├─ 顶部阅读进度条 + 右下角「回到顶部」按钮
  ├─ 正文 .markdown-content：渲染 Markdown 输出
  │    └─ effect：代码块复制按钮、预计阅读时长、滚动高亮当前标题
  ├─ 页脚：编辑本页（GitHub edit URL）、上一页/下一页
  ├─ 右侧 .docs-toc：h2/h3 页内目录与滚动高亮
  ├─ 移动端抽屉：锁定滚动、Escape 关闭、焦点归还目录按钮
  └─ SiteFooter
```

## 主题与样式

- 全部主题变量定义在 `src/styles.css` 的 `:root` 与 `:root[data-theme="dark"]`，包括背景、文字、边框、强调色、状态色（success/warning/danger/cyan）、代码块、阴影与字体；采用 UI/UX Pro Max 的 Clean Tech / Minimalist 开发者文档方向（Inter + JetBrains Mono、Tech Blue 主色与中性 Slate 层级、8px 间距节奏）。
- `SiteHeader` 的 `ThemeToggle` 在挂载后读取 `localStorage["maputnik-docs-theme"]` 或系统偏好，点击时切换 `html[data-theme]` 并写回存储；按钮只显示太阳/月亮 SVG 图标，通过 `aria-label` 与 `title` 提示「切换到浅色/深色模式」；`theme-init.js` 负责首屏防闪烁。
- 交互反馈：卡片与分页 hover 抬升、按钮/链接 `:focus-visible` 焦点环、搜索弹窗与首页代码窗口入场/复制反馈、`@media (prefers-reduced-motion: reduce)` 关闭过渡与平滑滚动；首页快速开始命令与正文代码块共用 `src/clipboard.ts`。
- 文档阅读：`DocsLayout` 计算文章预计阅读时长（中文 400 字/分钟、英文/数字 200 词/分钟）显示在面包屑右侧；顶部 3px 渐变阅读进度条随滚动更新；滚动超过 480px 显示右下角「回到顶部」按钮；移动端抽屉关闭时 `visibility: hidden` 避免隐藏链接被键盘聚焦。
- 响应式断点：`1120px`（隐藏右侧目录、首页网格降列）、`900px`（隐藏顶部主导航、侧栏变为抽屉、显示移动端目录按钮与页内目录折叠）、`640px`（单列布局、隐藏品牌副标题、移动端阅读路径增大触控高度、搜索弹窗与回到顶部按钮收紧边距）。
- 全部样式为纯 CSS，无外部字体或图片依赖；Logo 与 favicon 为内联/本地 SVG。

## 站内搜索

- 索引文件：`src/pages/search-index.json`，由 `scripts/generate-search-index.mjs` 在 `search-index` 脚本中生成，Batfish 将其原样复制到 `dist/search-index.json`。
- 前端搜索逻辑在 `src/search.ts`（纯函数，可单测）：
  - `tokenizeSearchQuery(query)`：小写并按空白分词；
  - `highlightText(text, tokens)`：按 token 生成高亮片段；
  - `searchDocuments(documents, query, limit)`：标题命中 30 分、描述命中 12 分，章节标题/内容按命中和出现次数加权，按分数排序。
- 弹窗在 `src/components/search-dialog.tsx`：
  - 点击页头搜索按钮、首页搜索框或按 `⌘K`（macOS）/ `Ctrl+K`（Windows、Linux）打开；`Esc` 关闭；打开时锁定 body 滚动并聚焦输入框，`Tab` / `Shift+Tab` 在弹窗内循环焦点，关闭时归还焦点；页面快捷键提示按平台显示；
  - 输入过滤结果，`ArrowUp` / `ArrowDown` 循环选择，`Enter` 打开当前项（跳转到章节锚点）；结果列表用 `role="listbox"` / `role="option"`，输入框通过 `aria-activedescendant` 指向当前活动项；
  - 底部展示「全部文档 N 篇」或「找到 N 条结果」计数；无结果时显示空状态说明与「清除搜索」按钮（清空并重新聚焦输入框）；
  - 首次打开懒加载 `fetch("/search-index.json")` 并缓存；加载失败显示重试按钮；
  - 弹窗通过 `createPortal` 挂载到 `document.body`。
- 搜索索引只在构建/开发启动时生成；修改 Markdown 内容后如果只手动刷新页面而未重跑 `search-index`，搜索结果可能滞后。`npm run dev` / `npm run build` 会自动重新生成。

## 构建与部署

```bash
cd docs-site
npm run build
# 产物：docs-site/dist/（index.html、各路由目录下的 index.html、404.html、search-index.json、favicon.svg、静态资源）
```

- 当前 `siteBasePath` 未显式配置（默认 `/`），假设站点部署在域名根路径。
- 若部署到子路径（例如 GitHub Pages 的 `/maputnik/`），需要：
  1. 在 `batfish.config.cjs` 设置 `siteBasePath: "/maputnik/"`（或对应路径）；
  2. 调整搜索索引请求路径（`search-dialog.tsx` 中目前写死 `"/search-index.json"`，可改为相对/带 base 的路径，或使用 Batfish 提供的 URL 前缀能力）；
  3. 重新构建并验证所有导航链接、favicon 与静态资源路径。
- `dist/` 是构建产物，不提交到 git；部署平台可执行 `cd docs-site && npm ci && npm run build` 并发布 `docs-site/dist`。
- 仓库内提交：`docs-site/package.json`、`docs-site/package-lock.json`、`batfish.config.cjs`、`tsconfig.json`、`src/`、`scripts/`、`.gitignore` 需要提交；`node_modules/`、`dist/`、`.batfish_tmp/`、生成的 `src/pages/search-index.json` 被忽略（每次 `dev` / `build` 前自动生成）。
- `docs-site` 包不要添加 `"type": "module"`；`scripts/generate-search-index.mjs` 本身是 `.mjs`，无需该字段。

## 验证清单

修改文档站后：

- [ ] `npm run docs:check` 通过（`dev` / `build` 前也会自动运行）
- [ ] `cd docs-site && npm run search-index` 无缺失页面错误
- [ ] `npm run typecheck` 通过
- [ ] `npm run build` 成功，检查 `dist/search-index.json` 存在
- [ ] `npm run docs:serve` 启动后，在另一终端运行 `npm run docs:smoke` 通过（自动覆盖首页、搜索、主题、全部文档路由、侧栏、TOC、复制按钮、阅读进度/回到顶部、404、移动端抽屉与横向溢出）
- [ ] `npm run dev` 能打开首页与文档页（出现 Batfish 内部的 React 弃用警告属正常），`npm run build` + `serve` 下控制台无错误
- [ ] 如改动导航/路由，确认旧链接影响并在提交说明中注明
- [ ] 预览完成后停止 Batfish 服务，`git status` 无 `dist/` 与临时产物
