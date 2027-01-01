export type VariableAnchorOffsetCollection = (string | [number, number])[];

/** 判断值是否为 variableAnchorOffsetCollection（如 text-variable-anchor-offset）。 */
export function isVariableAnchorOffsetCollection(
  value: unknown,
): value is VariableAnchorOffsetCollection {
  return Array.isArray(value) &&
    value.length % 2 === 0 &&
    value.every((item, i) => i % 2 === 0
      ? typeof item === "string"
      : Array.isArray(item) && item.length === 2 && item.every(n => typeof n === "number"));
}

/**
 * 规范里没有默认值时，根据类型补一个兜底默认值。
 * 兜底值不仅用于函数停靠点，也用于“字面量转表达式”的 literal 占位，
 * 因此必须是能通过样式规范校验的合法值（例如枚举取第一个可选值、
 * variableAnchorOffsetCollection 使用 `["center", [0, 0]]`）。
 */
export function findDefaultFromSpec(spec: { type?: string; default?: any; values?: any }): any {
  if (Object.prototype.hasOwnProperty.call(spec, "default") && spec.default !== undefined) {
    return spec.default;
  }

  const values = spec.values;
  const firstValue = Array.isArray(values)
    ? values[0]
    : values && typeof values === "object"
      ? Object.keys(values)[0]
      : undefined;

  switch (spec.type) {
    case "color":
      return "#000000";
    case "string":
    case "formatted":
    case "resolvedImage":
      return "";
    case "boolean":
      return false;
    case "number":
      return 0;
    case "enum":
      return firstValue ?? "";
    case "array":
      return firstValue !== undefined ? [firstValue] : [1, 1];
    case "variableAnchorOffsetCollection":
      return ["center", [0, 0]];
    case "padding":
      return [0];
    case "numberArray":
    case "colorArray":
      return [];
    default:
      return "";
  }
}