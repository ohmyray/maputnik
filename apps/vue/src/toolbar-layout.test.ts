import { describe, expect, it } from "vitest";
import { calculateVisibleToolbarCount } from "./toolbar-layout";

describe("calculateVisibleToolbarCount", () => {
  const widths = [50, 60, 70, 80, 90];

  it("全部放得下时返回全部条目", () => {
    expect(calculateVisibleToolbarCount(widths, 400, 44)).toBe(5);
  });

  it("空间不足时预留菜单按钮宽度并按优先级截断", () => {
    // 可用 200 - 菜单 44 = 156：50 + 60 = 110 放得下，+70 = 180 超出
    expect(calculateVisibleToolbarCount(widths, 200, 44)).toBe(2);
    // 可用 160 - 44 = 116：50 + 60 = 110
    expect(calculateVisibleToolbarCount(widths, 160, 44)).toBe(2);
    // 可用 120 - 44 = 76：只放得下第一个
    expect(calculateVisibleToolbarCount(widths, 120, 44)).toBe(1);
    // 可用 50 - 44 = 6：一个也放不下，只剩溢出菜单
    expect(calculateVisibleToolbarCount(widths, 50, 44)).toBe(0);
  });

  it("未完成测量（宽度为 0）或没有条目时默认全部可见", () => {
    expect(calculateVisibleToolbarCount([], 400, 44)).toBe(0);
    expect(calculateVisibleToolbarCount([0, 0, 0], 0, 44)).toBe(3);
    expect(calculateVisibleToolbarCount([0, 0, 0], 100, 44)).toBe(3);
    expect(calculateVisibleToolbarCount(widths, 0, 44)).toBe(widths.length);
  });
});