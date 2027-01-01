/**
 * 地图要素弹窗的屏幕定位计算（纯逻辑，便于单元测试）。
 *
 * 默认显示在点击/悬停点右下侧（留 12px 间隙）；靠近右/下边缘时翻转到另一侧，
 * 仍放不下时钳制在地图容器内，避免弹窗被裁出视野。
 */
export const MAP_POPUP_MARGIN = 4;
export const MAP_POPUP_GAP = 12;

export interface PopupAnchorPoint {
  x: number;
  y: number;
}

export interface PopupSize {
  width: number;
  height: number;
}

export interface PopupViewportSize {
  width: number;
  height: number;
}

export interface PopupPosition {
  left: number;
  top: number;
}

function placeAxis(anchor: number, popup: number, viewport: number): number {
  let position = anchor + MAP_POPUP_GAP;
  if (viewport <= 0) return Math.max(MAP_POPUP_MARGIN, position);
  const max = Math.max(MAP_POPUP_MARGIN, viewport - MAP_POPUP_MARGIN - popup);
  if (popup > 0 && position > max) {
    const flipped = anchor - MAP_POPUP_GAP - popup;
    position = flipped >= MAP_POPUP_MARGIN ? flipped : max;
  }
  return Math.min(Math.max(MAP_POPUP_MARGIN, position), max);
}

export function positionMapPopup(
  anchor: PopupAnchorPoint,
  popup: PopupSize,
  viewport: PopupViewportSize,
): PopupPosition {
  return {
    left: placeAxis(anchor.x, popup.width, viewport.width),
    top: placeAxis(anchor.y, popup.height, viewport.height),
  };
}
