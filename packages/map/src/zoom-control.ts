import type { IControl } from "maplibre-gl";

export type ZoomControlEngine = "maplibregl" | "mapboxgl";

type ZoomControlMap = {
  on(type: "render", listener: () => void): unknown;
  off(type: "render", listener: () => void): unknown;
  getZoom(): number;
};

/** 拼接“标签 + 数值”控件文本：中文全角冒号后不留空格，英文默认标签保留 `Zoom: 13.00` 格式。 */
export function formatMapLabelValue(label: string, value: string): string {
  return label.endsWith("：") ? `${label}${value}` : `${label} ${value}`;
}

/**
 * 自定义缩放控件（对应 React 版 src/libs/zoomcontrol.ts）：
 * 显示 “Zoom: xx.xx” 文本并随地图渲染实时更新。
 * 支持 MapLibre GL 与 Mapbox GL 两套控件样式前缀。
 */
export class ZoomControl implements IControl {
  private map: ZoomControlMap | undefined;
  private container: HTMLDivElement | undefined;
  private textEl: HTMLSpanElement | null = null;
  private label: string;
  private engine: ZoomControlEngine;
  private onRender = () => this.updateZoomLevel();

  constructor(label = "Zoom:", engine: ZoomControlEngine = "maplibregl") {
    this.label = label;
    this.engine = engine;
  }

  onAdd(map: ZoomControlMap): HTMLElement {
    this.map = map;
    this.container = document.createElement("div");
    this.container.className = `${this.engine}-ctrl ${this.engine}-ctrl-group ${this.engine}-ctrl-zoom`;
    this.container.setAttribute(
      "data-wd-key",
      this.engine === "mapboxgl" ? "mapboxgl:ctrl-zoom" : "maplibre:ctrl-zoom",
    );
    this.setLabel(this.label);
    map.on("render", this.onRender);
    return this.container;
  }

  updateZoomLevel(): void {
    if (this.textEl && this.map) {
      this.textEl.textContent = this.map.getZoom().toFixed(2);
    }
  }

  setLabel(label: string): void {
    this.label = label;
    if (!this.container) return;
    // 中文全角冒号自带字面间距，清掉 flex gap，避免渲染成“缩放： 13.00”
    this.container.style.gap = label.endsWith("：") ? "0px" : "";
    this.container.textContent = "";
    this.container.appendChild(document.createTextNode(this.label.endsWith("：") ? this.label : `${this.label} `));
    this.textEl = document.createElement("span");
    this.container.appendChild(this.textEl);
    this.updateZoomLevel();
  }

  onRemove(): void {
    if (this.map) {
      this.map.off("render", this.onRender);
    }
    this.container?.parentNode?.removeChild(this.container);
    this.map = undefined;
  }
}