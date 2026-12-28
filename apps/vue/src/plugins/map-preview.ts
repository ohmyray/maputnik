import type { Plugin } from "cordis";
import MapPreview from "../components/MapPreview.vue";

/** 应用级 Cordis 插件：把地图预览注册到右侧面板（依赖 maplibre-gl，因此放在 apps/vue 而不是 vue-ui）。 */
export const mapPreviewPlugin: Plugin.Object = {
  name: "maputnik-map-preview",
  inject: ["ui"],
  apply(ctx) {
    ctx.effect(() => ctx.ui.registerPanel({
      id: "map-preview",
      area: "right",
      title: "地图预览",
      order: 30,
      component: MapPreview,
    }));
  },
};