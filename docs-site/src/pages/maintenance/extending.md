---
title: "扩展开发指南"
description: "新增核心逻辑、Cordis 插件、面板、图层编辑器分组、表达式预设与事件订阅的扩展步骤。"
---

# 扩展开发指南

本页给出在 Maputnik Vue + Cordis 版本上做二次开发或新增功能时的落点与最小示例。分层约定见 [总体架构与分层](/design/architecture/)，公共签名见 [接口参考](/api/core/) 与 [@maputnik/vue-ui](/api/vue-ui/)。

## 扩展点总览

| 想扩展的能力 | 推荐落点 | 消费方 / 生效方式 |
| --- | --- | --- |
| 样式 / 图层 / 过滤器 / 函数等纯逻辑 | `packages/core/src/*.ts` + `index.ts` 导出 | 各服务与组件直接导入；配套 `*.test.ts` |
| 跨组件状态、命令、持久化 | `@maputnik/cordis` 的 `StyleService` / `SpecService` 方法 | 组件调用 `ctx.style.*` / `ctx.spec.*` 并订阅事件 |
| 地图交互与后端 | `@maputnik/map` 的 `MapService` | 组件只调用 `ctx.map.*`、监听 `map/*` 事件 |
| 侧栏 / 中间 / 右侧面板 | `ctx.ui.registerPanel(panel)` | `App.vue` 按 `panelsIn(area)` 渲染，支持 `id` / `order` / `props` |
| 图层编辑器扩展分组 | `ctx.ui.registerEditorGroup(group)` | `LayerEditor.vue` 追加到内置分组之后，`when(layer)` 过滤、`props(layer)` 传参 |
| 表达式快捷预设 | `ctx.ui.registerExpressionPreset(preset)` | `ExpressionProperty.vue` 的预设按钮区，点击调用 `preset.build(fieldSpec)` |
| 工具栏项注册表 | `ctx.ui.registerToolbarItem(item)` | 仅写入 `ctx.ui.toolbarItems` 注册表；内置 `AppToolbar.vue` 目前使用固定清单，自定义工具栏可读取 `sortedToolbarItems()` |
| 新地图引擎 / 渲染器 | `@maputnik/core` 的引擎目录 + `@maputnik/map` 的 `MapService` 后端 | 见 [地图服务层设计](/design/map-layer/) |

> 所有工厂 / 注册方法都应保留唯一 `id`；当前 `UiService.register*` 不做重复 id 去重，注销函数按 id 移除第一个匹配项。

## 1. 添加纯逻辑到 `@maputnik/core`

数据变换、校验、目录解析、表达式/函数处理优先放在 core，保持零 Vue / Cordis / DOM 依赖：

```ts
// packages/core/src/layer-count.ts
import type { StyleSpecificationWithId } from "./types";

export function countLayersByType(style: StyleSpecificationWithId, type: string): number {
  return style.layers.filter((layer) => layer.type === type).length;
}
```

在 `packages/core/src/index.ts` 追加 `export * from "./layer-count";`，并新增同目录测试：

```ts
// packages/core/src/layer-count.test.ts
import { describe, expect, it } from "vitest";
import { countLayersByType, ensureStyleValidity } from "./index";

it("counts layers by type", () => {
  const style = ensureStyleValidity({
    version: 8,
    id: "demo",
    sources: {},
    layers: [{ id: "bg", type: "background" }],
  } as any);
  expect(countLayersByType(style, "background")).toBe(1);
});
```

规则：

- 函数保持纯函数 / 不可变风格，返回新对象而不是修改入参；需要状态时再放到 `@maputnik/cordis`。
- 新增导出后同步更新 [@maputnik/core](/api/core/)；涉及样式编辑行为时补组件或浏览器回归。

## 2. 编写 Cordis 插件

### 订阅事件（只读扩展）

插件用 `inject` 声明依赖，用 `ctx.effect` 保证卸载时释放监听：

```ts
// apps/vue/src/plugins/style-logger.ts
import type { Plugin } from "cordis";

export const styleLoggerPlugin: Plugin.Object = {
  name: "maputnik-style-logger",
  inject: ["style"],
  apply(ctx) {
    ctx.effect(() => ctx.on("style/changed", ({ style, errors }) => {
      console.log("[style]", style.name, "errors:", errors.length);
    }));
  },
};
```

在 `apps/vue/src/main.ts` 的 `await ctx.start()` 之前注册：

```ts
ctx.plugin(styleLoggerPlugin);
```

可订阅的事件见 [Cordis 服务层设计](/design/cordis-layer/) 与 [@maputnik/cordis](/api/cordis/)：

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `style/changed` | `{ style, dirtyStyle, errors, selectedLayerIndex }` | 任意样式提交、加载或撤销/重做后 |
| `style/selection` | `index` | 显式选中图层变化 |
| `style/history` | `{ canUndo, canRedo }` | 历史栈变化 |
| `style/infos` | `string[]` | 撤销/重做生成的 diff 说明 |
| `style/sources` | 无 | 源目录（TileJSON / 运行时探测）合并结果更新 |
| `spec/changed` | 无 | 字体或精灵目录更新 |
| `map/ready` / `map/view` | `MapViewState` | 地图就绪 / 视图或错误状态变化 |
| `map/error` | `message` | 地图错误（含缺少 Mapbox 令牌） |
| `map/click` / `map/dblclick` / `map/contextmenu` / `map/hover` | `MapFeatureEvent`（hover 可为 `null`） | 地图交互拾取 |
| `map/mode` | `{ mode, inspect }` | 普通 / 检查器模式切换 |
| `map/debug` | 无 | 调试选项变化 |
| `map/vectorlayers` | `MapSourceAnalysis` | 运行时矢量图层 / 字段探测结果变化 |

### 作为服务插件注册

需要在插件内维护独立状态时，可以像 `packages/cordis` 的 `sourceCatalogPlugin` 一样注册一个函数插件：

```ts
// apps/vue/src/plugins/title-plugin.ts
import type { Context } from "cordis";

export function titlePlugin(ctx: Context): void {
  ctx.effect(() => ctx.on("style/changed", ({ style }) => {
    document.title = style.name ? `${style.name} – Maputnik` : "Maputnik";
  }));
}
titlePlugin.inject = ["style"];

// main.ts
ctx.plugin(titlePlugin);
```

如果扩展本身需要被其他插件调用，应新建 Cordis `Service` 子类并声明 `ctx.<name>` 类型扩展，而不是把状态挂在组件里。

## 3. 注册 UI 面板

面板组件与普通 Vue 组件相同，通过 `useCordis()` / `useStyleState()` 获取状态：

```vue
<!-- apps/vue/src/components/LayerStatsPanel.vue -->
<script setup lang="ts">
import { computed } from "vue";
import { useCordis, useStyleState } from "@maputnik/vue-ui";

const ctx = useCordis();
const state = useStyleState(ctx);
const total = computed(() => state.layers.value.length);
const visible = computed(() => state.layers.value.filter(layer => layer.layout?.visibility !== "none").length);
</script>

<template>
  <div class="my-layer-stats" data-wd-key="layer-stats-panel">
    <p>图层总数：<span data-testid="layer-count" v-text="total"></span></p>
    <p>可见图层：<span data-testid="visible-count" v-text="visible"></span></p>
  </div>
</template>
```

包装成 Cordis 插件并注册到右侧面板（`left` / `center` / `right` 三选一）：

```ts
// apps/vue/src/plugins/layer-stats-panel.ts
import type { Plugin } from "cordis";
import LayerStatsPanel from "../components/LayerStatsPanel.vue";

export const layerStatsPanelPlugin: Plugin.Object = {
  name: "maputnik-layer-stats-panel",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "layer-stats",
      area: "right",
      title: "图层统计",
      order: 25, // 数字越小越靠前；默认 100
      component: LayerStatsPanel,
      props: { compact: true }, // 作为组件 props 透传
    }));
  },
};
```

注册后在 `main.ts` 调用 `ctx.plugin(layerStatsPanelPlugin)`，`App.vue` 会按 `order` 自动渲染并包在可访问的 `section[role="region"]` 中。插件 fork 释放（如在测试中 `fork.dispose()`）时，`ctx.effect` 会调用注册返回的注销函数移除面板。

面板测试示例：

```ts
import { createTestContext } from "../test-utils";
import { layerStatsPanelPlugin } from "./layer-stats-panel";

const ctx = createTestContext();
const fork = ctx.plugin(layerStatsPanelPlugin);
expect(ctx.ui.panelsIn("right").map((panel) => panel.id)).toContain("layer-stats");
fork.dispose();
expect(ctx.ui.panelsIn("right")).toHaveLength(0);
```

## 4. 注册图层编辑器扩展分组

```ts
// apps/vue/src/plugins/layer-stats-group.ts
import type { Plugin } from "cordis";
import LayerStatsGroup from "../components/LayerStatsGroup.vue";

export const layerStatsGroupPlugin: Plugin.Object = {
  name: "maputnik-layer-stats-group",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerEditorGroup({
      id: "layer-stats",
      title: "图层统计",
      order: 90, // 默认 100，追加在内置分组之后按 order 排序
      when: (layer) => layer.type === "fill" || layer.type === "line",
      component: LayerStatsGroup,
      props: (layer) => ({ layerId: layer.id, layerType: layer.type }),
    }));
  },
};
```

- `LayerEditor` 在选中图层时调用 `sortedEditorGroups(layer)`，只渲染 `when(layer)` 为真的分组，并把 `props(layer)` 的结果通过 `v-bind` 传入。
- 扩展分组组件仍可使用 `useCordis()` / `useStyleState(ctx)` / `useSpecState(ctx)`；不要直接操作样式对象，修改应调用 `ctx.style.*` 命令。
- 分组标题直接使用注册的 `title` 字符串（不走 `t()`）。

## 5. 注册表达式预设

```ts
// apps/vue/src/plugins/uppercase-preset.ts
import type { Plugin } from "cordis";

export const uppercasePresetPlugin: Plugin.Object = {
  name: "maputnik-uppercase-preset",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerExpressionPreset({
      id: "uppercase-name",
      title: "name 转大写",
      description: "生成 [\"upcase\", [\"get\", \"name\"]]",
      build: (fieldSpec) => fieldSpec.type === "string"
        ? ["upcase", ["get", "name"]]
        : ["literal", fieldSpec.default],
    }));
  },
};
```

`ExpressionProperty.vue` 会为所有表达式属性渲染预设按钮，点击后调用 `build(fieldSpec)` 并写回表达式值；应用级示例见 `apps/vue/src/plugins/expression-presets.ts`。

## 6. 新增地图引擎（维护者向）

新增引擎需要同时修改 core 目录、map 后端与构建资源：

1. **引擎目录**：在 `packages/core/src/engines.ts` 增加 `MapEngineOption` 与渲染器家族（如有需要），补齐 `rendererFromMetadata` / `normalizeEngineVersion` / `enginesForRenderer` 及测试。
2. **后端适配**：在 `packages/map/src/` 实现新的后端挂载、样式应用、相机、查询、事件与销毁逻辑，复用 `buildPreviewStyle` / `buildInspectStyle` / `ZoomControl` 与统一错误通道。
3. **服务切换**：在 `MapService` 的引擎解析与挂载流程（`engineFromStyle`、attach/detach、切换判别、错误恢复）接入新引擎，确保视图快照通过 `emitViewState()` 派发 `map/view`。
4. **静态资源**：若引擎是外部脚本或本地 fork，在 `apps/vue/vite.config.ts` 的 `mapboxGl113AssetsPlugin` 或独立的 Vite 插件中提供 dev/preview 中间件与 build `emitFile` 产物，并添加环境变量覆盖路径。
5. **测试**：用注入的 fake / loader 覆盖挂载、样式同步、相机与查询、错误路径与引擎切换；涉及真实 GPU 时再补无头 Chromium 回归。

## 扩展检查清单

- [ ] 逻辑在 core 且配有单测；组件不直接改样式对象，只调用 `ctx.style.*` / `ctx.map.*`
- [ ] Cordis 插件声明 `inject`，监听和注册用 `ctx.effect` 清理，不泄漏事件或面板
- [ ] 新 UI 元素保留 `data-wd-key` / `aria-*`（需要对齐 React 时先查 [DOM 契约](/api/dom-contracts/)）
- [ ] 补组件测试并运行 `npm run test-workspace`、`npm run typecheck-workspace`、`npm run vue:build`
- [ ] 同步 `CHANGELOG.md`、`packages/README.md` 与对应文档；文档改动运行 `npm run docs:check` 与 `npm run docs:build`