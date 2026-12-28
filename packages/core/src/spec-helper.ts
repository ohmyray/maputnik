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

/** 规范里没有默认值时，根据类型补一个兜底默认值。 */
export function findDefaultFromSpec(spec: { type?: string; default?: any }): any {
  if (Object.prototype.hasOwnProperty.call(spec, "default")) {
    return spec.default;
  }

  const defaults: Record<string, any> = {
    color: "#000000",
    string: "",
    boolean: false,
    number: 0,
    array: [],
  };

  return spec.type !== undefined && defaults[spec.type] !== undefined ? defaults[spec.type] : "";
}