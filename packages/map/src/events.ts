import type { MapFeatureEvent, MapModeEvent, MapSourceAnalysis, MapViewState } from "./types";
import type { MapService } from "./map-service";

/**
 * 向 Cordis 注册 `ctx.map` 与地图事件类型。
 * 后续所有地图交互（视图联动、点击拾取、悬停检查、高亮等）都通过
 * `ctx.map` 的方法与这里的 `map/*` 事件完成，组件不直接接触 MapLibre 实例。
 */
declare module "@cordisjs/core" {
  interface Context {
    map: MapService;
  }

  // Cordis 的 Events 声明带 `in C` 泛型参数，这里按同样签名扩展（C 仅用于类型参数约束）
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface Events<in C extends Context = Context> {
    /** 地图 load 完成，可开始查询要素、执行相机命令 */
    "map/ready"(state: MapViewState): void;
    /** 视图（zoom / center / bounds / bearing / pitch）、错误或 ready 状态变化 */
    "map/view"(state: MapViewState): void;
    /** 地图或其样式应用出错 */
    "map/error"(message: string): void;
    /** 点击地图；features 为命中要素（最上层在前） */
    "map/click"(event: MapFeatureEvent): void;
    /** 双击地图 */
    "map/dblclick"(event: MapFeatureEvent): void;
    /** 右键地图 */
    "map/contextmenu"(event: MapFeatureEvent): void;
    /** 鼠标在地图上移动时的要素拾取结果；移出画布时为 null */
    "map/hover"(event: MapFeatureEvent | null): void;
    /** 地图模式（map / inspect）切换 */
    "map/mode"(event: MapModeEvent): void;
    /** 调试选项或最大缩放变化 */
    "map/debug"(): void;
    /** 从已加载矢量瓦片中探测到的 vector layers / 属性字段更新（对应 React 版 LayerWatcher） */
    "map/vectorlayers"(analysis: MapSourceAnalysis): void;
  }
}

export {};