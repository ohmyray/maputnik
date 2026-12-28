/** 一个经纬度坐标：`[lng, lat]`。 */
export type MapLngLat = [number, number];

/** 屏幕像素坐标。 */
export interface MapPoint {
  x: number;
  y: number;
}

/** 可传给地图查询/投影的像素坐标：普通对象或 `[x, y]` 元组。 */
export type MapQueryPoint = MapPoint | [number, number];

/** 点查询或矩形范围查询（`[[x1, y1], [x2, y2]]`）。 */
export type MapQueryGeometry = MapQueryPoint | [MapQueryPoint, MapQueryPoint];

/** 地图可视范围：`[[west, south], [east, north]]`。 */
export type MapBounds = [[number, number], [number, number]];

/** MapService 对外暴露的地图视图与错误状态快照（不可变对象，每次变化派发新快照）。 */
export interface MapViewState {
  /** 地图 load 事件是否已触发 */
  ready: boolean;
  zoom: number;
  center: MapLngLat;
  bearing: number;
  pitch: number;
  bounds: MapBounds | null;
  /** 最近一次地图错误信息；无错误时为空字符串 */
  error: string;
}

/** 从 MapLibre 渲染要素归一化出的只读信息，供 Cordis 事件监听者使用。 */
export interface MapFeatureInfo {
  id?: string | number;
  layerId: string;
  layerType?: string;
  source: string;
  sourceLayer?: string;
  properties: Record<string, any>;
  geometry: unknown;
}

/** 地图工作模式：普通预览 / 检查器（inspect）。 */
export type MapMode = "map" | "inspect";

/** 地图交互事件（click / dblclick / contextmenu / hover）的载荷。 */
export interface MapFeatureEvent {
  lngLat: MapLngLat;
  point: MapPoint;
  /** 命中的要素（最上层在前）；没有命中时为空数组 */
  features: MapFeatureInfo[];
}

/** 调试选项（对应 React 版 Maplibre Settings 弹窗）。 */
export interface MapDebugOptions {
  showTileBoundaries?: boolean;
  showCollisionBoxes?: boolean;
  showOverdrawInspector?: boolean;
  maxZoom?: number;
  /** OpenLayers 调试工具箱（cursor / center / rotation 浮层） */
  debugToolbox?: boolean;
}

/** 地理编码搜索结果（来自 Nominatim，或测试/自定义 provider）。 */
export interface MapSearchResult {
  id: string;
  placeName: string;
  center: MapLngLat;
  bbox?: [number, number, number, number];
  properties?: Record<string, any>;
  geometry?: unknown;
}

export interface MapModeEvent {
  mode: MapMode;
  inspect: boolean;
}

/**
 * 地图运行时从已加载矢量瓦片中探测到的目录（对应 React 版 LayerWatcher）：
 * - `sources`：sourceId → 已加载的 vector layer id 列表（来自地图内部 vectorLayerIds）
 * - `fields`：sourceId → vectorLayerId → 从 querySourceFeatures 汇总到的属性名列表
 */
export interface MapSourceAnalysis {
  sources: Record<string, string[]>;
  fields: Record<string, Record<string, string[]>>;
}