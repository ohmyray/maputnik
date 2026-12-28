import type { Plugin } from "cordis";
import LayerList from "../components/LayerList.vue";

/**
 * Cordis 插件：把「图层列表」注册到左侧面板。
 * 面板内容的注册/注销由 `ctx.ui`（UiService）统一管理，插件卸载时自动移除。
 */
export const layerListPlugin: Plugin.Object = {
  name: "maputnik-layer-list",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "layers",
      area: "left",
      title: "图层",
      order: 10,
      component: LayerList,
    }));
  },
};