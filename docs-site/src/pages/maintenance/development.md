---
title: "开发环境与仓库结构"
description: "目录结构、Node/npm 要求、常用脚本、代码风格与提交规范。"
---

# 开发环境与仓库结构

本页面向参与 Vue + Cordis 版本维护的开发者，说明仓库结构、常用命令与代码约定。

## 环境要求

- Node.js `^20.19.0 || >=22.12.0`（与 `docs-site/package.json` 的 `engines` / Batfish 2.4.10 对齐，推荐当前 LTS）；npm 10+（使用根目录 npm workspaces）。
- macOS / Linux / Windows 均可开发；插件与样式逻辑可在任意平台运行单测与构建，地图相关回归建议在本机带真实 GPU 的桌面浏览器中执行。
- Windows 下直接使用 PowerShell 或 cmd 执行相同的 `npm run ...` 命令；项目脚本统一以 Node 实现，不依赖 `bash` / `cp` / `rm` / `pkill`。设置环境变量时按终端选择语法：PowerShell `$env:NAME = "value"`、cmd `set NAME=value`、bash `export NAME=value`。
- 推荐编辑器：VS Code 或 WebStorm，启用 Vue / TypeScript 支持。
- 地图相关功能建议使用带真实 GPU 的桌面浏览器验证；无头 Chromium 可用于大部分 DOM 交互回归。

## 仓库结构

```text
maputnik/
├── src/                        React 原版编辑器源码（保留）
├── e2e/                        React 原版 Playwright 测试
├── packages/
│   ├── core/                   @maputnik/core      纯逻辑（无框架依赖）
│   ├── cordis/                 @maputnik/cordis    Cordis 服务（ctx.style / ctx.spec）
│   ├── map/                    @maputnik/map       Cordis 地图服务（ctx.map）
│   ├── vue-ui/                 @maputnik/vue-ui    Vue 3 组件与 ctx.ui
│   └── README.md               Vue + Cordis 版本架构、扩展点与测试说明
├── apps/
│   └── vue/                    @maputnik/vue-app   Vue 编辑器应用（端口 8890）
├── docs-site/                  文档站（独立 npm 包，@israyyo/batfish 2.4.10）
├── CHANGELOG.md                变更日志
├── package.json                根 scripts 与 workspaces
└── vite.config.ts              React 原版 Vite 配置
```

根 `package.json` 的 `workspaces` 为 `["packages/*", "apps/*"]`；`docs-site/` **不在** workspaces 中，需要单独安装（仓库根执行 `npm ci --prefix docs-site`，或进入 `docs-site` 后执行 `npm ci`，Windows 命令相同），原因见 [文档站维护](/maintenance/docs-site/)。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run vue:dev` | 启动 Vue 编辑器开发服务器（<http://localhost:8890/>） |
| `npm run vue:build` | 类型检查 + 生产构建 Vue 应用（输出 `apps/vue/dist`） |
| `npm run test-workspace` | 依次运行 5 个 workspace 包的 Vitest 测试套件 |
| `npm run typecheck-workspace` | 依次运行 5 个 workspace 包的类型检查 |
| `npm run start` | 启动 React 原版编辑器（<http://localhost:8888/>） |
| `npm run build` | 构建 React 原版 |
| `npm run test` / `npm run test-e2e` | React 原版 Playwright E2E |
| `npm run test-unit` | React 原版 Vitest 单测 |
| `npm run lint` / `npm run lint-css` | React 原版 ESLint / Stylelint |
| `npm run docs:dev` | 进入 `docs-site` 生成搜索索引、运行检查并启动 Batfish 开发服务器（端口 8895） |
| `npm run docs:build` | 构建文档站静态产物到 `docs-site/dist`（构建前自动执行 check） |
| `npm run docs:serve` | 预览已构建的文档站 |
| `npm run docs:check` | 校验导航、Markdown front matter/H1、站内链接、搜索元数据、文档可移植性与公共导出覆盖 |
| `npm run docs:typecheck` | 运行 `docs-site` 的 `tsc --noEmit` |
| `npm run docs:smoke` | 针对已启动的 `docs:serve` 运行 Playwright 文档站浏览器回归 |

针对单个包执行测试：

```bash
npm run test -w @maputnik/core
npm run test -w @maputnik/vue-ui
npm run typecheck -w @maputnik/vue-app
```

## workspace 包的开发约定

### 源码直出

各包 `package.json` 的 `main` / `exports` 指向 `./src/index.ts`，不经过 `tsc` 或打包步骤。Vite / Vitest / vue-tsc 直接编译源码，修改后热更新立即生效。因此：

- 不要在包内引用未导出的内部路径作为公共 API；外部消费统一从包入口导入。
- 新增跨包导出时同步更新 `index.ts`、本网站 [接口参考](/api/core/) 对应页面与 `packages/README.md`。
- 测试文件放在源码同目录（`*.test.ts`），不会被包入口导出。

### 依赖方向

严格遵守 `apps/vue → vue-ui → cordis → core` 与 `apps/vue → map → cordis → core`：

- `core` 不允许导入 Vue、React、Cordis 或地图库。
- `cordis` 不允许导入 DOM 或 Vue。
- `vue-ui` 不允许导入 `@maputnik/map` 或地图库。
- 只有 `map` 可以导入 `maplibre-gl`、`mapbox-gl`、`ol`。

可以通过 `package.json` 的依赖列表与代码审查保证这一点。

### 逻辑与 UI 分离

- 任何可以在无 UI 环境下测试的数据变换（样式、图层、过滤器、函数、表达式 lint、源字段推断）都应放在 `@maputnik/core` 并配套单测。
- 跨组件状态与命令放在 Cordis 服务；组件只调用 `ctx.style.*` / `ctx.map.*` 并订阅 `useStyleState` / `useSpecState` / `useMapState`。
- 具体新增面板、编辑器分组、表达式预设或插件的方法见 [扩展开发指南](/maintenance/extending/)。
- 组件内部可复用纯逻辑提取到 `.ts` 模块（如 `toolbar-layout.ts`、`map-view.ts`、`useSidebarLayout.ts`）以便单测。

### Vue 组件规范

- 使用 `<script setup lang="ts">` 与组合式 API；props / emits 用 TypeScript 类型声明。
- 需要 Cordis 上下文时使用 `useCordis()`；不要通过 prop 层层传递 `ctx`（测试除外）。
- 需要样式状态时使用 `useStyleState(ctx)` / `useSpecState(ctx)`；需要地图状态时使用 `useMapState(ctx)`。
- 新增交互接口保留 React 对齐的 `data-wd-key`（见 [DOM 契约](/api/dom-contracts/)）。
- 组件样式使用 `mut-` 前缀，放在 `packages/vue-ui/src/styles/` 或组件 `<style>` 中，避免全局泄漏。

### Cordis 插件规范

- 使用 `inject` 声明依赖（如 `["ui"]`、`["style"]`、`["ui", "map"]`）。
- 注册事件监听、UI 扩展、外部资源时使用 `ctx.effect(() => ... )`，确保插件卸载时清理。
- 异步请求必须处理过期响应（自增序号或比较当前 key），避免快速切换样式时旧结果覆盖新结果。

## 与 React 原版共存

- Vue 版代码位于 `packages/`、`apps/vue/`、`docs-site/`；修改 React 原版时不要破坏 Vue 版对 core 逻辑的对应关系。
- 两边共享 `@maplibre/maplibre-gl-style-spec` 与相似的业务规则；若上游 React 版更新了字段行为或 `data-wd-key`，按 [测试策略与 React 对齐](/design/testing/) 的流程同步到 Vue 版。
- 根目录 `src/` 的格式化/ESLint 配置可能与 Vue 包略有差异；Vue 包以 `npm run typecheck-workspace` 与 Vitest 为准，提交前不要引入无关格式化噪声。

## 文档更新要求

每批改动应同步更新：

1. `CHANGELOG.md` 顶部 Unreleased/当前分支段落（说明改了什么、验证了什么）。
2. `packages/README.md`（架构、接口、测试统计如有变化）。
3. 本网站对应页面：使用指南（行为变化）、设计文档（架构变化）、接口参考（公共 API 变化）、DOM 契约（键名变化）、维护指南（流程变化）。

文档站新增页面需要同时修改导航与搜索索引脚本，详见 [文档站维护](/maintenance/docs-site/)。

## 调试技巧

- 在 Vue 组件中临时 `console.log` 时优先打印服务状态（`ctx.style.style`、`ctx.map.getViewState()`）而不是整棵响应式对象。
- 观察 Cordis 事件可在插件里注册监听；Cordis 卸载插件后监听自动清理。
- 地图预览问题先看 `ctx.map.error` 与浏览器控制台；Mapbox 令牌与本地 fork 缺失有专门错误信息。
- 文档站问题排查见 [故障排查](/maintenance/troubleshooting/)。
