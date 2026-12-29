---
title: "总体架构与分层"
description: "五层依赖方向、workspace 包职责、React 原版与 Vue 重写版共存策略。"
---

# 总体架构与分层

Maputnik Vue 版把原本集中在 React 组件里的样式编辑逻辑拆成五层，并用 npm workspaces 明确包边界。核心目标是：**逻辑可单测、服务可插拔、地图引擎可替换、UI 与业务解耦**，同时保持与 React 原版一致的功能颗粒度。

## 依赖方向

```text
┌──────────────────────────────────────────────────────────┐
│ apps/vue  @maputnik/vue-app                              │
│ Cordis 装配 · 应用外壳 · 工具栏 · 多弹窗 · URL 同步      │
└───────────┬───────────────────────────┬──────────────────┘
            │                           │
            ▼                           ▼
┌──────────────────────────┐  ┌──────────────────────────────┐
│ packages/vue-ui          │  │ packages/map                 │
│ @maputnik/vue-ui         │  │ @maputnik/map                │
│ SFC 组件 · 组合式桥接    │  │ MapService (ctx.map)         │
│ UiService (ctx.ui)       │  │ 后端：MapLibre/Mapbox/OL     │
└───────────┬──────────────┘  └──────────────┬───────────────┘
            │                                │
            ├────────────────────────────────┘
            ▼
┌──────────────────────────┐  ┌──────────────────────────────┐
│ packages/cordis          │──▶ packages/core               │
│ @maputnik/cordis         │  │ @maputnik/core                │
│ ctx.style · ctx.spec     │  │ 纯逻辑：规范/图层/校验/历史   │
└──────────────────────────┘  └──────────────────────────────┘
```

依赖规则：

- `core` 不导入 Vue、React、Cordis 或任何地图引擎。
- `cordis` 只依赖 `core` 与 Cordis，不依赖 DOM 或 Vue。
- `map` 依赖 `core`、`cordis` 与地图引擎包；地图实例保持私有，只通过 `ctx.map` 暴露能力。
- `vue-ui` 依赖 `core`、`cordis` 与 Vue；**不依赖** `map`，需要地图能力的面板由应用装配或通过事件/服务接口访问。
- `apps/vue` 是唯一同时装配全部服务和插件的组合根。

## 各包职责

| 包 | 目录 | 负责 | 不负责 |
| --- | --- | --- | --- |
| `@maputnik/core` | `packages/core` | 样式规范查询（`styleSpec`、`getFieldSpec`、`getGroupName`）、图层增删改/移动/复制、属性形态判断与函数转换、过滤器构建与迁移、样式校验与错误映射、表达式 lint、撤销历史（`RevisionStore`）、vector source 目录抓取、PMTiles 支持、localStorage 存储、URL 打开校验、diff、引擎目录与版本归一化 | 状态订阅、事件派发、UI、地图实例 |
| `@maputnik/cordis` | `packages/cordis` | `StyleService`（`ctx.style`）、`SpecService`（`ctx.spec`）；统一提交流程 `updateStyle` / `applyStyle` 完成校验 → `dirtyStyle` → 历史 → 持久化 → 事件；`sourceCatalogPlugin`、`assetCatalogPlugin` | DOM、组件、地图引擎 |
| `@maputnik/map` | `packages/map` | `MapService`（`ctx.map`）：多引擎生命周期、样式同步、渲染器/引擎版本切换、相机与控件、搜索与查询、投影、检查器、调试选项、运行时矢量图层探测、错误通道 | 编辑业务、Vue 组件 |
| `@maputnik/vue-ui` | `packages/vue-ui` | Vue 3 SFC 组件与弹窗、`useStyleState` / `useSpecState`、`UiService`（`ctx.ui`）扩展点、i18n、默认面板插件 `layerListPlugin` / `layerEditorPlugin` | 样式变换（调用 core）、地图引擎（由应用注入 `ctx.map`） |
| `@maputnik/vue-app` | `apps/vue` | Cordis 服务与插件装配、三栏布局与拖拽、响应式工具栏、地图预览面板插件、示例表达式预设、快捷键、多弹窗、URL 深链、本地存储恢复、Vite 引擎资源插件 | 可复用业务逻辑 |

## 为什么这样分层

### 1. 逻辑层零框架依赖

`core` 中全部是纯函数或与框架无关的类（如 `RevisionStore`）。这让同一套业务规则可以同时服务于 Vue 版、未来的 CLI 或测试脚本，也让绝大多数逻辑可以用 Vitest 快速验证，而不需要挂载组件或地图。

### 2. 用 Cordis 服务持有可变状态

`StyleService` 与 `SpecService` 是 Cordis `Service`，状态变更只能通过服务方法发生。服务内部统一调用：

```ts
this.applyStyle(nextStyle, { addRevision, save, selectedLayerIndex });
```

一次提交依次完成：校验 → 计算 `dirtyStyle` → 更新历史 → 持久化 → 派发 `style/changed` / `style/history`。组件、地图服务、目录抓取插件都只消费事件，不需要互相直接调用，避免出现“改了一半状态”的中间态。

### 3. 地图能力全部收口到 `ctx.map`

任何组件或插件都不应该直接 `new maplibregl.Map()` 或持有地图实例。`MapService` 负责：

- 根据样式 metadata 选择并懒加载后端；
- 管理控件、事件、错误与 `attach` / `detach` 生命周期；
- 把不同引擎的差异（事件载荷、控件、投影、PMTiles、调试选项）归一化成统一接口与 `map/*` 事件。

这为多引擎切换、测试注入（`createMap` / `loadMapboxGl` / `createOpenLayersBackend`）以及 PMTiles 全引擎支持提供了单一入口。

### 4. 装配即插件

`ctx.ui`（`UiService`）维护四个响应式注册表：面板、工具栏项、图层编辑器扩展分组、表达式预设。应用外壳只渲染 `panelsIn(area)`，核心面板与示例扩展本身也都是 Cordis 插件，卸载插件即可移除对应 UI。

## 运行时装配流程

`apps/vue/src/main.ts` 的启动顺序：

1. 注入浏览器 `Buffer`（style-spec 的部分浏览器内校验依赖 Node 风格 Buffer）。
2. 创建 `LocalStorageStyleStore`；地址栏 `?style=` 会被读取并立即从查询参数移除：用户确认时加载远端样式（加载失败返回安全空样式），取消或无 URL 时尝试恢复本地最新样式，本地无有效图层则保留演示样式。
3. 创建 Cordis `Context`，依次注册：
   - `SpecService`
   - `StyleService`（传入 `initialStyle` 与 `store`）
   - `sourceCatalogPlugin`
   - `assetCatalogPlugin`
   - `MapService`（传入 Mapbox 令牌、默认引擎版本与两套本地 fork 资源地址）
   - `UiService`
   - `layerListPlugin`、`layerEditorPlugin`
   - `mapPreviewPlugin`（应用级）
   - `layerWatcherPlugin`
   - `expressionPresetsPlugin`（应用级示例）
4. `await ctx.start()`。
5. `createApp(App).use(vueCordisPlugin, ctx).mount("#app")`，把 Cordis Context 注入整个 Vue 组件树。

## 与 React 原版的共存

仓库同时保留 React 版（`src/`，端口 8888）与 Vue 版（`packages/`、`apps/vue`，端口 8890）：

- 两者共享同一份 `@maplibre/maplibre-gl-style-spec` 与相同语义的样式校验/转换逻辑；Vue 版将逻辑抽入 `@maputnik/core`。
- Vue 版 UI 使用 `mut-` 前缀 CSS 类，避免与 React 版样式冲突。
- Vue 版本地存储键为 `maputnik:vue:latest_style`，与 React 版互不影响。
- Vue 版组件与弹窗对齐 React 版的 `data-wd-key`，便于复用浏览器回归脚本与断言（详见 [DOM 契约与 data-wd-key](/api/dom-contracts/)）。
- 根项目脚本 `npm run start` / `npm run build` / `npm run test` 仍属于 React 版；Vue 版使用 `vue:*` 与 `*-workspace` 脚本。

## 非目标与约束

- Vue 版只支持当前 style-spec 中存在的图层类型（不添加 `sky` 等规范未支持的图层类型；样式设置中是否出现 sky/fog/terrain 字段取决于规范的版本支持）。
- 各 workspace 包以 TypeScript 源码形式直出（`main` / `exports` 指向 `./src/index.ts`），由 Vite / Vitest / vue-tsc 直接消费，没有单独的构建产物；这是为了 monorepo 内的即时热更新体验。
- OpenLayers 是实验渲染器，不追求与 MapLibre 完全一致的 pitch / 调试能力。
- 文档站使用 `@israyyo/batfish@2.4.10`（当前 npm 最新发布版）并作为独立 `docs-site/` 包管理，因为该版本的 peerDependencies 仅声明 React 15–18，而根仓库使用 React 19。

更细的服务与数据流说明见：

- [Cordis 服务层设计](/design/cordis-layer/)
- [地图服务层设计](/design/map-layer/)
- [UI 组件与插件化设计](/design/ui-layer/)
- [数据流与状态同步](/design/dataflow/)
