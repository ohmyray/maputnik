/**
 * @maputnik/vue-ui — Vue 3 界面层：组件只负责渲染与交互事件，
 * 业务逻辑来自 `@maputnik/core`，状态与命令来自 `@maputnik/cordis` 服务，
 * 扩展点通过 `ctx.ui`（UiService）以 Cordis 插件形式注册。
 */

// 上下文与组合式函数
export { cordisContextKey, vueCordisPlugin, useCordis } from "./context";
export { useStyleState } from "./composables/useStyleState";
export type { StyleState } from "./composables/useStyleState";
export { useSpecState } from "./composables/useSpecState";
export type { SpecState } from "./composables/useSpecState";

// UI 服务
export { UiService } from "./services/ui-service";
export type {
  EditorGroupContribution,
  ExpressionPresetContribution,
  PanelArea,
  PanelContribution,
  ToolbarItemContribution,
} from "./services/ui-service";

// i18n
export { t, zh } from "./i18n";

// 组件
export { default as FieldBlock } from "./components/FieldBlock.vue";
export { default as JsonLiteralInput } from "./components/JsonLiteralInput.vue";
export { default as SpecValueInput } from "./components/SpecValueInput.vue";
export { default as JsonCodeEditor } from "./components/JsonCodeEditor.vue";
export { default as FunctionButtons } from "./components/FunctionButtons.vue";
export { default as ExpressionProperty } from "./components/ExpressionProperty.vue";
export { default as ZoomFunctionPanel } from "./components/ZoomFunctionPanel.vue";
export { default as DataFunctionPanel } from "./components/DataFunctionPanel.vue";
export { default as FieldFunction } from "./components/FieldFunction.vue";
export { default as PropertyGroup } from "./components/PropertyGroup.vue";
export { default as FilterEditor } from "./components/FilterEditor.vue";
export { default as SingleFilterEditor } from "./components/SingleFilterEditor.vue";
export { default as FilterBlock } from "./components/FilterBlock.vue";
export { default as LayerEditor } from "./components/LayerEditor.vue";
export { default as LayerList } from "./components/LayerList.vue";

// Cordis 插件
export { layerListPlugin } from "./plugins/layer-list";
export { layerEditorPlugin } from "./plugins/layer-editor";

// 样式（由应用入口按需引入：`import "@maputnik/vue-ui/style.css"`）
export {};