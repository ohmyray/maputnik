/**
 * OpenLayers 2D 地图的键盘快捷键处理（对齐 MapLibre KeyboardHandler 的步长与方向）：
 * `+`/`=` 放大 1 级、`Shift`+`+` 放大 2 级，`-` 缩小 1 级、`Shift`+`-` 缩小 2 级，
 * 方向键按 100px 平移，`Shift`+左右方向键按 15° 旋转（2D 渲染器没有 pitch）。
 */
export interface OpenLayersKeyboardEventLike {
  key: string;
  code?: string;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

export interface OpenLayersKeyboardViewLike {
  getZoom?: () => number;
  getCenter?: () => unknown;
  getRotation?: () => number;
  animate?: (options: Record<string, unknown>) => void;
  cancelAnimations?: () => void;
}

export interface OpenLayersKeyboardMapLike {
  getPixelFromCoordinate?: (coordinate: unknown) => number[] | null | undefined;
  getCoordinateFromPixel?: (pixel: number[]) => unknown;
}

const PAN_STEP_PX = 100;
const BEARING_STEP_DEG = 15;
const ANIMATION_DURATION_MS = 300;

/**
 * 应用一次键盘快捷键；返回 true 表示已处理（调用方应 preventDefault）。
 * 不修改样式与 DOM，仅驱动 OL View 的缩放/中心/旋转动画，便于单测。
 */
export function handleOpenLayersKeyboardShortcut(
  event: OpenLayersKeyboardEventLike,
  map: OpenLayersKeyboardMapLike,
  view: OpenLayersKeyboardViewLike,
): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey) return false;
  const key = event.key;
  const plusKey = key === "+" || key === "=" || event.code === "NumpadAdd";
  const minusKey = key === "-" || key === "_" || event.code === "NumpadSubtract";

  if (plusKey || minusKey) {
    const zoom = Number(view.getZoom?.() ?? 0);
    if (!Number.isFinite(zoom)) return false;
    const step = (plusKey ? 1 : -1) * (event.shiftKey ? 2 : 1);
    view.cancelAnimations?.();
    view.animate?.({ zoom: zoom + step, duration: ANIMATION_DURATION_MS });
    return true;
  }

  if (event.shiftKey && (key === "ArrowLeft" || key === "ArrowRight")) {
    const rotation = Number(view.getRotation?.() ?? 0);
    if (!Number.isFinite(rotation)) return false;
    const delta = (key === "ArrowRight" ? 1 : -1) * BEARING_STEP_DEG * Math.PI / 180;
    view.cancelAnimations?.();
    view.animate?.({ rotation: rotation + delta, duration: ANIMATION_DURATION_MS });
    return true;
  }

  if (!event.shiftKey && (key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight")) {
    const center = view.getCenter?.();
    if (center === undefined || center === null) return false;
    const pixel = map.getPixelFromCoordinate?.(center);
    if (!Array.isArray(pixel) || pixel.length < 2) return false;
    const dx = key === "ArrowRight" ? PAN_STEP_PX : key === "ArrowLeft" ? -PAN_STEP_PX : 0;
    const dy = key === "ArrowDown" ? PAN_STEP_PX : key === "ArrowUp" ? -PAN_STEP_PX : 0;
    const nextCenter = map.getCoordinateFromPixel?.([Number(pixel[0]) + dx, Number(pixel[1]) + dy]);
    if (nextCenter === undefined || nextCenter === null) return false;
    view.cancelAnimations?.();
    view.animate?.({ center: nextCenter, duration: ANIMATION_DURATION_MS });
    return true;
  }

  return false;
}
