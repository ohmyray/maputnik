import { describe, expect, it, vi } from "vitest";
import { handleOpenLayersKeyboardShortcut } from "./openlayers-keyboard";

function createHarness(zoom = 12, rotation = 0) {
  const view = {
    getZoom: () => zoom,
    getRotation: () => rotation,
    getCenter: () => [0, 0],
    animate: vi.fn(),
    cancelAnimations: vi.fn(),
  };
  const map = {
    getPixelFromCoordinate: vi.fn(() => [100, 100]),
    getCoordinateFromPixel: vi.fn(([x, y]: number[]) => [x, y]),
  };
  return { view, map };
}

describe("OpenLayers 键盘快捷键", () => {
  it("+ / = / Shift+ + 放大，- / Shift+- 缩小，步长与 MapLibre 一致", () => {
    const { view, map } = createHarness(12);
    expect(handleOpenLayersKeyboardShortcut({ key: "+" }, map, view)).toBe(true);
    expect(view.animate).toHaveBeenLastCalledWith({ zoom: 13, duration: 300 });
    expect(handleOpenLayersKeyboardShortcut({ key: "=" }, map, view)).toBe(true);
    expect(view.animate).toHaveBeenLastCalledWith({ zoom: 13, duration: 300 });
    expect(handleOpenLayersKeyboardShortcut({ key: "+", shiftKey: true }, map, view)).toBe(true);
    expect(view.animate).toHaveBeenLastCalledWith({ zoom: 14, duration: 300 });
    expect(handleOpenLayersKeyboardShortcut({ key: "-" }, map, view)).toBe(true);
    expect(view.animate).toHaveBeenLastCalledWith({ zoom: 11, duration: 300 });
    expect(handleOpenLayersKeyboardShortcut({ key: "_", shiftKey: true }, map, view)).toBe(true);
    expect(view.animate).toHaveBeenLastCalledWith({ zoom: 10, duration: 300 });
    expect(view.cancelAnimations).toHaveBeenCalledTimes(5);
  });

  it("方向键按 100px 平移并映射为对应的屏幕像素方向", () => {
    const { view, map } = createHarness();
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowUp" }, map, view)).toBe(true);
    expect(map.getCoordinateFromPixel).toHaveBeenLastCalledWith([100, 0]);
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowDown" }, map, view)).toBe(true);
    expect(map.getCoordinateFromPixel).toHaveBeenLastCalledWith([100, 200]);
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowLeft" }, map, view)).toBe(true);
    expect(map.getCoordinateFromPixel).toHaveBeenLastCalledWith([0, 100]);
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowRight" }, map, view)).toBe(true);
    expect(map.getCoordinateFromPixel).toHaveBeenLastCalledWith([200, 100]);
    expect(view.animate).toHaveBeenLastCalledWith({ center: [200, 100], duration: 300 });
  });

  it("Shift+左右方向键按 15° 旋转，不支持的 pitch 与修饰键返回 false", () => {
    const { view, map } = createHarness(12, 0);
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowRight", shiftKey: true }, map, view)).toBe(true);
    expect(view.animate).toHaveBeenLastCalledWith({ rotation: Math.PI / 12, duration: 300 });
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowLeft", shiftKey: true }, map, view)).toBe(true);
    expect(view.animate).toHaveBeenLastCalledWith({ rotation: -Math.PI / 12, duration: 300 });
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowUp", shiftKey: true }, map, view)).toBe(false);
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowDown", shiftKey: true }, map, view)).toBe(false);
    expect(handleOpenLayersKeyboardShortcut({ key: "+", ctrlKey: true }, map, view)).toBe(false);
    expect(handleOpenLayersKeyboardShortcut({ key: "Enter" }, map, view)).toBe(false);
  });

  it("地图未就绪或缺少中心投影时安全返回 false", () => {
    const view = { getZoom: () => NaN, animate: vi.fn() };
    expect(handleOpenLayersKeyboardShortcut({ key: "+" }, {}, view)).toBe(false);
    const view2 = { getCenter: () => null, animate: vi.fn() };
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowUp" }, {}, view2)).toBe(false);
    const view3 = { getCenter: () => [0, 0], animate: vi.fn() };
    expect(handleOpenLayersKeyboardShortcut({ key: "ArrowUp" }, { getPixelFromCoordinate: () => null }, view3)).toBe(false);
  });
});
