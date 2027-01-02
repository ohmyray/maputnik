import type { StyleSpecificationWithId } from "@maputnik/core";
import { pmtilesResponseForUrl, rewritePmtilesSources } from "./pmtiles";
import { handleOpenLayersKeyboardShortcut } from "./openlayers-keyboard";
import { formatMapLabelValue } from "./zoom-control";
import type {
  MapBounds,
  MapFeatureInfo,
  MapLngLat,
  MapPoint,
  MapQueryGeometry,
  MapQueryPoint,
} from "./types";

/** OpenLayers 地图视图快照（与 MapService 的 MapViewState 对齐，pitch 恒为 0）。 */
export interface OpenLayersViewSnapshot {
  zoom: number;
  center: MapLngLat;
  bearing: number;
  pitch: number;
  bounds: MapBounds | null;
}

/** OpenLayers 渲染后端向 MapService 汇报的回调集合。 */
export interface OpenLayersCallbacks {
  onReady(): void;
  onViewChange(snapshot: OpenLayersViewSnapshot): void;
  onError(error: unknown): void;
  onFeatureEvent(type: "click" | "dblclick" | "contextmenu", lngLat: MapLngLat, point: MapPoint): void;
  onPointerMove(event: { lngLat: MapLngLat; point: MapPoint } | null): void;
}

/** 可注入的 OpenLayers 后端接口（测试可替换为假实现）。 */
export interface OpenLayersBackendLike {
  attach(
    container: HTMLElement,
    style: StyleSpecificationWithId,
    options: { center: MapLngLat; zoom: number; debugToolbox?: boolean; locale?: Record<string, string> },
  ): Promise<void> | void;
  detach(): void;
  setStyle(style: StyleSpecificationWithId): void;
  setDebugToolbox?(enabled: boolean): void;
  flyTo(options: Record<string, any>): void;
  easeTo(options: Record<string, any>): void;
  jumpTo(options: Record<string, any>): void;
  fitBounds(bounds: any, options?: Record<string, any>): void;
  zoomIn(options?: Record<string, any>): void;
  zoomOut(options?: Record<string, any>): void;
  setZoom(zoom: number): void;
  setCenter(center: any): void;
  setBearing(bearing: number): void;
  setPitch(pitch: number): void;
  resetNorth(options?: Record<string, any>): void;
  stop(): void;
  resize(): void;
  addZoomControl?(position: string, label?: string): void;
  removeZoomControl?(): void;
  addNavigationControl?(position: string, options?: Record<string, any>, zoomLabel?: string): void;
  removeNavigationControl?(): void;
  queryFeatures(geometry?: MapQueryGeometry, options?: { layers?: string[] }): MapFeatureInfo[];
  project(lngLat: any): MapPoint | null;
  unproject(point: MapQueryPoint): MapLngLat | null;
}

interface OlModules {
  OlMap: any;
  OlView: any;
  GeoJSON: any;
  defaultsInteractions: (options?: any) => any;
  apply: (map: any, style: any, options?: any) => Promise<any>;
  toLonLat: (coordinate: number[]) => number[];
  fromLonLat: (coordinate: number[]) => number[];
  transformExtent: (extent: number[], source: string, destination: string) => number[];
}

let modulesPromise: Promise<OlModules> | null = null;

function loadOlModules(): Promise<OlModules> {
  if (!modulesPromise) {
    modulesPromise = Promise.all([
      import("ol/Map.js"),
      import("ol/View.js"),
      import("ol/format/GeoJSON.js"),
      import("ol/proj.js"),
      import("ol-mapbox-style"),
      import("ol/interaction/defaults.js"),
    ]).then(([mapModule, viewModule, geoJsonModule, projModule, mapboxStyleModule, interactionsModule]) => ({
      OlMap: mapModule.default,
      OlView: viewModule.default,
      GeoJSON: geoJsonModule.default,
      defaultsInteractions: interactionsModule.defaults as OlModules["defaultsInteractions"],
      apply: mapboxStyleModule.apply as OlModules["apply"],
      toLonLat: projModule.toLonLat as OlModules["toLonLat"],
      fromLonLat: projModule.fromLonLat as OlModules["fromLonLat"],
      transformExtent: projModule.transformExtent as OlModules["transformExtent"],
    }));
    // 加载失败时允许下次重试
    modulesPromise.catch(() => {
      modulesPromise = null;
    });
  }
  return modulesPromise;
}

function normalizeLngLat(value: any): MapLngLat | null {
  if (Array.isArray(value) && value.length >= 2) {
    const lng = Number(value[0]);
    const lat = Number(value[1]);
    return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null;
  }
  if (value && typeof value === "object") {
    if ("lng" in value && "lat" in value) {
      const lng = Number(value.lng);
      const lat = Number(value.lat);
      return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null;
    }
    if ("lon" in value && "lat" in value) {
      const lng = Number(value.lon);
      const lat = Number(value.lat);
      return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null;
    }
  }
  return null;
}

function normalizeBounds(bounds: any): MapBounds | null {
  if (!bounds) return null;
  if (Array.isArray(bounds)) {
    if (bounds.length >= 2 && Array.isArray(bounds[0]) && Array.isArray(bounds[1])) {
      return [
        [Number(bounds[0][0]), Number(bounds[0][1])],
        [Number(bounds[1][0]), Number(bounds[1][1])],
      ];
    }
    return null;
  }
  if (typeof bounds.getWest === "function") {
    return [
      [Number(bounds.getWest()), Number(bounds.getSouth())],
      [Number(bounds.getEast()), Number(bounds.getNorth())],
    ];
  }
  if (typeof bounds.getSouthWest === "function" && typeof bounds.getNorthEast === "function") {
    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();
    return [[Number(sw.lng), Number(sw.lat)], [Number(ne.lng), Number(ne.lat)]];
  }
  if (bounds._sw && bounds._ne) {
    return [
      [Number(bounds._sw.lng), Number(bounds._sw.lat)],
      [Number(bounds._ne.lng), Number(bounds._ne.lat)],
    ];
  }
  return null;
}

function normalizePoint(point: MapQueryPoint): [number, number] {
  if (Array.isArray(point)) return [Number(point[0]), Number(point[1])];
  return [Number(point.x), Number(point.y)];
}

function normalizeQueryGeometry(geometry: MapQueryGeometry): { type: "point"; pixel: [number, number] } | { type: "box"; pixels: [[number, number], [number, number]] } {
  if (Array.isArray(geometry)) {
    if (typeof geometry[0] === "number") {
      return { type: "point", pixel: [Number(geometry[0]), Number(geometry[1])] };
    }
    const first = normalizePoint(geometry[0] as MapQueryPoint);
    const second = normalizePoint(geometry[1] as MapQueryPoint);
    return { type: "box", pixels: [first, second] };
  }
  return { type: "point", pixel: [Number(geometry.x), Number(geometry.y)] };
}

function paddingToArray(padding: any): number[] | undefined {
  if (typeof padding === "number") return [padding, padding, padding, padding];
  if (padding && typeof padding === "object") {
    return [Number(padding.top ?? 0), Number(padding.right ?? 0), Number(padding.bottom ?? 0), Number(padding.left ?? 0)];
  }
  return undefined;
}

function formatCoords(coords: number[]): string {
  return coords.map(coord => String(coord).padStart(7, "\u00A0")).join(", ");
}

/**
 * OpenLayers + ol-mapbox-style 渲染后端。
 * 只负责 OL 实例、样式应用、相机、查询、投影与 DOM 覆盖层（缩放文本 / 调试工具箱），
 * 对上由 MapService 通过统一 API 暴露，组件不直接接触 OpenLayers。
 */
export class OpenLayersBackend implements OpenLayersBackendLike {
  private callbacks: OpenLayersCallbacks;
  private modules: OlModules | undefined;
  private map: any;
  private view: any;
  private geoJson: any;
  private container: HTMLElement | undefined;
  private layersById = new Map<string, any>();
  private pmtilesUrls: string[] = [];
  private pendingStyle: StyleSpecificationWithId | undefined;
  private applyTimer: ReturnType<typeof setTimeout> | undefined;
  private applying = false;
  private applyAgain = false;
  private debugToolbox = false;
  private locale: Record<string, string> = {};
  private zoomLabel = "Zoom:";
  private zoomElement: HTMLElement | undefined;
  private debugElement: HTMLElement | undefined;
  private cursorElement: HTMLElement | undefined;
  private centerElement: HTMLElement | undefined;
  private rotationElement: HTMLElement | undefined;
  private lastCursor: MapLngLat | null = null;
  private viewportLeaveListener: (() => void) | undefined;
  private viewportContextMenuListener: ((event: MouseEvent) => void) | undefined;
  private keydownListener: ((event: KeyboardEvent) => void) | undefined;
  private previousTabIndex: string | null | undefined;

  constructor(callbacks: OpenLayersCallbacks) {
    this.callbacks = callbacks;
  }

  get attached(): boolean {
    return Boolean(this.map);
  }

  get renderer(): "ol" {
    return "ol";
  }

  async attach(
    container: HTMLElement,
    style: StyleSpecificationWithId,
    options: { center: MapLngLat; zoom: number; debugToolbox?: boolean; locale?: Record<string, string> },
  ): Promise<void> {
    this.detach();
    const modules = await loadOlModules();
    this.modules = modules;
    this.geoJson = new modules.GeoJSON();
    this.container = container;
    this.debugToolbox = Boolean(options.debugToolbox);
    this.locale = options.locale ?? {};
    this.zoomLabel = this.locale["Zoom:"] ?? "Zoom:";
    this.layersById = indexStyleLayers(style);

    const view = new modules.OlView({
      projection: "EPSG:3857",
      center: modules.fromLonLat([options.center[0], options.center[1]]),
      zoom: options.zoom,
    });
    const map = new modules.OlMap({
      target: container,
      view,
      interactions: modules.defaultsInteractions({ keyboard: false }),
    });
    this.view = view;
    this.map = map;
    this.applyControlLocalization();

    this.createOverlayElements(container);
    this.bindMapEvents(map);

    // OpenLayers 默认键盘交互只监听 map target 容器，而容器默认不可聚焦；
    // 让容器可聚焦并接管快捷键，才能与 MapLibre 渲染器一样通过 `m` 聚焦后键盘缩放/平移/旋转。
    this.previousTabIndex = container.getAttribute("tabindex");
    if (this.previousTabIndex === null) container.setAttribute("tabindex", "0");
    this.keydownListener = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target !== container && target.closest?.("input, textarea, select, button, a, [contenteditable='true']")) return;
      if (handleOpenLayersKeyboardShortcut(event, map, view)) event.preventDefault();
    };
    container.addEventListener("keydown", this.keydownListener);

    const viewport = map.getViewport?.();
    if (viewport && typeof viewport.addEventListener === "function") {
      this.viewportLeaveListener = () => {
        this.lastCursor = null;
        this.updateDebugToolbox();
        this.callbacks.onPointerMove(null);
      };
      viewport.addEventListener("mouseleave", this.viewportLeaveListener);
      this.viewportContextMenuListener = (event: MouseEvent) => {
        if (!this.map) return;
        event.preventDefault();
        const pixel = map.getEventPixel(event);
        const coordinate = map.getCoordinateFromPixel(pixel);
        if (!coordinate) return;
        const lngLat = modules.toLonLat(coordinate) as MapLngLat;
        this.callbacks.onFeatureEvent("contextmenu", [lngLat[0], lngLat[1]], { x: pixel[0], y: pixel[1] });
      };
      viewport.addEventListener("contextmenu", this.viewportContextMenuListener);
    }

    this.callbacks.onReady();
    this.emitView();
    this.pendingStyle = style;
    void this.runApplyLoop();
  }

  detach(): void {
    if (this.applyTimer !== undefined) {
      clearTimeout(this.applyTimer);
      this.applyTimer = undefined;
    }
    this.pendingStyle = undefined;
    this.applyAgain = false;
    this.pmtilesUrls = [];
    const map = this.map;
    const container = this.container;
    if (container && this.keydownListener) {
      container.removeEventListener("keydown", this.keydownListener);
    }
    this.keydownListener = undefined;
    if (container) {
      if (this.previousTabIndex === null || this.previousTabIndex === undefined) container.removeAttribute("tabindex");
      else container.setAttribute("tabindex", this.previousTabIndex);
    }
    this.previousTabIndex = undefined;
    const viewport = map?.getViewport?.();
    if (viewport) {
      if (this.viewportLeaveListener) viewport.removeEventListener("mouseleave", this.viewportLeaveListener);
      if (this.viewportContextMenuListener) viewport.removeEventListener("contextmenu", this.viewportContextMenuListener);
    }
    this.viewportLeaveListener = undefined;
    this.viewportContextMenuListener = undefined;

    this.zoomElement?.remove();
    this.debugElement?.remove();
    this.zoomElement = undefined;
    this.debugElement = undefined;
    this.cursorElement = undefined;
    this.centerElement = undefined;
    this.rotationElement = undefined;
    this.lastCursor = null;

    this.map = undefined;
    this.view = undefined;
    this.geoJson = undefined;
    this.container = undefined;
    this.layersById = new Map();
    if (map) {
      try {
        map.setTarget(undefined);
        map.dispose?.();
      } catch {
        // 忽略卸载阶段 OL 内部错误
      }
    }
  }

  setDebugToolbox(enabled: boolean): void {
    this.debugToolbox = enabled;
    if (!this.container) return;
    if (enabled) {
      if (this.debugElement && !this.debugElement.isConnected) this.container.appendChild(this.debugElement);
      this.updateDebugToolbox();
    } else {
      this.debugElement?.remove();
    }
  }

  setStyle(style: StyleSpecificationWithId): void {
    this.pendingStyle = style;
    this.layersById = indexStyleLayers(style);
    if (this.applyTimer !== undefined) clearTimeout(this.applyTimer);
    // 与 React 版 throttle 200ms 对齐，避免编辑属性时频繁重建图层
    this.applyTimer = setTimeout(() => {
      this.applyTimer = undefined;
      void this.runApplyLoop();
    }, 200);
  }

  private readonly transformPmtilesRequest = (
    url: string,
    resourceType: string,
  ): Promise<Response> | undefined => {
    if (resourceType !== "Source" && resourceType !== "Tiles") return undefined;
    return pmtilesResponseForUrl(url, this.pmtilesUrls);
  };

  private async runApplyLoop(): Promise<void> {
    if (this.applying) {
      this.applyAgain = true;
      return;
    }
    this.applying = true;
    try {
      while (this.map) {
        const style = this.pendingStyle;
        this.pendingStyle = undefined;
        this.applyAgain = false;
        if (!style) break;
        const map = this.map;
        try {
          const rewritten = rewritePmtilesSources(style, "raw");
          this.pmtilesUrls = rewritten.urls;
          map.getLayers().clear();
          if (rewritten.urls.length > 0) {
            await this.modules!.apply(map, rewritten.style, {
              transformRequest: this.transformPmtilesRequest,
            });
          } else {
            await this.modules!.apply(map, rewritten.style);
          }
        } catch (error) {
          this.callbacks.onError(error);
        }
        if (!this.map || this.map !== map) break;
        if (!this.pendingStyle) break;
      }
    } finally {
      this.applying = false;
      if (this.applyAgain && this.pendingStyle) {
        this.applyAgain = false;
        void this.runApplyLoop();
      }
    }
    this.emitView();
  }

  /* ------------------------------ 相机命令 ------------------------------ */

  private animate(options: Record<string, any>): void {
    if (!this.view || !this.modules) return;
    const target: Record<string, any> = {};
    if (options.center !== undefined) {
      const center = normalizeLngLat(options.center);
      if (center) target.center = this.modules.fromLonLat(center);
    }
    if (typeof options.zoom === "number" && Number.isFinite(options.zoom)) target.zoom = options.zoom;
    if (typeof options.bearing === "number" && Number.isFinite(options.bearing)) {
      target.rotation = options.bearing * Math.PI / 180;
    }
    if (options.duration !== undefined) target.duration = options.duration;
    if (typeof options.easing === "function") target.easing = options.easing;
    if (Object.keys(target).length === 0) return;
    if (this.view.animate) this.view.animate(target);
    else {
      if (target.center) this.view.setCenter(target.center);
      if (target.zoom !== undefined) this.view.setZoom(target.zoom);
      if (target.rotation !== undefined) this.view.setRotation(target.rotation);
    }
  }

  flyTo(options: Record<string, any>): void {
    this.animate({ ...options, duration: options.duration ?? 500 });
  }

  easeTo(options: Record<string, any>): void {
    this.animate({ ...options, duration: options.duration ?? 300 });
  }

  jumpTo(options: Record<string, any>): void {
    if (!this.view || !this.modules) return;
    const center = normalizeLngLat(options.center);
    if (center) this.view.setCenter(this.modules.fromLonLat(center));
    if (typeof options.zoom === "number" && Number.isFinite(options.zoom)) this.view.setZoom(options.zoom);
    if (typeof options.bearing === "number" && Number.isFinite(options.bearing)) {
      this.view.setRotation(options.bearing * Math.PI / 180);
    }
    this.emitView();
  }

  fitBounds(bounds: any, options: Record<string, any> = {}): void {
    if (!this.view || !this.modules) return;
    const normalized = normalizeBounds(bounds);
    if (!normalized) return;
    const extent = this.modules.transformExtent(
      [normalized[0][0], normalized[0][1], normalized[1][0], normalized[1][1]],
      "EPSG:4326",
      "EPSG:3857",
    );
    const fitOptions: Record<string, any> = {};
    const padding = paddingToArray(options.padding);
    if (padding) fitOptions.padding = padding;
    if (typeof options.duration === "number") fitOptions.duration = options.duration;
    if (typeof options.maxZoom === "number") fitOptions.maxZoom = options.maxZoom;
    this.view.fit(extent, fitOptions);
    this.emitView();
  }

  zoomIn(options: Record<string, any> = {}): void {
    if (!this.view) return;
    const current = Number(this.view.getZoom() ?? 0);
    this.view.animate({ zoom: current + 1, duration: options.duration ?? 250 });
  }

  zoomOut(options: Record<string, any> = {}): void {
    if (!this.view) return;
    const current = Number(this.view.getZoom() ?? 0);
    this.view.animate({ zoom: current - 1, duration: options.duration ?? 250 });
  }

  setZoom(zoom: number): void {
    if (!this.view || !Number.isFinite(zoom)) return;
    this.view.setZoom(zoom);
    this.emitView();
  }

  setCenter(center: any): void {
    if (!this.view || !this.modules) return;
    const normalized = normalizeLngLat(center);
    if (!normalized) return;
    this.view.setCenter(this.modules.fromLonLat(normalized));
    this.emitView();
  }

  setBearing(bearing: number): void {
    if (!this.view || !Number.isFinite(bearing)) return;
    this.view.setRotation(bearing * Math.PI / 180);
    this.emitView();
  }

  setPitch(_pitch: number): void {
    // OpenLayers View 不支持俯仰角，保持 0；保留方法以满足统一 MapService 接口
  }

  resetNorth(options: Record<string, any> = {}): void {
    if (!this.view) return;
    this.view.animate({ rotation: 0, duration: options.duration ?? 250 });
  }

  stop(): void {
    this.view?.cancelAnimations?.();
    this.emitView();
  }

  resize(): void {
    this.map?.updateSize?.();
    this.emitView();
  }

  /* ------------------------------ 控件（默认 OL 控件 + 文本覆盖层） ------------------------------ */

  addZoomControl(_position: string, label = "Zoom:"): void {
    // React OpenLayers 版使用 OL 默认控件与 .maputnik-ol-zoom 文本，不挂载 MapLibre 控件
    this.zoomLabel = label;
    this.refreshZoomOverlay();
  }

  removeZoomControl(): void {
    // 无 MapLibre 缩放控件可移除
  }

  addNavigationControl(_position: string, _options?: Record<string, any>, zoomLabel = "Zoom:"): void {
    // OL 默认自带 Zoom/Rotate/Attribution 控件，这里只同步缩放文本覆盖层的本地化标签
    this.zoomLabel = zoomLabel;
    this.refreshZoomOverlay();
  }

  removeNavigationControl(): void {
    // 无 MapLibre 导航控件可移除
  }

  /* ------------------------------ 查询与投影 ------------------------------ */

  queryFeatures(geometry?: MapQueryGeometry, options: { layers?: string[] } = {}): MapFeatureInfo[] {
    if (!this.map) return [];
    if (geometry === undefined) return [];
    const layerFilter = Array.isArray(options.layers) && options.layers.length > 0
      ? new Set(options.layers)
      : null;
    const normalized = normalizeQueryGeometry(geometry);
    const results: MapFeatureInfo[] = [];
    const seen = new Set<string>();
    const pushFeature = (feature: any, layer: any) => {
      const info = this.toFeatureInfo(feature, layer);
      if (layerFilter && !layerFilter.has(info.layerId)) return;
      const key = `${info.layerId}:${String(info.id ?? "")}:${JSON.stringify(info.properties ?? {})}`;
      if (seen.has(key)) return;
      seen.add(key);
      results.push(info);
    };

    try {
      if (normalized.type === "point") {
        this.map.forEachFeatureAtPixel(
          normalized.pixel,
          (feature: any, layer: any) => {
            pushFeature(feature, layer);
            return undefined;
          },
          {
            hitTolerance: 0,
            layerFilter: layerFilter
              ? (layer: any) => {
                const ids = layer?.get?.("mapbox-layers");
                return Array.isArray(ids) && ids.some((id: string) => layerFilter.has(id));
              }
              : undefined,
          },
        );
        return results;
      }

      const c1 = this.map.getCoordinateFromPixel(normalized.pixels[0]);
      const c2 = this.map.getCoordinateFromPixel(normalized.pixels[1]);
      if (!c1 || !c2) return [];
      const extent = [
        Math.min(c1[0], c2[0]),
        Math.min(c1[1], c2[1]),
        Math.max(c1[0], c2[0]),
        Math.max(c1[1], c2[1]),
      ];
      for (const layer of this.map.getLayers().getArray()) {
        const ids = layer?.get?.("mapbox-layers");
        if (layerFilter && !(Array.isArray(ids) && ids.some((id: string) => layerFilter.has(id)))) continue;
        const source = layer?.getSource?.();
        if (source && typeof source.forEachFeatureInExtent === "function") {
          source.forEachFeatureInExtent(extent, (feature: any) => {
            pushFeature(feature, layer);
            return false;
          });
        }
      }
    } catch {
      return results;
    }
    return results;
  }

  project(lngLat: any): MapPoint | null {
    if (!this.map || !this.modules) return null;
    const normalized = normalizeLngLat(lngLat);
    if (!normalized) return null;
    const pixel = this.map.getPixelFromCoordinate(this.modules.fromLonLat(normalized));
    if (!pixel) return null;
    return { x: Number(pixel[0]), y: Number(pixel[1]) };
  }

  unproject(point: MapQueryPoint): MapLngLat | null {
    if (!this.map || !this.modules) return null;
    const pixel = normalizePoint(point);
    const coordinate = this.map.getCoordinateFromPixel(pixel);
    if (!coordinate) return null;
    const lngLat = this.modules.toLonLat(coordinate);
    if (!lngLat || lngLat.length < 2) return null;
    return [Number(lngLat[0]), Number(lngLat[1])];
  }

  /* ------------------------------ 内部实现 ------------------------------ */

  private bindMapEvents(map: any): void {
    map.on("click", (event: any) => {
      if (this.map !== map) return;
      const lngLat = this.eventLngLat(event);
      const point = this.eventPoint(event);
      if (lngLat && point) this.callbacks.onFeatureEvent("click", lngLat, point);
    });
    map.on("dblclick", (event: any) => {
      if (this.map !== map) return;
      const lngLat = this.eventLngLat(event);
      const point = this.eventPoint(event);
      if (lngLat && point) this.callbacks.onFeatureEvent("dblclick", lngLat, point);
    });
    map.on("pointermove", (event: any) => {
      if (this.map !== map) return;
      const lngLat = this.eventLngLat(event);
      const point = this.eventPoint(event);
      if (!lngLat || !point) return;
      this.lastCursor = lngLat;
      this.updateDebugToolbox();
      this.callbacks.onPointerMove({ lngLat, point });
    });
    map.on("moveend", () => {
      if (this.map === map) this.emitView();
    });
    // 视图变化过程中同步调试工具箱（中心点/缩放/旋转）
    map.on("postrender", () => {
      if (this.map === map) this.updateDebugToolbox();
    });
  }

  private eventLngLat(event: any): MapLngLat | null {
    if (!event?.coordinate || !this.modules) return null;
    try {
      const lngLat = this.modules.toLonLat(event.coordinate);
      return [Number(lngLat[0]), Number(lngLat[1])];
    } catch {
      return null;
    }
  }

  private eventPoint(event: any): MapPoint | null {
    const pixel = event?.pixel;
    if (!Array.isArray(pixel) || pixel.length < 2) return null;
    return { x: Number(pixel[0]), y: Number(pixel[1]) };
  }

  private emitView(): void {
    if (!this.view || !this.modules) return;
    let zoom = 0;
    let center: MapLngLat = [0, 0];
    let bearing = 0;
    let bounds: MapBounds | null = null;
    try {
      zoom = Number(this.view.getZoom() ?? 0);
      const viewCenter = this.view.getCenter?.();
      if (viewCenter) {
        const lngLat = this.modules.toLonLat(viewCenter);
        center = [Number(lngLat[0]), Number(lngLat[1])];
      }
      bearing = Number(this.view.getRotation?.() ?? 0) * 180 / Math.PI;
      const size = this.map?.getSize?.();
      if (size && size[0] > 0 && size[1] > 0 && typeof this.view.calculateExtent === "function") {
        const extent = this.view.calculateExtent(size);
        const ll = this.modules.transformExtent(extent, "EPSG:3857", "EPSG:4326");
        bounds = [[Number(ll[0]), Number(ll[1])], [Number(ll[2]), Number(ll[3])]];
      }
    } catch {
      // 视图尚未完成布局时忽略
    }
    const snapshot: OpenLayersViewSnapshot = { zoom, center, bearing, pitch: 0, bounds };
    this.callbacks.onViewChange(snapshot);
    this.updateOverlay(snapshot);
  }

  private createOverlayElements(container: HTMLElement): void {
    const doc = container.ownerDocument ?? document;
    const zoomElement = doc.createElement("div");
    zoomElement.className = "maputnik-ol-zoom";
    container.appendChild(zoomElement);
    this.zoomElement = zoomElement;

    const debugElement = doc.createElement("div");
    debugElement.className = "maputnik-ol-debug";
    const cursorRow = doc.createElement("div");
    const cursorLabel = doc.createElement("label");
    cursorLabel.textContent = this.locale["Cursor:"] ?? "cursor: ";
    const cursorValue = doc.createElement("span");
    cursorRow.append(cursorLabel, cursorValue);
    const centerRow = doc.createElement("div");
    const centerLabel = doc.createElement("label");
    centerLabel.textContent = this.locale["Center:"] ?? "center: ";
    const centerValue = doc.createElement("span");
    centerRow.append(centerLabel, centerValue);
    const rotationRow = doc.createElement("div");
    const rotationLabel = doc.createElement("label");
    rotationLabel.textContent = this.locale["Rotation:"] ?? "rotation: ";
    const rotationValue = doc.createElement("span");
    rotationRow.append(rotationLabel, rotationValue);
    debugElement.append(cursorRow, centerRow, rotationRow);
    this.debugElement = debugElement;
    this.cursorElement = cursorValue;
    this.centerElement = centerValue;
    this.rotationElement = rotationValue;
    if (this.debugToolbox) container.appendChild(debugElement);
  }

  /** 本地化 OpenLayers 默认控件（缩放、旋转、版权按钮）的 title 与 aria-label。 */
  private applyControlLocalization(): void {
    const root = (this.map?.getViewport?.() ?? this.container) as HTMLElement | undefined;
    if (!root) return;
    const apply = (selector: string, key: string, fallback: string) => {
      const label = this.locale[key] ?? fallback;
      root.querySelectorAll?.(selector).forEach(el => {
        el.setAttribute("title", label);
        el.setAttribute("aria-label", label);
      });
    };
    apply(".ol-zoom-in", "NavigationControl.ZoomIn", "Zoom in");
    apply(".ol-zoom-out", "NavigationControl.ZoomOut", "Zoom out");
    apply(".ol-rotate-reset", "Reset rotation", "Reset rotation");
    apply(".ol-attribution button", "AttributionControl.ToggleAttribution", "Toggle attribution");
  }

  private refreshZoomOverlay(): void {
    if (!this.zoomElement || !this.view) return;
    const zoom = Number(this.view.getZoom?.() ?? 0);
    this.zoomElement.textContent = formatMapLabelValue(this.zoomLabel, zoom.toFixed(2));
  }

  private updateOverlay(snapshot: OpenLayersViewSnapshot): void {
    if (this.zoomElement) {
      this.zoomElement.textContent = formatMapLabelValue(this.zoomLabel, snapshot.zoom.toFixed(2));
    }
    this.updateDebugToolbox();
  }

  private updateDebugToolbox(): void {
    if (!this.debugElement || !this.debugToolbox) return;
    if (this.cursorElement) {
      this.cursorElement.textContent = this.lastCursor
        ? formatCoords([Number(this.lastCursor[0].toFixed(2)), Number(this.lastCursor[1].toFixed(2))])
        : "";
    }
    if (this.centerElement && this.modules && this.view?.getCenter?.()) {
      try {
        const center = this.modules.toLonLat(this.view.getCenter());
        this.centerElement.textContent = formatCoords([Number(center[0].toFixed(2)), Number(center[1].toFixed(2))]);
      } catch {
        this.centerElement.textContent = "";
      }
    }
    if (this.rotationElement) {
      const rotation = Number(this.view?.getRotation?.() ?? 0);
      this.rotationElement.textContent = rotation.toFixed(2);
    }
  }

  private toFeatureInfo(feature: any, olLayer: any): MapFeatureInfo {
    const rawProperties = typeof feature?.getProperties === "function" ? feature.getProperties() : {};
    const mapboxLayer = rawProperties["mapbox-layer"];
    let layerId = "";
    let layerMeta: any;
    if (typeof mapboxLayer === "string") {
      layerId = mapboxLayer;
    } else if (Array.isArray(mapboxLayer) && mapboxLayer.length > 0) {
      const last = mapboxLayer[mapboxLayer.length - 1];
      if (typeof last === "string") layerId = last;
      else if (last && typeof last === "object") {
        layerId = String(last.id ?? "");
        layerMeta = last;
      }
    } else if (mapboxLayer && typeof mapboxLayer === "object") {
      layerId = String(mapboxLayer.id ?? "");
      layerMeta = mapboxLayer;
    }
    if (!layerId) {
      const ids = olLayer?.get?.("mapbox-layers");
      if (Array.isArray(ids) && ids.length > 0) layerId = String(ids[ids.length - 1]);
    }
    const styleLayer = this.layersById.get(layerId) ?? layerMeta ?? {};
    const properties: Record<string, any> = {};
    for (const [key, value] of Object.entries(rawProperties)) {
      if (key === "geometry" || key === "mapbox-layer") continue;
      Object.defineProperty(properties, key, { value, enumerable: true, writable: true, configurable: true });
    }
    let geometry: unknown = null;
    try {
      const geom = typeof feature?.getGeometry === "function" ? feature.getGeometry() : null;
      if (geom) {
        geometry = this.geoJson?.writeGeometryObject
          ? this.geoJson.writeGeometryObject(geom)
          : { type: geom.getType?.() };
      }
    } catch {
      geometry = null;
    }
    return {
      id: typeof feature?.getId === "function" ? feature.getId() : properties.id,
      layerId,
      layerType: styleLayer.type,
      source: styleLayer.source ?? olLayer?.get?.("mapbox-source") ?? "",
      sourceLayer: styleLayer["source-layer"],
      properties,
      geometry,
    };
  }
}

function indexStyleLayers(style: StyleSpecificationWithId): Map<string, any> {
  const map = new Map<string, any>();
  const layers = Array.isArray((style as any)?.layers) ? (style as any).layers : [];
  for (const layer of layers) {
    if (layer && typeof layer.id === "string") map.set(layer.id, layer);
  }
  return map;
}
