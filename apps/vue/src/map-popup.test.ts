import { describe, expect, it } from "vitest";
import {
  MAP_POPUP_GAP,
  MAP_POPUP_MARGIN,
  positionMapPopup,
} from "./map-popup";

describe("positionMapPopup", () => {
  it("默认显示在锚点右下侧并保留 12px 间隙", () => {
    expect(positionMapPopup(
      { x: 100, y: 80 },
      { width: 160, height: 60 },
      { width: 600, height: 400 },
    )).toEqual({ left: 100 + MAP_POPUP_GAP, top: 80 + MAP_POPUP_GAP });
  });

  it("靠近右/下边缘时翻转到锚点左侧/上方，保持在容器内", () => {
    expect(positionMapPopup(
      { x: 660, y: 450 },
      { width: 160, height: 60 },
      { width: 700, height: 500 },
    )).toEqual({ left: 660 - MAP_POPUP_GAP - 160, top: 450 - MAP_POPUP_GAP - 60 });
  });

  it("翻转后仍越界或空间不足时钳制到容器边距内", () => {
    // 弹窗比容器可视宽度还宽时贴左边距；高度同理
    expect(positionMapPopup(
      { x: 90, y: 90 },
      { width: 200, height: 216 },
      { width: 180, height: 200 },
    )).toEqual({ left: MAP_POPUP_MARGIN, top: MAP_POPUP_MARGIN });
    // 居中偏右、翻转会出左边界时改为右对齐钳制
    expect(positionMapPopup(
      { x: 170, y: 40 },
      { width: 160, height: 60 },
      { width: 340, height: 300 },
    )).toEqual({ left: 340 - MAP_POPUP_MARGIN - 160, top: 40 + MAP_POPUP_GAP });
  });

  it("锚点越出左/上边界时钳制到最小边距，容器尺寸未知时保留默认偏移", () => {
    expect(positionMapPopup(
      { x: -20, y: -10 },
      { width: 160, height: 60 },
      { width: 600, height: 400 },
    )).toEqual({ left: MAP_POPUP_MARGIN, top: MAP_POPUP_MARGIN });
    expect(positionMapPopup(
      { x: 30, y: 40 },
      { width: 0, height: 0 },
      { width: 0, height: 0 },
    )).toEqual({ left: 30 + MAP_POPUP_GAP, top: 40 + MAP_POPUP_GAP });
  });
});
