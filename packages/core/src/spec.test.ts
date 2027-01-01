import { describe, expect, it } from "vitest";
import {
  getFieldSpec,
  getGroupName,
  getLayerEditorGroups,
  getLayoutGroupsForType,
  getPropertyValue,
  styleSpec,
  updateRootSpec,
} from "./spec";

describe("spec 推导逻辑", () => {
  it("getGroupName 判断 paint / layout", () => {
    expect(getGroupName(styleSpec, "fill", "fill-color")).toBe("paint");
    expect(getGroupName(styleSpec, "fill", "visibility")).toBe("layout");
  });

  it("getFieldSpec 读取属性定义，图标与字体属性使用 $root 动态枚举", () => {
    expect(getFieldSpec(styleSpec, "fill", "fill-color").type).toBe("color");
    expect(getFieldSpec(styleSpec, "fill", "fill-opacity").default).toBe(1);

    const iconSpec = getFieldSpec(
      updateRootSpec(styleSpec, "sprite", ["airport", "restaurant"]),
      "symbol",
      "icon-image",
    );
    expect(iconSpec.values).toEqual(["airport", "restaurant"]);

    const fontSpec = getFieldSpec(
      updateRootSpec(styleSpec, "glyphs", ["Open Sans Regular"]),
      "symbol",
      "text-font",
    );
    expect(fontSpec.values).toEqual(["Open Sans Regular"]);
  });

  it("getPropertyValue 返回当前值与分组", () => {
    const layer = { id: "f", type: "fill", paint: { "fill-color": "#fff" }, layout: { visibility: "none" } };
    expect(getPropertyValue(layer, "fill-color")).toEqual({ value: "#fff", group: "paint" });
    expect(getPropertyValue(layer, "visibility")).toEqual({ value: "none", group: "layout" });
    expect(getPropertyValue(layer, "fill-opacity")).toEqual({ value: undefined, group: "paint" });
  });

  it("getLayerEditorGroups 按图层类型生成分组", () => {
    const fillGroups = getLayerEditorGroups("fill");
    expect(fillGroups.map(g => g.id)).toEqual(["layer", "filter", "Paint_properties", "Layout_properties", "jsoneditor"]);
    expect(fillGroups[2].fields).toContain("fill-color");

    const symbolGroups = getLayerEditorGroups("symbol");
    expect(symbolGroups.map(g => g.id)).toEqual([
      "layer",
      "filter",
      "General_layout_properties",
      "Text_layout_properties",
      "Icon_layout_properties",
      "Text_paint_properties",
      "Icon_paint_properties",
      "jsoneditor",
    ]);
    expect(symbolGroups[2].fields!.every(f => f.startsWith("symbol-") || f === "visibility")).toBe(true);
    expect(symbolGroups[2].fields).toContain("visibility");
    expect(symbolGroups[3].fields!.every(f => f.startsWith("text-"))).toBe(true);

    expect(getLayerEditorGroups("unknown-type").map(g => g.id)).toEqual(["layer", "filter", "jsoneditor"]);
    // background 的 layout 分组里只有 visibility，同样会生成 Layout_properties
    expect(getLayoutGroupsForType("background").map(g => g.id)).toEqual(["Paint_properties", "Layout_properties"]);
  });
});