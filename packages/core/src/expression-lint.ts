import { expression, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import jsonToAst, { type PropertyNode, type ValueNode } from "json-to-ast";
import stringifyPretty from "json-stringify-pretty-compact";
import type { FieldSpec, LintType, LinterError, TextDiagnostic } from "./types";

/**
 * 从 React 版 `libs/codemirror-editor-factory.ts` 中抽出的纯逻辑部分：
 * 对样式 / 图层 / 表达式 JSON 求值并给出带文本位置的诊断，但不依赖 CodeMirror。
 */

type JsonNode = ValueNode | PropertyNode;

/** 把错误路径（如 `a.b[0].c`）转换为 JSON AST 中对应的节点。 */
export function jsonPathToPosition(path: string[], node: JsonNode | undefined): JsonNode | undefined {
  if (!node) {
    return undefined;
  }
  if (path.length < 1) {
    return node;
  }
  if (!("children" in node)) {
    return undefined;
  }
  const key = path[0];
  if (key.match(/^[0-9]+$/)) {
    return jsonPathToPosition(path.slice(1), node.children[+path[0]]);
  }
  const newNode = node.children.find((childNode) => {
    return (
      "key" in childNode &&
      childNode.key.type === "Identifier" &&
      childNode.key.value === key
    );
  }) as PropertyNode | undefined;
  return jsonPathToPosition(path.slice(1), newNode?.value);
}

/** 把 style-spec 的 `{key, message}` 错误映射为带偏移量的文本诊断。 */
export function getDiagnosticsFromExpressionErrors(
  errors: LinterError[],
  ast: JsonNode,
): TextDiagnostic[] {
  const diagnostics: TextDiagnostic[] = [];
  for (const error of errors) {
    const { key, message } = error;
    if (!key) {
      diagnostics.push({
        from: 0,
        to: ast.loc ? ast.loc.end.offset : 0,
        severity: "error",
        message,
      });
    } else {
      const path = key.replace(/^\[|\]$/g, "").split(/\.|[[\]]+/).filter(Boolean);
      const node = jsonPathToPosition(path, ast);
      if (!node) {
        // 无法在 JSON 中定位（例如 'missing required property "version"'），退化为整篇文档级别的诊断
        diagnostics.push({
          from: 0,
          to: ast.loc ? ast.loc.end.offset : 0,
          severity: "error",
          message,
        });
        continue;
      }
      if (node.loc) {
        diagnostics.push({
          from: node.loc.start.offset,
          to: node.loc.end.offset,
          severity: "error",
          message,
        });
      }
    }
  }
  return diagnostics;
}

/** 校验单个图层 JSON（文本），返回文本诊断。 */
export function lintLayer(text: string): TextDiagnostic[] {
  try {
    const parsedJson = JSON.parse(text);
    const ast = jsonToAst(text);

    const validationErrors = validateStyleMin({
      version: 8,
      name: "Empty Style",
      metadata: {},
      sources: {},
      sprite: "",
      glyphs: "https://example.com/glyphs/{fontstack}/{range}.pbf",
      layers: [parsedJson],
    } as any) || [];

    const linterErrors: LinterError[] = validationErrors
      .filter((err: any) => {
        // 不包含 source 定义，忽略 “source not found”
        return !err.message.match(/^layers\[0\]: source ".*" not found$/);
      })
      .map((err: any) => {
        const errMessageParts = err.message.replace(/^layers\[0\]\./, "").split(":");
        return {
          key: errMessageParts[0],
          message: errMessageParts[1],
        };
      });

    return getDiagnosticsFromExpressionErrors(linterErrors, ast);
  } catch {
    // JSON 语法错误由编辑器的 JSON linter 负责
    return [];
  }
}

/** 校验整份样式 JSON（文本），返回文本诊断。 */
export function lintStyle(text: string): TextDiagnostic[] {
  try {
    const parsedJson = JSON.parse(text);
    const ast = jsonToAst(text);

    const validationErrors = validateStyleMin(parsedJson as any) || [];
    const linterErrors: LinterError[] = validationErrors.map((err: any) => ({
      key: err.message.split(":")[0],
      message: err.message,
    }));

    return getDiagnosticsFromExpressionErrors(linterErrors, ast);
  } catch {
    return [];
  }
}

/** 校验表达式 JSON（文本）是否符合某个属性的表达式规范。 */
export function lintExpression(text: string, spec?: FieldSpec): TextDiagnostic[] {
  try {
    const parsedJson = JSON.parse(text);
    const ast = jsonToAst(text);
    const out = expression.createExpression(parsedJson as any, "expression", spec as any);
    if (!out || out.result !== "error") {
      return [];
    }
    const errors = out.value as unknown as LinterError[];
    return getDiagnosticsFromExpressionErrors(errors, ast);
  } catch {
    return [];
  }
}

/** 按 lintType 分派到对应校验器（`json` 不做语义校验）。 */
export function lintByType(
  text: string,
  lintType: LintType,
  spec?: FieldSpec,
): TextDiagnostic[] {
  switch (lintType) {
    case "style":
      return lintStyle(text);
    case "layer":
      return lintLayer(text);
    case "expression":
      return lintExpression(text, spec);
    case "json":
    default:
      return [];
  }
}

/** 编辑器里展示值的方式：undefined 显示为空，其余格式化为紧凑美化的 JSON。 */
export function formatJsonForEditor(value: unknown): string {
  if (value === undefined) {
    return "";
  }
  return stringifyPretty(value, { indent: 2, maxLength: 40 });
}