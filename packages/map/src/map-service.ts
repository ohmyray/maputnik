import { Service } from "cordis";
import type { Context } from "cordis";
import * as maplibregl from "maplibre-gl";
import type {
  AnimationOptions,
  ControlPosition,
  EaseToOptions,
  FitBoundsOptions,
  FlyToOptions,
  IControl,
  JumpToOptions,
  LngLatBoundsLike,
  LngLatLike,
  Map as MaplibreMap,
  MapGeoJSONFeature,
  MapOptions,
  PointLike,
  QueryRenderedFeaturesOptions,
} from "maplibre-gl";
import type {} from "@maputnik/cordis";
import type { StyleSpecificationWithId } from "@maputnik/core";
import { createEmptyStyle } from "@maputnik/core";
import { buildPreviewStyle, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "./preview-style";
import type {
  MapBounds,
  MapFeatureEvent,
  MapFeatureInfo,
  MapLngLat,
  MapPoint,
  MapQueryGeometry,
  MapQueryPoint,
  MapViewState,
} from "./types";

/** 可注入的地图实例工厂，默认使用 `maplibre-gl` 的 `Map`；测试可替换为假实现。 */
export type MapFactory = (options: MapOptions) => MaplibreMap | Promise<MaplibreMap>;

export interface MapServiceConfig {
  /** 自定义地图工厂（测试或替换地图引擎时使用） */
  createMap?: MapFactory;
  /** 传给 MapLibre Map 的额外初始化选项 */
  mapOptions?: Partial<MapOptions>;
  /** 空样式预览时的背景层颜色 */
  previewBackgroundColor?: string;
  /** 样式里没有 center 时的默认中心点 */
  center?: MapLngLat;
  /** 样式里没有 zoom 时的默认缩放级别 */
  zoom?: number;
  /** 鼠标移动时是否查询要素并派发 `map/hover`（默认 true） */
  queryHoverFeatures?: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * MapService（`ctx.map`）：把 MapLibre 地图的生命周期、样式同步、相机命令、
 * 要素查询与交互事件统一封装为一个 Cordis 服务。
 *
 * 职责边界：
 * - 地图预览样式由 `ctx.style` 的 `style/changed` 事件驱动（有校验错误时使用 dirtyStyle）；
 * - 组件只负责把容器挂载到 `ctx.map.attach(container)`，并通过 `map/view` 等事件同步界面；
 * - 后续地图交互（相机移动、要素拾取、点击/悬停事件、控件等）都通过本服务完成，
 *   MapLibre 实例保持私有，避免组件或插件绕过 Cordis 层直接操作地图。
 */
export class MapService extends Service<MapServiceConfig> {
  static inject = ["style"];

  private map: MaplibreMap | undefined;
  private container: HTMLElement | undefined;
  private attachToken = 0;
  private state: MapViewState;

  constructor(ctx: Context, config: MapServiceConfig = {}) {
    super(ctx, "map", true);
    this.config = config;
    const center = config.center ?? DEFAULT_MAP_CENTER;
    this.state = {
      ready: false,
      zoom: config.zoom ?? DEFAULT_MAP_ZOOM,
      center: [center[0], center[1]],
      bearing: 0,
      pitch: 0,
      bounds: null,
      error: "",
    };

    // 样式变化时自动同步到地图（即使地图尚未挂载也不会出错，挂载时会读取最新样式）
    this.ctx.on("style/changed", () => {
      this.refreshStyle();
    });
  }

  protected stop(): void {
    this.detach();
  }

  /* ------------------------------ 状态读取 ------------------------------ */

  get attached(): boolean {
    return this.map !== undefined;
  }

  get ready(): boolean {
    return this.state.ready;
  }

  get zoom(): number {
    return this.state.zoom;
  }

  get center(): MapLngLat {
    return [this.state.center[0], this.state.center[1]];
  }

  get bearing(): number {
    return this.state.bearing;
  }

  get pitch(): number {
    return this.state.pitch;
  }

  get bounds(): MapBounds | null {
    const bounds = this.state.bounds;
    if (!bounds) return null;
    return [
      [bounds[0][0], bounds[0][1]],
      [bounds[1][0], bounds[1][1]],
    ];
  }

  get error(): string {
    return this.state.error;
  }

  /** 返回当前视图状态的独立副本，便于 Vue 等响应式桥接层持有。 */
  getViewState(): MapViewState {
    return {
      ...this.state,
      center: [this.state.center[0], this.state.center[1]],
      bounds: this.bounds,
    };
  }

  /* ------------------------------ 样式 ------------------------------ */

  /** 基于当前 `ctx.style`（优先 dirtyStyle）生成可渲染的预览样式副本。 */
  getPreviewStyle(style?: StyleSpecificationWithId): StyleSpecificationWithId {
    const styleService = this.ctx.style;
    const source = style ?? styleService?.dirtyStyle ?? styleService?.style ?? createEmptyStyle();
    return buildPreviewStyle(source, this.config.previewBackgroundColor);
  }

  /** 手动把当前样式重新应用到地图（一般由 style/changed 自动触发）。 */
  refreshStyle(): void {
    if (!this.map) return;
    try {
      this.map.setStyle(this.getPreviewStyle() as any);
      this.clearError();
    } catch (error) {
      this.setError(errorMessage(error));
    }
  }

  /** 清除最近一次地图错误（预览面板上的「关闭」按钮调用）。 */
  clearError(): void {
    if (!this.state.error) return;
    this.state = { ...this.state, error: "" };
    this.ctx.emit("map/view", this.getViewState());
  }

  /* ------------------------------ 生命周期 ------------------------------ */

  /**
   * 把地图挂载到指定容器。异步创建地图实例；如果在创建期间调用了 detach，
   * 新实例会立即销毁，不会泄漏。
   */
  async attach(container: HTMLElement): Promise<void> {
    if (this.map && this.container === container) return;
    this.detach();
    const token = ++this.attachToken;
    this.container = container;

    const style = this.getPreviewStyle();
    const preview = style as any;
    const center: MapLngLat = Array.isArray(preview.center) && preview.center.length >= 2
      ? [Number(preview.center[0]), Number(preview.center[1])]
      : (this.config.center ?? DEFAULT_MAP_CENTER);
    const zoom = typeof preview.zoom === "number" ? preview.zoom : (this.config.zoom ?? DEFAULT_MAP_ZOOM);
    const options: MapOptions = {
      ...this.config.mapOptions,
      container,
      style: style as unknown as MapOptions["style"],
      center: center as unknown as LngLatLike,
      zoom,
      attributionControl: this.config.mapOptions?.attributionControl ?? { compact: true },
    };

    let map: MaplibreMap;
    try {
      if (this.config.createMap) {
        map = await this.config.createMap(options);
      } else {
        map = new maplibregl.Map(options);
      }
    } catch (error) {
      if (token === this.attachToken) {
        this.container = undefined;
        this.setError(errorMessage(error));
      }
      return;
    }

    if (token !== this.attachToken) {
      try {
        map.remove();
      } catch {
        // 地图从未真正初始化成功时 remove 可能抛错，忽略即可
      }
      return;
    }

    this.map = map;
    this.bindMapEvents(map);
    this.updateView();
  }

  /** 卸载地图并释放 MapLibre 资源；可重复调用。 */
  detach(): void {
    this.attachToken++;
    const map = this.map;
    this.map = undefined;
    this.container = undefined;
    if (map) {
      try {
        map.remove();
      } catch {
        // 忽略卸载阶段的地图内部错误
      }
    }
    this.state = { ...this.state, ready: false, bounds: null, error: "" };
    if (map) this.ctx.emit("map/view", this.getViewState());
  }

  /* ------------------------------ 相机命令 ------------------------------ */

  flyTo(options: FlyToOptions): this {
    this.map?.flyTo(options);
    return this;
  }

  easeTo(options: EaseToOptions): this {
    this.map?.easeTo(options);
    return this;
  }

  jumpTo(options: JumpToOptions): this {
    this.map?.jumpTo(options);
    return this;
  }

  fitBounds(bounds: LngLatBoundsLike, options?: FitBoundsOptions): this {
    this.map?.fitBounds(bounds, options);
    return this;
  }

  zoomIn(options?: AnimationOptions): this {
    this.map?.zoomIn(options);
    return this;
  }

  zoomOut(options?: AnimationOptions): this {
    this.map?.zoomOut(options);
    return this;
  }

  setZoom(zoom: number): this {
    this.map?.setZoom(zoom);
    return this;
  }

  setCenter(center: LngLatLike): this {
    this.map?.setCenter(center);
    return this;
  }

  setBearing(bearing: number): this {
    this.map?.setBearing(bearing);
    return this;
  }

  setPitch(pitch: number): this {
    this.map?.setPitch(pitch);
    return this;
  }

  resetNorth(options?: AnimationOptions): this {
    this.map?.resetNorth(options);
    return this;
  }

  /** 停止当前正在执行的相机动画。 */
  stopAnimation(): this {
    this.map?.stop();
    return this;
  }

  resize(): this {
    this.map?.resize();
    return this;
  }

  addControl(control: IControl, position?: ControlPosition): this {
    this.map?.addControl(control, position);
    return this;
  }

  removeControl(control: IControl): this {
    this.map?.removeControl(control);
    return this;
  }

  /* ------------------------------ 查询与投影 ------------------------------ */

  /** 查询当前渲染出的要素并归一化为 `MapFeatureInfo[]`。 */
  queryFeatures(
    geometryOrOptions?: MapQueryGeometry | QueryRenderedFeaturesOptions,
    options?: QueryRenderedFeaturesOptions,
  ): MapFeatureInfo[] {
    if (!this.map) return [];
    try {
      let features: MapGeoJSONFeature[];
      if (geometryOrOptions === undefined || this.isQueryOptions(geometryOrOptions)) {
        const queryOptions = (geometryOrOptions ?? options) as QueryRenderedFeaturesOptions | undefined;
        features = queryOptions
          ? this.map.queryRenderedFeatures(queryOptions)
          : this.map.queryRenderedFeatures();
      } else {
        features = this.map.queryRenderedFeatures(this.toMaplibreGeometry(geometryOrOptions), options);
      }
      return features.map(feature => this.toFeatureInfo(feature));
    } catch {
      return [];
    }
  }

  /** 经纬度 → 屏幕像素坐标；地图未挂载时返回 null。 */
  project(lngLat: LngLatLike): MapPoint | null {
    if (!this.map) return null;
    const point = this.map.project(lngLat);
    return { x: point.x, y: point.y };
  }

  /** 屏幕像素坐标 → 经纬度；地图未挂载时返回 null。 */
  unproject(point: MapQueryPoint): MapLngLat | null {
    if (!this.map) return null;
    const position = Array.isArray(point) ? point : [point.x, point.y];
    const lngLat = this.map.unproject(position as PointLike);
    return [lngLat.lng, lngLat.lat];
  }

  /* ------------------------------ 内部实现 ------------------------------ */

  private isQueryOptions(value: MapQueryGeometry | QueryRenderedFeaturesOptions): value is QueryRenderedFeaturesOptions {
    if (Array.isArray(value)) return false;
    if ("x" in value && "y" in value) return false;
    return "layers" in value || "filter" in value || "availableImages" in value || "validate" in value;
  }

  private toMaplibreGeometry(geometry: MapQueryGeometry): any {
    const toPair = (point: MapQueryPoint): [number, number] =>
      Array.isArray(point) ? [point[0], point[1]] : [point.x, point.y];
    if (Array.isArray(geometry)) {
      if (typeof geometry[0] === "number") return [geometry[0], geometry[1]];
      return [toPair(geometry[0] as MapQueryPoint), toPair(geometry[1] as MapQueryPoint)];
    }
    return [geometry.x, geometry.y];
  }

  private setError(message: string): void {
    this.state = { ...this.state, error: message };
    this.ctx.emit("map/view", this.getViewState());
    this.ctx.emit("map/error", message);
  }

  private updateView(): void {
    if (!this.map) return;
    const map = this.map;
    try {
      const center = map.getCenter();
      const bounds = map.getBounds();
      const boundsArray = bounds?.toArray?.();
      this.state = {
        ...this.state,
        zoom: map.getZoom(),
        center: [center.lng, center.lat],
        bearing: map.getBearing(),
        pitch: map.getPitch(),
        bounds: boundsArray
          ? [
            [boundsArray[0][0], boundsArray[0][1]],
            [boundsArray[1][0], boundsArray[1][1]],
          ]
          : null,
      };
    } catch (error) {
      this.setError(errorMessage(error));
      return;
    }
    this.ctx.emit("map/view", this.getViewState());
  }

  private toFeatureInfo(feature: MapGeoJSONFeature): MapFeatureInfo {
    const layer = feature.layer as any;
    return {
      id: feature.id,
      layerId: layer?.id ?? "",
      source: feature.source ?? layer?.source ?? "",
      sourceLayer: feature.sourceLayer ?? layer?.["source-layer"],
      properties: feature.properties ?? {},
      geometry: feature.geometry ?? null,
    };
  }

  private buildFeatureEvent(event: any): MapFeatureEvent {
    const point: MapPoint = { x: event?.point?.x ?? 0, y: event?.point?.y ?? 0 };
    const lngLat: MapLngLat = event?.lngLat
      ? [event.lngLat.lng, event.lngLat.lat]
      : (this.unproject(point) ?? [0, 0]);
    return {
      lngLat,
      point,
      features: this.queryFeatures(point),
    };
  }

  private bindMapEvents(map: MaplibreMap): void {
    const listen = (type: string, listener: (event: any) => void) => {
      (map as any).on(type, listener);
    };

    listen("load", () => {
      if (this.map !== map) return;
      this.state = { ...this.state, ready: true };
      this.updateView();
      this.ctx.emit("map/ready", this.getViewState());
    });

    listen("error", (event: any) => {
      if (this.map !== map) return;
      const message = event?.error?.message;
      if (typeof message === "string" && message) this.setError(message);
    });

    for (const type of ["zoom", "moveend", "rotateend", "pitchend", "resize"]) {
      listen(type, () => {
        if (this.map === map) this.updateView();
      });
    }

    const emitFeatureEvent = (type: "click" | "dblclick" | "contextmenu", event: any) => {
      if (this.map !== map) return;
      const payload = this.buildFeatureEvent(event);
      if (type === "click") this.ctx.emit("map/click", payload);
      else if (type === "dblclick") this.ctx.emit("map/dblclick", payload);
      else this.ctx.emit("map/contextmenu", payload);
    };

    listen("click", event => emitFeatureEvent("click", event));
    listen("dblclick", event => emitFeatureEvent("dblclick", event));
    listen("contextmenu", event => emitFeatureEvent("contextmenu", event));

    if (this.config.queryHoverFeatures !== false) {
      listen("mousemove", (event: any) => {
        if (this.map !== map) return;
        this.ctx.emit("map/hover", this.buildFeatureEvent(event));
      });
      listen("mouseout", () => {
        if (this.map !== map) return;
        this.ctx.emit("map/hover", null);
      });
    }
  }
}