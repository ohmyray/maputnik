import type { IControl, Map } from "maplibre-gl";

/**
 * 自定义缩放控件（对应 React 版 src/libs/zoomcontrol.ts）：
 * 显示 “Zoom: xx.xx” 文本并随地图渲染实时更新。
 */
export class ZoomControl implements IControl {
  private map: Map | undefined;
  private container: HTMLDivElement | undefined;
  private textEl: HTMLSpanElement | null = null;
  private label: string;
  private onRender = () => this.updateZoomLevel();

  constructor(label = "Zoom:") {
    this.label = label;
  }

  onAdd(map: Map): HTMLElement {
    this.map = map;
    this.container = document.createElement("div");
    this.container.className = "maplibregl-ctrl maplibregl-ctrl-group maplibregl-ctrl-zoom";
    this.container.setAttribute("data-wd-key", "maplibre:ctrl-zoom");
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
    this.container.textContent = "";
    this.container.appendChild(document.createTextNode(`${label} `));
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
