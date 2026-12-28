import type { Plugin } from "cordis";
import MapPreview from "../components/MapPreview.vue";

/** 应用级 Cordis 插件：把地图预览注册到右侧面板；地图交互统一通过 `ctx.map` 服务完成。 */
export const mapPreviewPlugin: Plugin.Object = {
  name: "maputnik-map-preview",
  inject: ["ui", "map"],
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