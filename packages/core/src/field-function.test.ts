import { describe, expect, it } from "vitest";
import {
  addStop,
  canUndoExpression,
  changeDataFunctionType,
  changeDataProperty,
  changeFunctionBase,
  deleteExpression,
  deleteStop,
  getDataFunctionTypes,
  getDataType,
  getFieldFunctionType,
  getZoomFunctionTypes,
  isDataField,
  isZoomField,
  makeDataFunction,
  makeElevationFunction,
  makeExpression,
  makeZoomFunction,
  normalizeDataFunction,
  setDataStop,
  setZoomStop,
  undoExpression,
} from "./field-function";
import type { DataFunctionValue, FieldSpec, ZoomFunctionValue } from "./types";

const colorSpec: FieldSpec = {
  type: "color",
  default: "#000000",
  expression: { interpolated: true, parameters: ["zoom", "feature"] },
  "property-type": "data-driven",
};

const numberSpec: FieldSpec = {
  type: "number",
  default: 1,
  minimum: 0,
  expression: { interpolated: true, parameters: ["zoom", "feature"] },
  "property-type": "data-driven",
};

const enumSpec: FieldSpec = {
  type: "enum",
  default: "a",
  values: ["a", "b"],
  expression: { interpolated: false, parameters: ["zoom", "feature"] },
  "property-type": "data-driven",
};

const discreteNumberSpec: FieldSpec = {
  type: "number",
  default: 2,
  expression: { interpolated: false, parameters: ["zoom", "feature"] },
  "property-type": "data-driven",
};

describe("getDataType 形态判断", () => {
  it("字面量、数组与特殊类型判定为 value", () => {
    expect(getDataType(undefined, colorSpec)).toBe("value");
    expect(getDataType("#fff", colorSpec)).toBe("value");
    expect(getDataType(["Open Sans Regular"], { type: "array" })).toBe("value");
    expect(getDataType(["#fff", "#000"], { type: "colorArray" })).toBe("value");
    expect(getDataType([1, 2], { type: "padding" })).toBe("value");
    expect(getDataType(["top", [0, 1]], { type: "variableAnchorOffsetCollection" })).toBe("value");
    // 数组类属性的表达式必须先于数组字面量识别，否则会退回字面量输入
    expect(getDataType(["literal", 335], { type: "numberArray" })).toBe("expression");
    expect(getDataType(["literal", "#000000"], { type: "colorArray" })).toBe("expression");
    expect(getDataType(["literal", ["center"]], { type: "array" })).toBe("expression");
    expect(getDataType(["literal", ["center", [0, 0]]], { type: "variableAnchorOffsetCollection" })).toBe("expression");
    expect(getDataType({ stops: [[6, "#000"], [10, "#fff"]] }, { type: "colorArray" })).toBe("zoom_function");
  });

  it("zoom 函数 / 数据函数 / 表达式", () => {
    expect(getDataType({ stops: [[6, "#000"], [10, "#fff"]] }, colorSpec)).toBe("zoom_function");
    expect(getDataType({ type: "identity", property: "class" }, colorSpec)).toBe("data_function");
    expect(getDataType({
      type: "categorical",
      property: "class",
      stops: [[{ zoom: 0, value: "a" }, "#000"], [{ zoom: 0, value: "b" }, "#fff"]],
    }, colorSpec)).toBe("data_function");
    expect(getDataType(["interpolate", ["linear"], ["zoom"], 0, "#000", 10, "#fff"], colorSpec)).toBe("expression");
  });

  it("isZoomField / isDataField 边界", () => {
    expect(isZoomField(null)).toBe(false);
    expect(isZoomField({ stops: [[6, 1]] })).toBe(false);
    expect(isZoomField({ stops: [[6, 1], [10, 2]] })).toBe(true);
    expect(isDataField({ type: "identity", property: "x" })).toBe(true);
    expect(isDataField({ property: "x", stops: [[6, 1], [10, 2]] })).toBe(false);
  });
});

describe("函数类型枚举", () => {
  it("getFieldFunctionType", () => {
    // interpolated 优先于类型判断
    expect(getFieldFunctionType(colorSpec)).toBe("exponential");
    expect(getFieldFunctionType(numberSpec)).toBe("exponential");
    expect(getFieldFunctionType(discreteNumberSpec)).toBe("interval");
    expect(getFieldFunctionType(enumSpec)).toBe("categorical");
  });

  it("getDataFunctionTypes / getZoomFunctionTypes", () => {
    expect(getDataFunctionTypes(colorSpec)).toEqual(["interpolate", "categorical", "interval", "exponential", "identity"]);
    expect(getDataFunctionTypes(enumSpec)).toEqual(["categorical", "interval", "identity"]);
    expect(getZoomFunctionTypes(colorSpec)).toEqual(["interpolate", "categorical", "interval", "exponential", "identity"]);
    expect(getZoomFunctionTypes({ ...colorSpec, "property-type": "data-constant" })).toEqual(["interpolate"]);
  });
});

describe("在字面量 / 函数 / 表达式之间转换", () => {
  it("makeZoomFunction 从字面量生成两端停靠点", () => {
    expect(makeZoomFunction("#fff", colorSpec)).toEqual({ stops: [[6, "#fff"], [10, "#fff"]] });
    expect(makeZoomFunction(undefined, numberSpec)).toEqual({ stops: [[6, 1], [10, 1]] });
    // falsy 字面量（0 / false / 空串）不能被规范默认值吞掉
    expect(makeZoomFunction(0, numberSpec)).toEqual({ stops: [[6, 0], [10, 0]] });
    expect(makeZoomFunction(false, { ...numberSpec, type: "boolean", default: true })).toEqual({
      stops: [[6, false], [10, false]],
    });
    expect(makeDataFunction(0, numberSpec)).toMatchObject({
      stops: [
        [{ zoom: 6, value: 0 }, 0],
        [{ zoom: 10, value: 0 }, 0],
      ],
    });
  });

  it("函数互转保留输出值为 0 / false / 空串的停靠点", () => {
    const data: DataFunctionValue = {
      type: "interval",
      property: "rank",
      stops: [
        [{ zoom: 4, value: 0 }, 0],
        [{ zoom: 8, value: 1 }, 0.5],
      ],
    };
    expect(makeZoomFunction(data, numberSpec)).toEqual({ stops: [[4, 0], [8, 0.5]] });

    const zoom: ZoomFunctionValue = { stops: [[4, 0], [8, 0.5]] };
    expect(makeDataFunction(zoom, numberSpec).stops).toEqual([
      [{ zoom: 4, value: 0 }, 0],
      [{ zoom: 8, value: 0 }, 0.5],
    ]);

    const boolSpec: FieldSpec = {
      type: "boolean",
      default: true,
      expression: { interpolated: false, parameters: ["zoom", "feature"] },
      "property-type": "data-driven",
    };
    expect(makeZoomFunction(false, boolSpec)).toEqual({ stops: [[6, false], [10, false]] });
    expect(makeDataFunction(false, boolSpec).stops).toEqual([
      [{ zoom: 6, value: "" }, false],
      [{ zoom: 10, value: "" }, false],
    ]);
  });

  it("makeZoomFunction 从数据函数转换并保留 base", () => {
    const data: DataFunctionValue = {
      type: "categorical",
      property: "class",
      base: 1.4,
      stops: [
        [{ zoom: 4, value: "a" }, "#111"],
        [{ zoom: 8, value: "b" }, "#222"],
      ],
    };
    expect(makeZoomFunction(data, colorSpec)).toEqual({
      base: 1.4,
      stops: [[4, "#111"], [8, "#222"]],
    });
  });

  it("makeDataFunction 从字面量 / zoom 函数生成数据函数", () => {
    const fromLiteral = makeDataFunction(3, discreteNumberSpec);
    expect(fromLiteral).toEqual({
      property: "",
      type: "interval",
      stops: [
        [{ zoom: 6, value: 0 }, 3],
        [{ zoom: 10, value: 0 }, 3],
      ],
    });

    const fromZoom = makeZoomFunction(2, numberSpec);
    const back = makeDataFunction(fromZoom, numberSpec);
    expect(back.type).toBe("exponential");
    expect(back.stops).toEqual([
      [{ zoom: 6, value: 0 }, 2],
      [{ zoom: 10, value: 0 }, 2],
    ]);

    // 指定目标类型时使用该类型（缩放函数下拉切换与规范默认类型不同）
    const categorical = makeDataFunction(fromZoom, numberSpec, "categorical");
    expect(categorical.type).toBe("categorical");
    expect(categorical.stops).toEqual([
      [{ zoom: 6, value: "" }, 2],
      [{ zoom: 10, value: "" }, 2],
    ]);
    expect(makeDataFunction(fromZoom, numberSpec, "identity")).toEqual({ type: "identity", property: "" });
    expect(makeDataFunction({ type: "identity", property: "kind" }, numberSpec, "identity")).toEqual({
      type: "identity",
      property: "kind",
    });
  });

  it("makeExpression / undoExpression / deleteExpression", () => {
    expect(makeExpression("#fff", colorSpec)).toEqual(["literal", "#fff"]);
    expect(makeExpression(undefined, numberSpec)).toEqual(["literal", 1]);
    // 无默认值属性转表达式时生成类型安全、可通过样式规范校验的 literal 占位
    expect(makeExpression(undefined, { type: "number" })).toEqual(["literal", 0]);
    expect(makeExpression(undefined, { type: "color" })).toEqual(["literal", "#000000"]);
    expect(makeExpression(undefined, { type: "resolvedImage" })).toEqual(["literal", ""]);
    expect(makeExpression(undefined, { type: "enum", values: ["never", "always"] })).toEqual(["literal", "never"]);
    expect(makeExpression(undefined, { type: "array", values: ["center", "left"] })).toEqual(["literal", ["center"]]);
    expect(makeExpression(undefined, { type: "array" })).toEqual(["literal", [1, 1]]);
    expect(makeExpression(undefined, { type: "variableAnchorOffsetCollection" })).toEqual([
      "literal",
      ["center", [0, 0]],
    ]);
    expect(makeExpression({ type: "identity", property: "class" }, colorSpec)).toEqual(["get", "class"]);
    expect(makeExpression({ stops: [[6, 1], [10, 3]] }, numberSpec)).toEqual(
      ["interpolate", ["linear"], ["zoom"], 6, 1, 10, 3],
    );

    expect(undoExpression(["get", "class"])).toEqual({ type: "identity", property: "class" });
    expect(undoExpression(["literal", 5])).toBe(5);
    expect(undoExpression(["interpolate", ["linear"], ["zoom"], 6, 1, 10, 3])).toBeUndefined();
    expect(canUndoExpression(["get", "class"], colorSpec)).toBe(true);
    expect(canUndoExpression("#fff", colorSpec)).toBe(true);
    expect(canUndoExpression(["interpolate", ["linear"], ["zoom"], 6, 1, 10, 3], colorSpec)).toBe(false);
    expect(deleteExpression(colorSpec)).toBe("#000000");
    expect(makeElevationFunction()[2]).toEqual(["elevation"]);
  });
});

describe("停靠点编辑", () => {
  it("addStop 对数据函数与 zoom 函数都能追加", () => {
    const data: DataFunctionValue = {
      type: "categorical",
      property: "class",
      stops: [[{ zoom: 0, value: "a" }, "#111"], [{ zoom: 0, value: "b" }, "#222"]],
    };
    expect(addStop(data).stops[2]).toEqual([{ zoom: 1, value: "b" }, "#222"]);
    const zoom: ZoomFunctionValue = { stops: [[6, 1], [10, 2]] };
    expect(addStop(zoom).stops[2]).toEqual([11, 2]);
  });

  it("deleteStop 只剩一个停靠点时退化为输出值", () => {
    const zoom: ZoomFunctionValue = { stops: [[6, 1], [10, 2]] };
    expect(deleteStop(zoom, 0)).toBe(2);
    expect(deleteStop(zoom, 1)).toBe(1);

    const three: ZoomFunctionValue = { stops: [[4, 0], [6, 1], [10, 2]] };
    expect(deleteStop(three, 0)).toEqual({ stops: [[6, 1], [10, 2]] });
  });

  it("setZoomStop 按 zoom 排序", () => {
    const zoom: ZoomFunctionValue = { base: 2, stops: [[6, 1], [10, 2]] };
    const next = setZoomStop(zoom, 1, 4, 2);
    expect(next.stops).toEqual([[4, 2], [6, 1]]);
    expect(next.base).toBe(2);
  });

  it("setDataStop 修改停靠点、按 zoom 排序并保持结构", () => {
    const data: DataFunctionValue = normalizeDataFunction({ type: "categorical", property: "class" }, colorSpec);
    data.stops = [[{ zoom: 2, value: "a" }, "#111"], [{ zoom: 8, value: "b" }, "#222"]];
    const next = setDataStop(data, colorSpec, 1, { zoom: 1, value: "c" }, "#333");
    expect(next.stops.map(s => s[0].zoom)).toEqual([1, 2]);
    expect(next.stops[0]).toEqual([{ zoom: 1, value: "c" }, "#333"]);
    expect(next).toMatchObject({ type: "categorical", property: "class" });
  });

  it("normalizeDataFunction / changeDataFunctionType / changeDataProperty / changeFunctionBase", () => {
    expect(normalizeDataFunction({ type: "identity", property: "class" }, colorSpec)).toEqual({
      type: "identity",
      property: "class",
    });

    const base = normalizeDataFunction({ type: "categorical", property: "class", stops: [
      [{ zoom: 2, value: "a" }, "#111"], [{ zoom: 4, value: "b" }, "#222"],
    ] }, colorSpec);
    const identity = changeDataFunctionType(base, "identity", colorSpec);
    expect(identity.property).toBe("class");

    const retyped = changeDataFunctionType(base, "interval", colorSpec);
    expect(retyped.type).toBe("interval");
    expect(retyped.stops).toEqual(base.stops);

    const changed = changeDataProperty(base, "property", "kind");
    expect(changed.property).toBe("kind");
    expect(changeDataProperty(changed, "property", "")).not.toHaveProperty("property");
    expect(changeDataProperty(base, "default", "#abc").default).toBe("#abc");
    // 0 与 false 默认值必须保留
    expect(changeDataProperty(base, "default", 0).default).toBe(0);
    expect(changeDataProperty(base, "default", false).default).toBe(false);
    expect(changeDataProperty(base, "default", "")).not.toHaveProperty("default");
    expect(changeDataProperty(base, "default", undefined)).not.toHaveProperty("default");

    expect(changeFunctionBase(base, 1.5).base).toBe(1.5);
    expect(changeFunctionBase({ ...base, base: 1.5 }, undefined)).not.toHaveProperty("base");
  });
});