import { function as styleFunction, isExpression } from "@maplibre/maplibre-gl-style-spec";
import { sortNumerically } from "./helpers";
import { findDefaultFromSpec, isVariableAnchorOffsetCollection } from "./spec-helper";
import type {
  DataFunctionValue,
  DataStop,
  FieldSpec,
  FieldValueKind,
  ZoomFunctionValue,
  ZoomStop,
} from "./types";

/**
 * 本文件是从 React 版 `FieldFunction.tsx` / `DataProperty.tsx` / `ZoomProperty.tsx`
 * 中抽出的纯逻辑：判断属性值形态、在字面量 / zoom 函数 / 数据函数 / 表达式之间转换、
 * 增删改停靠点。不依赖任何 UI 框架。
 */

export function isLiteralExpression(value: any): boolean {
  return Array.isArray(value) && value.length === 2 && value[0] === "literal";
}

export function isGetExpression(value: any): boolean {
  return Array.isArray(value) && value.length === 2 && value[0] === "get";
}

export function isZoomField(value: any): value is ZoomFunctionValue {
  return (
    value !== null &&
    typeof value === "object" &&
    Array.isArray(value.stops) &&
    typeof value.property === "undefined" &&
    value.stops.length > 1 &&
    value.stops.every((stop: any) => (
      Array.isArray(stop) && stop.length === 2 && typeof stop[0] === "number"
    ))
  );
}

export function isIdentityProperty(value: any): boolean {
  return (
    value !== null &&
    typeof value === "object" &&
    value.type === "identity" &&
    Object.prototype.hasOwnProperty.call(value, "property")
  );
}

export function isDataStopProperty(value: any): value is DataFunctionValue {
  return (
    value !== null &&
    typeof value === "object" &&
    value.stops &&
    typeof value.property !== "undefined" &&
    value.stops.length > 1 &&
    Array.isArray(value.stops) &&
    value.stops.every((stop: any) => (
      Array.isArray(stop) && stop.length === 2 && typeof stop[0] === "object"
    ))
  );
}

export function isDataField(value: any): boolean {
  return isIdentityProperty(value) || isDataStopProperty(value);
}

function isPrimitive(value: any): value is string | boolean | number {
  return ["string", "boolean", "number"].includes(typeof value);
}

function isArrayOfPrimitives(values: any): values is Array<string | boolean | number> {
  return Array.isArray(values) && values.every(isPrimitive);
}

/** 判断属性值应该用哪种编辑器展示：字面量 / zoom 函数 / 数据函数 / 表达式。 */
export function getDataType(value: any, fieldSpec: FieldSpec = {}): FieldValueKind {
  if (value === undefined) {
    return "value";
  } else if (isPrimitive(value)) {
    return "value";
  } else if (isZoomField(value)) {
    return "zoom_function";
  } else if (isDataField(value)) {
    return "data_function";
  } else if (isExpression(value)) {
    // 表达式在形态上也是数组（如 ["literal", 335]），必须先于数组字面量判断，
    // 否则 numberArray / array / colorArray 属性转换出的表达式会被误判回字面量输入。
    return "expression";
  } else if (fieldSpec.type === "array" && isArrayOfPrimitives(value)) {
    return "value";
  } else if (fieldSpec.type === "numberArray" && isArrayOfPrimitives(value)) {
    return "value";
  } else if (fieldSpec.type === "colorArray") {
    return "value";
  } else if (
    fieldSpec.type === "padding" &&
    (value === null || (Array.isArray(value) && typeof value[0] !== "string"))
  ) {
    return "value";
  } else if (
    fieldSpec.type === "variableAnchorOffsetCollection" &&
    isVariableAnchorOffsetCollection(value)
  ) {
    return "value";
  }
  return "expression";
}

/** 数据驱动函数默认使用的函数类型。 */
export function getFieldFunctionType(fieldSpec: FieldSpec): string {
  if (fieldSpec.expression?.interpolated) {
    return "exponential";
  }
  if (fieldSpec.type === "number") {
    return "interval";
  }
  return "categorical";
}

/** 数据函数面板中可选的函数类型。 */
export function getDataFunctionTypes(fieldSpec: FieldSpec): string[] {
  if (fieldSpec.expression?.interpolated) {
    return ["interpolate", "categorical", "interval", "exponential", "identity"];
  }
  return ["categorical", "interval", "identity"];
}

/** zoom 函数面板中可选的函数类型。 */
export function getZoomFunctionTypes(fieldSpec: FieldSpec): string[] {
  if (fieldSpec["property-type"] === "data-driven") {
    return ["interpolate", "categorical", "interval", "exponential", "identity"];
  }
  return ["interpolate"];
}

/* ------------------------------------------------------------------ */
/* 表达式（ExpressionProperty）相关                                     */
/* ------------------------------------------------------------------ */

/** 表达式能否一键还原为字面量 / `get` / 数据函数。 */
export function canUndoExpression(value: any, fieldSpec: FieldSpec): boolean {
  return (
    isGetExpression(value) ||
    isLiteralExpression(value) ||
    isPrimitive(value) ||
    (Array.isArray(value) && fieldSpec.type === "array")
  );
}

/**
 * 从表达式还原为更简单的形态：`["get", prop]` → identity 数据函数，`["literal", v]` → v。
 * 不能还原时返回 undefined。
 */
export function undoExpression(value: any): any {
  if (isGetExpression(value)) {
    return { type: "identity", property: value[1] };
  }
  if (isLiteralExpression(value)) {
    return value[1];
  }
  return undefined;
}

/** 删除表达式后回退到的值：样式规范中的默认值。 */
export function deleteExpression(fieldSpec: FieldSpec): any {
  return fieldSpec.default;
}

/** 把字面量 / zoom 函数 / 数据函数 / 表达式本身统一转换为表达式。 */
export function makeExpression(value: any, fieldSpec: FieldSpec): any[] {
  if (value && typeof value === "object" && "stops" in value) {
    return styleFunction.convertFunction(value, fieldSpec as any) as any[];
  }
  if (isIdentityProperty(value)) {
    return ["get", value.property];
  }
  return ["literal", value === undefined ? findDefaultFromSpec(fieldSpec) : value];
}

/** 生成 elevation 表达式（用于 text-field 等支持 elevation 参数的属性）。 */
export function makeElevationFunction(): any[] {
  return [
    "interpolate",
    ["linear"],
    ["elevation"],
    0,
    "black",
    2000,
    "white",
  ];
}

/* ------------------------------------------------------------------ */
/* 停靠点（停靠点表格）相关                                             */
/* ------------------------------------------------------------------ */

/** 在末尾追加一个停靠点（自动把 zoom 或 {zoom,value} 的数值 +1）。 */
export function addStop(value: any): any {
  const stops: any[] = value.stops ? value.stops.slice(0) : [];
  if (stops.length === 0) return { ...value, stops };
  const lastStop = stops[stops.length - 1];
  if (typeof lastStop[0] === "object" && lastStop[0] !== null) {
    stops.push([{ zoom: lastStop[0].zoom + 1, value: lastStop[0].value }, lastStop[1]]);
  } else {
    stops.push([lastStop[0] + 1, lastStop[1]]);
  }
  return { ...value, stops };
}

/** 删除指定停靠点；只剩一个停靠点时直接退化为该停靠点的输出值。 */
export function deleteStop(value: any, stopIdx: number): any {
  const stops = value.stops ? value.stops.slice(0) : [];
  stops.splice(stopIdx, 1);

  let changedValue: any = { ...value, stops };
  if (stops.length === 1) {
    changedValue = stops[0][1];
  }
  return changedValue;
}

/** 字面量 / 数据函数 → zoom 函数。 */
export function makeZoomFunction(value: any, fieldSpec: FieldSpec): ZoomFunctionValue {
  const fallback = findDefaultFromSpec(fieldSpec);

  if (value !== null && typeof value === "object") {
    if (Array.isArray(value.stops)) {
      const result: ZoomFunctionValue = {
        stops: value.stops.map((stop: any) => [
          stop[0] !== null && typeof stop[0] === "object" ? stop[0].zoom : stop[0],
          stop[1] ?? fallback,
        ]),
      };
      if (value.base !== undefined) result.base = value.base;
      return result;
    }
    const result: ZoomFunctionValue = {
      stops: [
        [6, fallback],
        [10, fallback],
      ],
    };
    if (value.base !== undefined) result.base = value.base;
    return result;
  }

  const initial = value ?? fallback;
  return {
    stops: [
      [6, initial],
      [10, initial],
    ],
  };
}

/** 字面量 / zoom 函数 → 数据驱动函数（对应 FieldFunction.makeDataFunction）。 */
export function makeDataFunction(value: any, fieldSpec: FieldSpec, functionTypeOverride?: string): DataFunctionValue {
  const functionType = functionTypeOverride ?? getFieldFunctionType(fieldSpec);
  if (functionType === "identity") {
    // identity 数据函数只需要 type/property，不带 base/default/stops
    const property = value !== null && typeof value === "object" && typeof value.property === "string"
      ? value.property
      : "";
    return { type: "identity", property } as DataFunctionValue;
  }
  const stopValue = functionType === "categorical" ? "" : 0;
  const fallback = findDefaultFromSpec(fieldSpec);
  const result: DataFunctionValue = {
    property: "",
    type: functionType,
    stops: [
      [{ zoom: 6, value: stopValue }, fallback],
      [{ zoom: 10, value: stopValue }, fallback],
    ],
  };

  if (value !== null && typeof value === "object") {
    if (value.base !== undefined) result.base = value.base;
    if (Array.isArray(value.stops)) {
      result.stops = value.stops.map((stop: any) => [
        {
          zoom: stop[0] !== null && typeof stop[0] === "object" ? stop[0].zoom : stop[0],
          value: stopValue,
        },
        stop[1] ?? fallback,
      ]);
    }
  } else {
    result.stops = [
      [{ zoom: 6, value: stopValue }, value ?? fallback],
      [{ zoom: 10, value: stopValue }, value ?? fallback],
    ];
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* 数据函数面板（DataProperty）相关                                     */
/* ------------------------------------------------------------------ */

/**
 * 规整数据函数：identity 只保留 type/property；其余类型补齐 property / stops 默认值。
 * 对应 React 版 DataProperty.onChange。
 */
export function normalizeDataFunction(value: any, fieldSpec: FieldSpec): DataFunctionValue {
  if (value.type === "identity") {
    return {
      type: value.type,
      property: value.property,
    } as DataFunctionValue;
  }
  const stopValue = value.type === "categorical" ? "" : 0;
  const fallback = findDefaultFromSpec(fieldSpec);
  return {
    property: "",
    type: value.type,
    stops: [
      [{ zoom: 6, value: stopValue }, fallback],
      [{ zoom: 10, value: stopValue }, fallback],
    ],
    ...value,
  };
}

/** 修改数据函数类型（interpolate 需要由调用方转成 zoom 函数，不在本函数处理）。 */
export function changeDataFunctionType(
  value: DataFunctionValue,
  type: string,
  fieldSpec: FieldSpec,
): DataFunctionValue {
  return normalizeDataFunction({ ...value, type }, fieldSpec);
}

/** 修改 base；清空时删除 base 字段。 */
export function changeFunctionBase<T extends { base?: number }>(
  value: T,
  base: number | undefined,
): T {
  const changed: any = { ...value, base };
  if (changed.base === undefined) {
    delete changed.base;
  }
  return changed;
}

/** 修改数据函数的 property 或 default；空值删除字段（与 React 版一致）。 */
export function changeDataProperty(
  value: DataFunctionValue,
  propName: "property" | "default",
  propVal: any,
): DataFunctionValue {
  const changed: any = { ...value };
  // 只把空值（undefined / null / ""）视为删除；0 与 false 是合法默认值
  if (propVal !== undefined && propVal !== null && propVal !== "") {
    changed[propName] = propVal;
  } else {
    delete changed[propName];
  }
  return changed;
}

function stableSortByZoom<T>(stops: T[], getZoom: (stop: T) => number): T[] {
  return stops
    .map((stop, idx) => ({ stop, idx }))
    .sort((a, b) => sortNumerically(getZoom(a.stop), getZoom(b.stop)) || a.idx - b.idx)
    .map(item => item.stop);
}

export function sortDataStops(stops: DataStop[]): DataStop[] {
  return stableSortByZoom(stops, stop => stop[0].zoom);
}

export function sortZoomStops(stops: ZoomStop[]): ZoomStop[] {
  return stableSortByZoom(stops, stop => stop[0]);
}

/**
 * 修改数据函数某一停靠点的输入/输出值，按 zoom 重新排序并规整结果。
 * 对应 DataProperty.changeStop。
 */
export function setDataStop(
  value: DataFunctionValue,
  fieldSpec: FieldSpec,
  changeIdx: number,
  stopData: { zoom?: number; value: any },
  output: any,
): DataFunctionValue {
  const stops = (value.stops || []).slice();
  stops[changeIdx] = [
    {
      value: stopData.value,
      zoom: stopData.zoom === undefined ? 0 : stopData.zoom,
    },
    output,
  ];
  return normalizeDataFunction({ ...value, stops: sortDataStops(stops) }, fieldSpec);
}

/**
 * 修改 zoom 函数某一停靠点的 zoom / 输出值并按 zoom 排序。
 * 对应 ZoomProperty.changeZoomStop。
 */
export function setZoomStop(
  value: ZoomFunctionValue,
  changeIdx: number,
  zoom: number | undefined,
  output: any,
): ZoomFunctionValue {
  const stops = (value.stops || []).slice();
  stops[changeIdx] = [zoom as number, output];
  return {
    ...value,
    stops: sortZoomStops(stops),
  };
}