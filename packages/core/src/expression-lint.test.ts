import { describe, expect, it } from "vitest";
import {
  formatJsonForEditor,
  jsonPathToPosition,
  lintByType,
  lintExpression,
  lintLayer,
  lintStyle,
} from "./expression-lint";
import jsonToAst from "json-to-ast";

describe("expression-lint 纯逻辑", () => {
  it("lintExpression 合法表达式无诊断，非法表达式给出带位置的诊断", () => {
    expect(lintExpression('["get", "name"]')).toEqual([]);

    const code = '["interpolate", ["linear"], ["zoom"], 0, "#000", "bad"]';
    const diagnostics = lintExpression(code, {
      type: "color",
      expression: { interpolated: true, parameters: ["zoom"] },
      "property-type": "data-driven",
    });
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics[0].severity).toBe("error");
    expect(diagnostics[0].message).toBeTruthy();
    expect(diagnostics[0].to).toBeLessThanOrEqual(code.length);
  });

  it("lintExpression 对非 JSON 文本返回空（语法错误交给 JSON linter）", () => {
    expect(lintExpression("{invalid")).toEqual([]);
  });

  it("lintLayer 定位到具体错误属性", () => {
    const layer = JSON.stringify({
      id: "bg",
      type: "background",
      paint: { "background-color": 123 },
    });
    const diagnostics = lintLayer(layer);
    expect(diagnostics.length).toBeGreaterThan(0);
    const code = layer;
    const colorStart = code.indexOf("123");
    expect(diagnostics.some(d => d.from === colorStart && d.to === colorStart + 3)).toBe(true);
  });

  it("lintLayer 忽略缺少 source 的错误", () => {
    const layer = JSON.stringify({ id: "f", type: "fill", source: "not-there" });
    expect(lintLayer(layer)).toEqual([]);
  });

  it("lintStyle 校验整个样式（顶层错误退化为整篇诊断）", () => {
    const style = JSON.stringify({ version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": 1 } }] });
    expect(lintStyle(style).length).toBeGreaterThan(0);
    const empty = lintStyle("{}");
    expect(empty.length).toBe(3);
    expect(empty[0].message).toContain("version");
  });

  it("lintByType 分派到对应校验器", () => {
    expect(lintByType('{"a": 1}', "json")).toEqual([]);
    expect(lintByType('["get", "x"]', "expression", { type: "string" })).toEqual([]);
    expect(lintByType("not json", "style")).toEqual([]);
  });

  it("jsonPathToPosition 能按路径取到 AST 节点", () => {
    const ast = jsonToAst('{"a": {"b": [10, 20]}}');
    const node = jsonPathToPosition(["a", "b", "1"], ast);
    expect(node?.loc?.start.offset).toBe(17);
  });

  it("formatJsonForEditor 格式化输出", () => {
    expect(formatJsonForEditor(undefined)).toBe("");
    expect(formatJsonForEditor({ a: 1 })).toBe('{"a": 1}');
    expect(formatJsonForEditor(["get", "name"])).toBe('["get", "name"]');
  });
});