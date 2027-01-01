import type { Plugin } from "cordis";
import type {} from "@maputnik/cordis";
import type {} from "./events";

/**
 * 运行时矢量图层探测插件（对应 React 版 `LayerWatcher`）：
 * 监听 `ctx.map` 派发的 `map/vectorlayers` 事件，把地图从已加载瓦片中探测到的
 * vector layers 与属性字段合并进 `ctx.style.sourceCatalog`（用于 source-layer 下拉与过滤器属性补全）。
 * 组件只读 `ctx.style`，不需要接触地图实例或地图内部结构。
 */
function setOwnValue<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

export const layerWatcherPlugin: Plugin.Object = {
  name: "maputnik-layer-watcher",
  inject: ["style", "map"],
  apply(ctx) {
    ctx.on("map/vectorlayers", analysis => {
      const catalog: Record<string, { layers: string[]; fields: Record<string, string[]> }> = {};
      for (const [sourceId, layers] of Object.entries(analysis.sources)) {
        setOwnValue(catalog, sourceId, {
          layers,
          fields: Object.prototype.hasOwnProperty.call(analysis.fields, sourceId) ? analysis.fields[sourceId] ?? {} : {},
        });
      }
      ctx.style.setMapSourceCatalog(catalog);
    });
  },
};