---
title: "文档概览"
description: "Maputnik Vue + Cordis workspace 文档站的入口与阅读路线。"
---

# 文档概览

本网站是 **Maputnik Vue 3 + Cordis 重写版**（仓库分支 `feat/vue-cordis-workspace`）的工程文档。Maputnik 是一个可视化编辑 MapLibre / Mapbox 样式规范的编辑器；Vue 版在保留 React 原版全部功能颗粒度的同时，把核心逻辑、Cordis 服务、地图引擎、Vue UI 与应用装配拆分为独立的 npm workspace 包。

> 文档站本身使用 [`@israyyo/batfish`](https://www.npmjs.com/package/@israyyo/batfish) 构建：Markdown 页面经 Batfish 预渲染为静态 HTML，并包含站内搜索、深浅色主题与响应式布局。

## 文档地图

| 分区 | 适合谁 | 内容 |
| --- | --- | --- |
| [开始](/overview/) | 所有人 | 文档导航与阅读路线 |
| [使用指南](/usage/editor/) | 地图样式编辑者 | 界面操作、图层与属性编辑、渲染器与引擎版本、打开导出与快捷键 |
| [设计文档](/design/architecture/) | 贡献者 / 架构评审 | 分层依赖、Cordis 服务、地图服务、UI 插件化、数据流、测试策略 |
| [接口参考](/api/core/) | 集成方 / 扩展开发者 | 五个 workspace 包的导出、方法签名、事件载荷与 DOM 契约 |
| [维护指南](/maintenance/development/) | 维护者 | 环境与脚本、测试与浏览器回归、提交发布、文档站维护、故障排查 |

## 工程速览

仓库在根目录的 npm workspaces 中维护了 5 个包：

```text
packages/
├── core/      @maputnik/core     纯逻辑层（零框架依赖）
├── cordis/    @maputnik/cordis   Cordis 服务层（ctx.style / ctx.spec）
├── map/       @maputnik/map      Cordis 地图服务层（ctx.map）
└── vue-ui/    @maputnik/vue-ui   Vue 3 组件层 + ctx.ui 扩展点
apps/
└── vue/       @maputnik/vue-app  可运行的 Vue 编辑器应用
```

依赖方向严格单向：

```text
apps/vue ─→ vue-ui ─→ cordis ─→ core
    │                    ↑
    └──────→ map ────────┘
```

- **`@maputnik/core`** 不知道 Vue、React 或 Cordis 的存在，只处理样式规范、图层变换、过滤器、函数转换、校验、表达式 lint、撤销历史、数据源目录与引擎目录。
- **`@maputnik/cordis`** 用 Cordis `Service` 持有可变状态。所有样式修改经过 `StyleService` 的统一提交流程，依次完成校验、生成 `dirtyStyle`、历史记录、持久化和事件派发。
- **`@maputnik/map`** 把所有地图引擎隔离在 `MapService` 后面，组件与插件只调用 `ctx.map` 和监听 `map/*` 事件。
- **`@maputnik/vue-ui`** 的组件只负责渲染与交互事件；组合式函数 `useStyleState` / `useSpecState` 把 Cordis 事件桥接为 Vue 响应式状态；`ctx.ui` 提供面板、工具栏、编辑器扩展分组与表达式预设四类扩展点。
- **`@maputnik/vue-app`** 负责装配 Cordis 服务与插件、三栏布局外壳、工具栏、多弹窗与 URL 状态同步。

## 推荐阅读路线

1. **第一次使用**：按 [快速开始](/getting-started/) → [编辑器界面与操作](/usage/editor/) → [图层、属性与数据源](/usage/editing/) → [打开、导出与快捷键](/usage/import-export-shortcuts/) 的顺序阅读，然后在 [渲染器与引擎版本](/usage/engines/) 了解多引擎预览。
2. **参与开发**：先读 [总体架构与分层](/design/architecture/) 和 [数据流与状态同步](/design/dataflow/)，再读 [Cordis 服务层设计](/design/cordis-layer/)、[地图服务层设计](/design/map-layer/)、[UI 组件与插件化设计](/design/ui-layer/)，最后看 [开发环境与仓库结构](/maintenance/development/) 与 [测试与浏览器回归](/maintenance/testing/)。
3. **在外部集成或编写插件**：先看 [扩展开发指南](/maintenance/extending/) 的落点与代码示例，以及 [Cordis 服务层设计](/design/cordis-layer/)，再查接口参考中的 [@maputnik/cordis](/api/cordis/)、[@maputnik/map](/api/map/)、[@maputnik/vue-ui](/api/vue-ui/) 与 [DOM 契约与 data-wd-key](/api/dom-contracts/)。
4. **维护版本与文档**：阅读 [提交、发布与推送](/maintenance/release/)、[文档站维护](/maintenance/docs-site/) 和 [故障排查](/maintenance/troubleshooting/)。

## 与 React 原版的关系

仓库中的 React 编辑器仍然保留并可在 8888 端口启动；Vue 编辑器在 8890 端口独立运行，两者共享同一份样式规范（`@maplibre/maplibre-gl-style-spec`）和相同的行为约定：

- Vue 版补齐了 React 版的功能颗粒度：表达式编辑器、zoom / 数据函数面板、过滤器可视化编辑、全部弹窗、工具栏溢出菜单、可拖拽三栏布局、URL 深链、检查器、色觉无障碍滤镜、Mapbox GL JS 与本地 fork 引擎、OpenLayers 实验渲染器以及全引擎 PMTiles 支持。
- 自动化测试使用 `data-wd-key` 与浏览器回归脚本对齐 React 版的行为；键名约定集中列在 [DOM 契约与 data-wd-key](/api/dom-contracts/)。
- Vue 版新增的代码全部放在 `packages/`、`apps/vue/`、`docs-site/` 与相关测试中，不会影响 React 版原有构建流程。

## 文档约定

- 文档中的命令均在仓库根目录（`maputnik/`）执行，除非特别注明目录。
- 代码块中的 `ctx` 默认指 Cordis `Context` 实例，服务包括 `ctx.style`、`ctx.spec`、`ctx.map`、`ctx.ui`。
- 版本与引擎名称以 `@maputnik/core` 的 `MAP_ENGINE_CATALOG` 和仓库根 `package.json` 为准；升级依赖时需要同步检查本网站 [渲染器与引擎版本](/usage/engines/) 页面。
- 发现文档错误可以点击任意文档页底部的「在 GitHub 编辑本页」直接修改对应 Markdown 文件。
