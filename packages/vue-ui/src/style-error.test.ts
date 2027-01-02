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
    expect(formatStyleErrorMessage("layers[0].filter[1][2]: string, number, or boolean expected, null found"))
      .toBe("layers[0].filter[1][2]: 需要字符串、数字或布尔值，实际为空值");
  });

  it("翻译必填、未知属性与图层/数据源关系错误", () => {
    expect(formatStyleErrorMessage('missing required property "version"')).toBe('缺少必填属性 "version"');
    expect(formatStyleErrorMessage("version: expected one of [8], 9 found"))
      .toBe("version: 需要以下值之一：[8]，实际为 9");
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
    expect(formatStyleErrorMessage("constants have been deprecated as of v8"))
      .toBe("constants 字段自 v8 起已弃用");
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

  it("翻译重载签名与参数化数组类型错误", () => {
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Expected arguments of type (string) | (string, object), but found () instead."))
      .toBe("layers[0].paint.fill-opacity: 参数类型需要为（字符串） | （字符串，对象），实际为（）");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Expected arguments of type (string) | (string, object), but found (number, string) instead."))
      .toBe("layers[0].paint.fill-opacity: 参数类型需要为（字符串） | （字符串，对象），实际为（数字、字符串）");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Expected value to be of type array<string>, but found number instead."))
      .toBe("layers[0].paint.fill-opacity: 需要字符串数组，实际为数字");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Expected value to be of type array<string, 2>, but found number instead."))
      .toBe("layers[0].paint.fill-opacity: 需要长度为 2 的字符串数组，实际为数字");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Type array<string> is not interpolatable."))
      .toBe("layers[0].paint.fill-opacity: 类型字符串数组不支持插值");
    expect(formatStyleErrorMessage('Expected arguments for "==" to be (string, string) or (number, number), but found (string, number) instead.'))
      .toBe('"==" 的参数需要为（字符串，字符串）或（数字，数字），实际为（字符串，数字）');
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Expected value to be of type array<string>, but found number instead."))
      .not.toMatch(/array<string>|number|string/);
  });

  it("逐行翻译合并后的字段多条错误并保留子路径", () => {
    expect(formatStyleErrorMessage(
      "stops[0][0].value: number expected, string found\nIf you intended to use a categorical function, specify `\"type\": \"categorical\"`.\nstops[1][1]: number expected, string found",
    )).toBe(
      "stops[0][0].value: 需要数字，实际为字符串\n如需使用分类函数，请指定 `\"type\": \"categorical\"`。\nstops[1][1]: 需要数字，实际为字符串",
    );
  });

  it("翻译 rgba 通道越界错误", () => {
    expect(formatStyleErrorMessage("Invalid rgba value [300, 0, 0, 1]: 'r', 'g', and 'b' must be between 0 and 255."))
      .toBe("无效的 rgba 值 [300, 0, 0, 1]：红、绿、蓝通道必须在 0 到 255 之间");
    expect(formatStyleErrorMessage("Invalid rgba value [0, 0, 0, 2]: 'a' must be between 0 and 1."))
      .toBe("无效的 rgba 值 [0, 0, 0, 2]：透明度通道必须在 0 到 1 之间");
  });

  it("翻译表达式解析、插值与替换函数的补充错误", () => {
    expect(formatStyleErrorMessage('redFactor: In "sources.r": "redFactor" is only valid when "encoding" is set to "custom". Default encoding found'))
      .toBe('redFactor: 在 "sources.r" 中，仅当 "encoding" 设置为 "custom" 时才能使用 "redFactor"。当前编码：默认');
    expect(formatStyleErrorMessage('layers[0]: layer "l" redundantly specifies "resampling" and "raster-resampling" paint properties, but only one is allowed. It is advised to use "resampling".'))
      .toBe('layers[0]: 图层 "l" 同时指定了 "resampling" 与 "raster-resampling" 绘制属性，但只能保留一个。建议使用 "resampling"。');
    expect(formatStyleErrorMessage("layers[0].layout.text-size.stops[0][0]: number expected, string found\nIf you intended to use a categorical function, specify `\"type\": \"categorical\"`."))
      .toBe("layers[0].layout.text-size.stops[0][0]: 需要数字，实际为字符串\n如需使用分类函数，请指定 `\"type\": \"categorical\"`。");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: 'literal' expression requires exactly one argument, but found 2 instead."))
      .toBe('layers[0].paint.fill-opacity: "literal" 表达式需要恰好 1 个参数，实际为 2 个');
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity[4]: Branch labels must be unique."))
      .toBe("layers[0].paint.fill-opacity[4]: 分支标签不能重复");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity[2]: Numeric branch labels must be integer values."))
      .toBe("layers[0].paint.fill-opacity[2]: 数字分支标签必须为整数");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Collator options argument must be an object."))
      .toBe("layers[0].paint.fill-opacity: collator 选项参数必须是对象");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: NumberFormat options argument must be an object."))
      .toBe("layers[0].paint.fill-opacity: number-format 选项参数必须是对象");
    expect(formatStyleErrorMessage('layers[0].paint.fill-opacity[5]: Input/output pairs for "interpolate" expressions must be arranged with input values in strictly ascending order.'))
      .toBe('layers[0].paint.fill-opacity[5]: "interpolate" 表达式的输入/输出对必须按输入值严格升序排列');
    expect(formatStyleErrorMessage('layers[0].paint.fill-opacity[3]: Input/output pairs for "step" expressions must be defined using literal numeric values (not computed expressions) for the input values.'))
      .toBe('layers[0].paint.fill-opacity[3]: "step" 表达式的输入/输出对中，输入值必须使用数字字面量（不能是计算表达式）');
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity[1][0]: Unknown interpolation type cubic-bezierz"))
      .toBe("layers[0].paint.fill-opacity[1][0]: 未知的插值类型 cubic-bezierz");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity[1]: Exponential interpolation requires a numeric base."))
      .toBe("layers[0].paint.fill-opacity[1]: 指数插值需要使用数字底数");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity[1]: Cubic bezier interpolation requires four numeric arguments with values between 0 and 1."))
      .toBe("layers[0].paint.fill-opacity[1]: 三次贝塞尔插值需要 4 个 0 到 1 之间的数字参数");
    expect(formatStyleErrorMessage('layers[0].paint.fill-opacity[1]: The item type argument of "array" must be one of string, number, boolean'))
      .toBe('layers[0].paint.fill-opacity[1]: "array" 的元素类型参数只能是 string、number 或 boolean');
    expect(formatStyleErrorMessage('layers[0].paint.fill-opacity[2]: The length argument to "array" must be a positive integer literal'))
      .toBe('layers[0].paint.fill-opacity[2]: "array" 的长度参数必须是正整数常量');
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Formatted text type must be 'string', 'value', 'image' or 'null'."))
      .toBe("layers[0].paint.fill-opacity: 格式化文本类型必须是 'string'、'value'、'image' 或 'null'。");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity[1]: First argument must be an image or text section."))
      .toBe("layers[0].paint.fill-opacity[1]: 第一个参数必须是图片或文本片段");
  });

  it("兼容下标错误路径并翻译上下文、变量与类型转换错误", () => {
    expect(formatStyleErrorMessage("[1][0]: Unknown interpolation type cubic-bezierz"))
      .toBe("[1][0]: 未知的插值类型 cubic-bezierz");
    expect(formatStyleErrorMessage("layers[0].filter: \"pitch\", \"bearing\" and \"distance-from-camera\" expressions are only supported in symbol layer filters."))
      .toBe("layers[0].filter: \"pitch\"、\"bearing\" 和 \"distance-from-camera\" 表达式仅支持用于符号图层过滤器");
    expect(formatStyleErrorMessage('layers[0].paint.fill-opacity: "zoom" expression may only be used as input to a top-level "step" or "interpolate" expression.'))
      .toBe('layers[0].paint.fill-opacity: "zoom" 表达式只能作为顶层 "step" 或 "interpolate" 表达式的输入');
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: 'undefined' value invalid. Use null instead."))
      .toBe("layers[0].paint.fill-opacity: 值为 undefined 无效，请改用 null。");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Bare objects invalid. Use [\"literal\", {...}] instead."))
      .toBe("layers[0].paint.fill-opacity: 不能直接使用对象，请改用 [\"literal\", {...}]。");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Expected an array with at least one element. If you wanted a literal array, use [\"literal\", []]."))
      .toBe("layers[0].paint.fill-opacity: 数组至少需要包含 1 个元素。如需字面量数组，请使用 [\"literal\", []]。");
    expect(formatStyleErrorMessage('layers[0].paint.fill-opacity[3][1]: Unknown variable "y". Make sure "y" has been bound in an enclosing "let" expression before using it.'))
      .toBe('layers[0].paint.fill-opacity[3][1]: 未知变量 "y"。请确保在使用前已在作用域内的 "let" 表达式中绑定该变量。');
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: 'var' expression requires exactly one string literal argument."))
      .toBe('layers[0].paint.fill-opacity: "var" 表达式需要恰好一个字符串字面量参数');
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Variable names must contain only alphanumeric characters or '_'."))
      .toBe('layers[0].paint.fill-opacity: 变量名只能包含字母、数字或 "_"。');
    expect(formatStyleErrorMessage("layers[0].paint.fill-color: Could not parse color from value 'nope'"))
      .toBe("layers[0].paint.fill-color: 无法从值 'nope' 解析颜色");
    expect(formatStyleErrorMessage("layers[0].paint.fill-color: Could not parse variableAnchorOffsetCollection from value ''"))
      .toBe("layers[0].paint.fill-color: 无法从值 '' 解析可变锚点偏移集合");
    expect(formatStyleErrorMessage("layers[0].paint.fill-color: Could not convert [1] to number."))
      .toBe("layers[0].paint.fill-color: 无法将 [1] 转换为数字");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Array index out of bounds: 5 > 1."))
      .toBe("layers[0].paint.fill-opacity: 数组索引越界：5 > 1");
    expect(formatStyleErrorMessage("layers[0].paint.fill-opacity: Array index out of bounds: -1 < 0."))
      .toBe("layers[0].paint.fill-opacity: 数组索引越界：-1 < 0");
  });

  it("数据源路径错误使用中文数据源标签并保留字段上下文", () => {
    expect(formatStyleErrorMessage("sources: object expected, null found"))
      .toBe("数据源：需要对象，实际为空值");
    expect(formatStyleErrorMessage("sources.bad: object expected, number found"))
      .toBe("数据源 'bad'：需要对象，实际为数字");
    expect(formatStyleErrorMessage('sources.bad: "type" is required'))
      .toBe("数据源 'bad'：必须提供 \"type\"");
    expect(formatStyleErrorMessage('sources.bad.type: expected one of [vector, raster], "bogus" found'))
      .toBe("数据源 'bad' 的字段 'type'：需要以下值之一：[vector, raster]，实际为 \"bogus\"");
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
