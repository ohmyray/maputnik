import { describe, expect, it } from "vitest";
import { formatJsonSyntaxError, formatStyleErrorMessage } from "./style-error";

describe("formatStyleErrorMessage 样式校验错误中文化", () => {
  it("保留错误路径并翻译基础类型、范围与枚举错误", () => {
    expect(formatStyleErrorMessage('layers[0].paint.circle-color: color expected, "notacolor" found'))
      .toBe('layers[0].paint.circle-color: 无效的颜色值 "notacolor"');
    expect(formatStyleErrorMessage("layers[0].paint.circle-radius: number expected, string found"))
      .toBe("layers[0].paint.circle-radius: 需要数字，实际为字符串");
    expect(formatStyleErrorMessage("layers[1].layout.visibility: expected one of [visible, none], \"bogus\" found"))
      .toBe("layers[1].layout.visibility: 需要以下值之一：[visible, none]，实际为 \"bogus\"");
    expect(formatStyleErrorMessage("zoom: number expected, string found"))
      .toBe("zoom: 需要数字，实际为字符串");
    expect(formatStyleErrorMessage("layers[0].paint.circle-radius: 0 is less than the minimum value 1"))
      .toBe("layers[0].paint.circle-radius: 0 小于最小值 1");
    expect(formatStyleErrorMessage("layers[0].layout.line-cap: array length 2 expected, length 1 found"))
      .toBe("layers[0].layout.line-cap: 需要长度为 2 的数组，实际长度为 1");
  });

  it("翻译必填、未知属性与图层/数据源关系错误", () => {
    expect(formatStyleErrorMessage('missing required property "version"')).toBe('缺少必填属性 "version"');
    expect(formatStyleErrorMessage('layers[0]: missing required property "id"')).toBe('layers[0]: 缺少必填属性 "id"');
    expect(formatStyleErrorMessage('foo: unknown property "foo"')).toBe('foo: 未知属性 "foo"');
    expect(formatStyleErrorMessage('layers[1]: duplicate layer id "dup", previously used at line undefined'))
      .toBe('layers[1]: 图层 id "dup" 重复，此前已使用');
    expect(formatStyleErrorMessage("duplicate layer id [empty_string], previously used"))
      .toBe("图层 id 不能为空，且与已有图层重复");
    expect(formatStyleErrorMessage('layers[1]: source "missing-source" not found'))
      .toBe('layers[1]: 找不到数据源 "missing-source"');
    expect(formatStyleErrorMessage('layers[0]: either "type" or "ref" is required'))
      .toBe('layers[0]: 必须提供 "type" 或 "ref"');
    expect(formatStyleErrorMessage('layers[0]: layer "dot" requires a vector source'))
      .toBe('layers[0]: 图层 "dot" 需要矢量数据源（vector）');
    expect(formatStyleErrorMessage('glyphs: "glyphs" url must include a "{range}" token'))
      .toBe('glyphs: "glyphs" URL 必须包含 "{range}" 占位符');
  });

  it("翻译过滤器、表达式与函数错误", () => {
    expect(formatStyleErrorMessage("layers[0].filter: Cannot compare types 'string' and 'number'."))
      .toBe("layers[0].filter: 无法比较类型 'string' 与 'number'");
    expect(formatStyleErrorMessage('layers[0].filter[0]: Unknown expression "bogus". If you wanted a literal array, use ["literal", [...]].'))
      .toBe('layers[0].filter[0]: 未知表达式 "bogus"。如需字面量数组，请使用 ["literal", [...]]。');
    expect(formatStyleErrorMessage("layers[0].filter: filter array for operator \"==\" must have 3 elements"))
      .toBe('layers[0].filter: 运算符 "==" 的过滤器数组必须包含 3 个元素');
    expect(formatStyleErrorMessage("layers[0].paint.circle-radius[2]: Expected number but found string instead."))
      .toBe("layers[0].paint.circle-radius[2]: 需要数字，实际为字符串");
    expect(formatStyleErrorMessage("layers[0].paint.fill-color: Expected at least 3 arguments, but found only 2."))
      .toBe("layers[0].paint.fill-color: 至少需要 3 个参数，实际为 2 个");
    expect(formatStyleErrorMessage("layers[0].paint.fill-color: Expected value to be of type string or array, but found number instead."))
      .toBe("layers[0].paint.fill-color: 需要字符串或数组，实际为数字");
    expect(formatStyleErrorMessage("layers[0].layout.icon-image: Expected string, but found boolean instead."))
      .toBe("layers[0].layout.icon-image: 需要字符串，实际为布尔值");
    expect(formatStyleErrorMessage("layers[0].paint.circle-radius: zoom functions not supported"))
      .toBe("layers[0].paint.circle-radius: 不支持缩放函数");
    expect(formatStyleErrorMessage("layers[0].filter[0]: stop zoom values must appear in ascending order"))
      .toBe("layers[0].filter[0]: 停止点的缩放值必须按升序排列");
  });

  it("未识别的消息原样返回", () => {
    expect(formatStyleErrorMessage("some brand new upstream error")).toBe("some brand new upstream error");
    expect(formatStyleErrorMessage("自定义错误")).toBe("自定义错误");
    expect(formatStyleErrorMessage("")).toBe("");
  });
});

describe("formatJsonSyntaxError JSON 语法错误中文化", () => {
  it("翻译浏览器 JSON.parse 常见错误并保留行列位置", () => {
    expect(formatJsonSyntaxError('Unexpected token \'}\', "{"a": }" is not valid JSON'))
      .toBe("JSON 格式无效：遇到意外字符 '}'");
    expect(formatJsonSyntaxError("Unexpected end of JSON input")).toBe("JSON 格式无效：内容意外结束");
    expect(formatJsonSyntaxError("Expected double-quoted property name in JSON at position 8 (line 1 column 9)"))
      .toBe("JSON 格式错误：属性名必须使用双引号（第 1 行第 9 列）");
    expect(formatJsonSyntaxError("Expected ',' or '}' after property value in JSON at position 7 (line 1 column 8)"))
      .toBe("JSON 格式错误：属性值后缺少 ',' 或 '}'（第 1 行第 8 列）");
    expect(formatJsonSyntaxError("Unterminated string in JSON at position 9 (line 1 column 10)"))
      .toBe("JSON 格式错误：字符串未闭合（第 1 行第 10 列）");
    expect(formatJsonSyntaxError("Unexpected non-whitespace character after JSON at position 3"))
      .toBe("JSON 格式错误：JSON 之后存在多余字符（位置 3）");
    expect(formatJsonSyntaxError("weird parser error")).toBe("weird parser error");
  });
});
