---
title: "@maputnik/vue-ui"
description: "Vue 组件导出、useStyleState / useSpecState、UiService 扩展点、i18n 与样式入口。"
---

# @maputnik/vue-ui

`@maputnik/vue-ui` 导出全部 Vue 3 组件、组合式桥接、UiService 扩展点、i18n 工具与默认面板插件。

```ts
import {
  vueCordisPlugin,
  useCordis,
  useStyleState,
  useSpecState,
  UiService,
  layerListPlugin,
  layerEditorPlugin,
  LayerList,
  LayerEditor,
  t,
  setLanguage,
} from "@maputnik/vue-ui";
import "@maputnik/vue-ui/style.css";
```

## 应用入口接入

```ts
import { createApp } from "vue";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import {
  UiService,
  layerListPlugin,
  layerEditorPlugin,
  vueCordisPlugin,
} from "@maputnik/vue-ui";

const ctx = new Context();
ctx.plugin(SpecService);
ctx.plugin(StyleService, { initialStyle });
ctx.plugin(UiService);
ctx.plugin(layerListPlugin);
ctx.plugin(layerEditorPlugin);
await ctx.start();

createApp(App).use(vueCordisPlugin, ctx).mount("#app");
```

## 上下文与组合式函数

### cordisContextKey / vueCordisPlugin / useCordis

```ts
export const cordisContextKey: InjectionKey<Context>;
export const vueCordisPlugin: VuePlugin<[Context]>;
export function useCordis(): Context;
```

`useCordis()` 在未注入 Context 的组件中调用会抛出错误；测试中可用 `mountWithCordis` 自动注入。

### useStyleState

```ts
export interface StyleState {
  style: ShallowRef<StyleSpecificationWithId>;
  dirtyStyle: ShallowRef<StyleSpecificationWithId | undefined>;
  errors: ShallowRef<MappedError[]>;
  selectedLayerIndex: Ref<number>;
  selectionRevision: Ref<number>;
  sources: ShallowRef<Record<string, SourceWithLayers>>;
  canUndo: Ref<boolean>;
  canRedo: Ref<boolean>;
  layers: ComputedRef<StyleLayer[]>;
  selectedLayer: ComputedRef<StyleLayer | undefined>;
}

export function useStyleState(ctx: Context): StyleState;
```

订阅 `style/changed`、`style/selection`、`style/sources`、`style/history`；组件卸载时自动注销。

### useSpecState

```ts
export interface SpecState {
  spec: ShallowRef<Record<string, any>>;
  fonts: ShallowRef<string[]>;
  sprites: ShallowRef<string[]>;
  spriteCatalog: ShallowRef<SpriteInfo[]>;
}

export function useSpecState(ctx: Context): SpecState;
```

订阅 `spec/changed`。

## UiService（`ctx.ui`）

```ts
export type PanelArea = "left" | "center" | "right";

export interface PanelContribution {
  id: string;
  area: PanelArea;
  title: string;
  order?: number;
  component: Component;
  props?: Record<string, unknown>;
}

export interface ToolbarItemContribution {
  id: string;
  title: string;
  order?: number;
  component: Component;
}

export interface EditorGroupContribution {
  id: string;
  title: string;
  order?: number;
  when?: (layer: StyleLayer) => boolean;
  component: Component;
  props?: (layer: StyleLayer) => Record<string, unknown>;
}

export interface ExpressionPresetContribution {
  id: string;
  title: string;
  description?: string;
  build: (fieldSpec: FieldSpec) => any;
}
```

### 成员

| 成员 | 类型 | 说明 |
| --- | --- | --- |
| `panels` | `shallowReactive<PanelContribution[]>` | 所有面板注册项 |
| `toolbarItems` | `shallowReactive<ToolbarItemContribution[]>` | 工具栏项注册表（供扩展使用） |
| `editorGroups` | `shallowReactive<EditorGroupContribution[]>` | 图层编辑器扩展分组 |
| `expressionPresets` | `shallowReactive<ExpressionPresetContribution[]>` | 表达式预设 |
| `panelsIn(area)` | `PanelContribution[]` | 按 `order ?? 100` 升序返回某区域面板 |
| `sortedToolbarItems()` | `ToolbarItemContribution[]` | 按 order 排序的工具栏项副本 |
| `sortedEditorGroups(layer)` | `EditorGroupContribution[]` | 过滤 `when(layer)` 并按 order 排序 |
| `registerPanel(panel)` | `() => void` | 注册面板，返回注销函数 |
| `registerToolbarItem(item)` | `() => void` | 注册工具栏项 |
| `registerEditorGroup(group)` | `() => void` | 注册图层编辑器扩展分组 |
| `registerExpressionPreset(preset)` | `() => void` | 注册表达式预设 |

## 组件导出

| 组件 | 说明 |
| --- | --- |
| `FieldBlock` | 属性字段包装：标签、文档折叠按钮、操作插槽、错误与主体插槽 |
| `SpecDoc` | 字段说明文档（Markdown 内联、枚举说明、SDK 支持表、Learn more） |
| `JsonLiteralInput` | JSON 字面量编辑 |
| `SpecValueInput` | 按 `FieldSpec` 分派到具体输入控件 |
| `FontListInput` | 字体列表组合框（候选来自 `ctx.spec.fonts`） |
| `SpritePicker` | 图标选择器：搜索、键盘导航、视口翻转、DPR 预览 |
| `JsonCodeEditor` | CodeMirror 6 JSON 编辑器（可配置 `lintType` 与语义诊断） |
| `FunctionButtons` | 字面量右侧的函数/表达式转换按钮组 |
| `ExpressionProperty` | 表达式属性编辑器（CodeMirror + 撤销/删除 + 预设按钮） |
| `ZoomFunctionPanel` | zoom 函数面板 |
| `DataFunctionPanel` | 数据函数面板 |
| `FieldFunction` | 属性值形态分派与转换入口 |
| `PropertyGroup` | 一组 paint/layout 属性 |
| `FilterEditor` | 完整过滤器编辑器（组合条件 + 简单条件） |
| `SingleFilterEditor` | 单个条件编辑 |
| `FilterBlock` | 图层过滤器折叠块 |
| `LayerEditor` | 图层属性编辑器（基础字段、折叠分组、扩展分组） |
| `LayerList` | 图层列表（分组、拖拽、行内操作） |
| `ModalShell` | 弹窗外壳 |
| `ModalSettings` | 样式设置弹窗 |
| `ModalSources` | 数据源管理弹窗 |
| `SourceTypeEditor` | 源类型与字段编辑 |
| `ModalOpen` | 打开样式弹窗 |
| `ModalExport` | 导出样式弹窗 |
| `ModalAddLayer` | 添加图层弹窗 |
| `ModalGlobalState` | 全局状态弹窗 |
| `ModalShortcuts` | 快捷键帮助弹窗 |
| `ModalDebug` | 调试选项弹窗 |
| `ModalCodeEditor` | 整份样式代码编辑器弹窗 |

组件 `props` 与事件以对应 `.vue` 文件为准；业务组件通常不接收 `ctx`，而是通过 `useCordis()` 获取。弹窗一般接收 `:open` / `@close` 等属性，具体见各组件 `<script setup>` 定义。

## 插件导出

```ts
export const layerListPlugin: Plugin.Object;   // inject: ["ui"]，注册 LayerList 到 left（order 10）
export const layerEditorPlugin: Plugin.Object; // inject: ["ui"]，注册 LayerEditor 到 center（order 20）
```

## i18n

```ts
export const supportedLanguages: { zh: "简体中文" };
export type SupportedLanguage = "zh";
export const locale: Ref<SupportedLanguage>;
export function getLanguage(): SupportedLanguage;
export function setLanguage(language: string): boolean;
export function t(key: string): string;
export const zh: Record<string, string>;
```

- `locale` 是响应式 ref，`setLanguage("zh")` 返回是否接受该语言。
- `t(key)` 读取当前语言词典，缺省回退到 `zh` 词典，再回退 key 本身。
- 词典文件位于 `packages/vue-ui/src/locales/zh.json`。

## 样式入口

```ts
import "@maputnik/vue-ui/style.css";
```

对应 `packages/vue-ui/src/styles/index.css`，全部类名带 `mut-` 前缀。应用还需自行引入地图引擎 CSS：

```ts
import "maplibre-gl/dist/maplibre-gl.css";
import "mapbox-gl/dist/mapbox-gl.css";
import "ol/ol.css";
```

## 插件编写示例

```ts
import type { Plugin } from "cordis";
import { defineComponent, h } from "vue";
import { useCordis } from "@maputnik/vue-ui";

const LayerInfoPanel = defineComponent({
  setup() {
    const ctx = useCordis();
    return () => h("div", `当前样式：${ctx.style.style.name}`);
  },
});

export const layerInfoPlugin: Plugin.Object = {
  name: "layer-info",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "layer-info",
      area: "right",
      title: "样式信息",
      order: 50,
      component: LayerInfoPanel,
    }));
  },
};
```

## 测试工具

`@maputnik/vue-ui` 源码中提供 `test-utils.ts`（不通过包入口导出，测试直接相对路径导入）：

```ts
createTestContext(options?): Context;
mountWithCordis(component, ctx, options?): VueWrapper;
```

详见 [测试策略与 React 对齐](/design/testing/)。
