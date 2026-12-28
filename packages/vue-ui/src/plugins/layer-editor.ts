import type { Plugin } from "cordis";
import LayerEditor from "../components/LayerEditor.vue";

/**
 * Cordis 插件：把「图层编辑器」注册到中间面板。
 * 它自身不持有任何样式状态，全部通过 `ctx.style`（StyleService）读写。
 */
export const layerEditorPlugin: Plugin.Object = {
  name: "maputnik-layer-editor",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "layer-editor",
      area: "center",
      title: "图层编辑器",
      order: 20,
      component: LayerEditor,
    }));
  },
};