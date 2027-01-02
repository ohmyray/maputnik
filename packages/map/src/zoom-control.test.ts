// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { ZoomControl, formatMapLabelValue } from "./zoom-control";

function zoomMap(zoom = 13.456) {
  return {
    on: vi.fn(),
    off: vi.fn(),
    getZoom: () => zoom,
  };
}

describe("ZoomControl 本地化文本", () => {
  it("中文全角冒号标签紧贴数值，默认英文标签保留 Zoom: xx.xx 格式", () => {
    expect(formatMapLabelValue("缩放：", "13.00")).toBe("缩放：13.00");
    expect(formatMapLabelValue("Zoom:", "13.00")).toBe("Zoom: 13.00");
    const control = new ZoomControl("缩放：");
    const el = control.onAdd(zoomMap());
    expect(el.textContent).toBe("缩放：13.46");
    expect((el as HTMLElement).style.gap).toBe("0px");
    control.setLabel("Zoom:");
    expect(el.textContent).toBe("Zoom: 13.46");
    expect((el as HTMLElement).style.gap).toBe("");
  });

  it("支持 Mapbox 前缀并随缩放更新", () => {
    const map = zoomMap(4);
    const control = new ZoomControl("缩放：", "mapboxgl");
    const el = control.onAdd(map);
    expect(el.className).toBe("mapboxgl-ctrl mapboxgl-ctrl-group mapboxgl-ctrl-zoom");
    expect(el.textContent).toBe("缩放：4.00");
  });
});
