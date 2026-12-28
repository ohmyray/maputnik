import { describe, expect, it } from "vitest";
import { validateStyle } from "@maputnik/core";
import { createBlankStyle, createDemoStyle } from "./demo-style";

describe("demo-style", () => {
  it("演示样式通过 MapLibre 样式规范校验且没有校验错误", () => {
    const style = createDemoStyle();
    expect(style.version).toBe(8);
    expect(style.layers).toHaveLength(6);
    const { errors, validationErrors } = validateStyle(style);
    expect(errors).toEqual([]);
    expect(validationErrors).toEqual([]);
  });

  it("演示样式覆盖字面量、zoom 函数、表达式与过滤器等编辑场景", () => {
    const style = createDemoStyle();
    const byId = Object.fromEntries(style.layers.map(layer => [layer.id, layer]));
    expect((byId["parks"] as any).paint["fill-opacity"]).toEqual({ stops: [[10, 0.55], [14, 0.85]] });
    expect(Array.isArray((byId["roads"] as any).paint["line-width"])).toBe(true);
    expect((byId["roads-casing"] as any).filter).toEqual([
      "all",
      ["==", "kind", "road"],
      ["in", "class", "primary", "secondary"],
    ]);
    expect((byId["pois"] as any).filter).toEqual(["==", "kind", "poi"]);
  });

  it("空白样式合法且可被再次 load（每次返回独立副本）", () => {
    const a = createDemoStyle();
    const b = createDemoStyle();
    expect(a).not.toBe(b);
    a.layers.pop();
    expect(b.layers).toHaveLength(6);
    expect(validateStyle(createBlankStyle()).errors).toEqual([]);
  });
});