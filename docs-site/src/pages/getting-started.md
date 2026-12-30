---
title: "快速开始"
description: "启动 Vue 编辑器、运行测试与构建产物，以及 React 原版编辑器入口。"
---

# 快速开始

本页帮助你在本地启动 Maputnik Vue + Cordis 编辑器、运行自动化测试、构建生产产物，并在需要时启动文档站或 React 原版编辑器。

## 环境要求

- Node.js `^20.19.0 || >=22.12.0`（与 Batfish 2.4.10 / `docs-site/package.json` 的 `engines` 对齐，推荐当前 LTS）；macOS、Windows 与 Linux 使用同一组命令。
- npm（使用根目录 `package.json` 中的 `workspaces`，无需单独在子包中执行 `npm install`）。
- 现代浏览器：Vue 版地图预览依赖 WebGL；Mapbox GL JS WebGL2 fork 需要浏览器支持 WebGL2（不可用时 fork 内部回退 WebGL1）。
- 若需构建本地 Mapbox GL JS 1.13 fork 的预览资源，需要仓库同级目录存在 `mapboxgl1.13/dist` 与 `mapbox-gl-js/dist`，或通过环境变量指定目录（见下文）。

## 安装依赖

```bash
# 进入克隆后的仓库根目录（包含 package.json、packages/ 与 apps/）
cd maputnik
npm install
```

根目录安装会同时安装 `packages/*`、`apps/*` 以及根工程依赖，并为 Vue 编辑器准备 Vite、Vitest、Vue Test Utils 等工具链。

## 启动编辑器

### Vue 编辑器（本仓库重写版）

```bash
npm run vue:dev
```

Vite 开发服务器默认监听 **<http://localhost:8890/>**（见 `apps/vue/vite.config.ts` 的 `server.port`）。页面会加载演示样式，或恢复 `localStorage` 中上一次保存的样式（存储键 `maputnik:vue:latest_style`）。

常用环境变量：

| 变量 | 作用 |
| --- | --- |
| `VITE_MAPBOX_ACCESS_TOKEN` | Mapbox GL JS v3 的访问令牌回退值；样式设置里的 `maputnik:mapbox_access_token` 优先 |
| `VITE_RENDERER_VERSION` | 样式 metadata 未写 `maputnik:renderer_version` 时，Mapbox GL JS 使用的默认引擎版本（`3` / `1.13` / `1.13-webgl2`） |
| `VITE_MAPBOXGL_113_URL` / `VITE_MAPBOXGL_113_CSS_URL` | 覆盖本地 Mapbox GL JS 1.13 fork 的脚本与样式 URL |
| `VITE_MAPBOXGL_113_WEBGL2_URL` / `VITE_MAPBOXGL_113_WEBGL2_CSS_URL` | 覆盖本地 Mapbox GL JS 1.13 WebGL2 fork 的脚本与样式 URL |
| `MAPUTNIK_MAPBOXGL_1_13_DIR` | 构建时读取的 1.13 fork `dist` 目录，默认 `../mapboxgl1.13/dist`（相对 workspace 根） |
| `MAPUTNIK_MAPBOXGL_WEBGL2_DIR` | 构建时读取的 WebGL2 fork `dist` 目录，默认 `../mapbox-gl-js/dist` |

示例：

```bash
VITE_MAPBOX_ACCESS_TOKEN=pk... npm run vue:dev
VITE_RENDERER_VERSION=1.13-webgl2 npm run vue:dev
```

### React 原版编辑器

```bash
npm run start
```

默认端口为 **8888**，用于与 Vue 版对照功能行为。

## 第一次打开编辑器

1. 浏览器访问 <http://localhost:8890/>。
2. 左侧是图层列表，中间是图层编辑器，右侧是地图预览（三栏宽度可拖拽调整并持久化）。
3. 从工具栏的「打开」加载样式 JSON 或 URL，也可以直接编辑演示样式。
4. 在「样式设置」中切换渲染器与引擎版本：默认 `mlgljs`（MapLibre GL JS），也可选择 `mapboxgl` 并指定 `1.13` / `1.13-webgl2` 本地 fork，或 `ol`（OpenLayers 实验渲染器）。
5. 按 `?` 查看快捷键列表，按 `⌘K` / `Ctrl+K` 只适用于本**文档站**搜索，编辑器内使用工具栏与单键快捷键。

更多操作说明见 [编辑器界面与操作](/usage/editor/) 与 [图层、属性与数据源](/usage/editing/)。

## 验证命令

```bash
# 1. 运行所有 workspace 包的单元测试与组件测试
npm run test-workspace

# 2. 全量类型检查（core / cordis / map / vue-ui / vue-app）
npm run typecheck-workspace

# 3. Vue 编辑器生产构建（vue-tsc + vite build，产物输出到 apps/vue/dist）
npm run vue:build
```

`npm run vue:build` 会把本地 Mapbox 1.13 / WebGL2 fork 的资源复制到 `apps/vue/dist/engines/mapbox-gl-1.13/*` 与 `engines/mapbox-gl-1.13-webgl2/*`；如果缺少对应 `dist` 目录，构建会给出警告但不会中断其他引擎。

## 启动文档站

文档站是独立的 `docs-site/` 包（不在根 workspaces 中，使用自己的 React 18 依赖以兼容 `@israyyo/batfish@2.4.10` 的 peerDependencies）：

```bash
cd docs-site
npm ci          # 首次安装或依赖变更后（Windows / macOS / Linux 相同）
npm run dev     # 生成搜索索引并启动 Batfish 开发服务器，默认端口 8895
npm run build   # 生成静态站点到 docs-site/dist
npm run serve   # 预览 dist 产物，端口 8895
```

根目录也提供了转发脚本（见 [文档站维护](/maintenance/docs-site/)）：

```bash
npm run docs:dev
npm run docs:build
npm run docs:serve
npm run docs:check
npm run docs:smoke   # 文档站已启动时运行浏览器回归
```

在 Windows 的 PowerShell 或 cmd 中直接执行相同的 `npm run ...` 命令即可，脚本内部使用 Node 处理路径与换行；设置环境变量时使用 PowerShell 的 `$env:NAME = "value"` 或 cmd 的 `set NAME=value`。更多说明见 [开发环境与仓库结构](/maintenance/development/) 与 [文档站维护](/maintenance/docs-site/)。

## 下一步

- 想了解编辑器每个区域：读 [编辑器界面与操作](/usage/editor/)。
- 想在自己的项目里使用 Cordis 服务：读 [Cordis 服务层设计](/design/cordis-layer/) 与 [@maputnik/cordis](/api/cordis/)。
- 想新增插件或面板：读 [UI 组件与插件化设计](/design/ui-layer/)。
- 遇到启动或渲染问题：查看 [故障排查](/maintenance/troubleshooting/)。
