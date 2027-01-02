import { t } from "./i18n";

type Translate = (key: string, params?: Record<string, string | number>) => string;

/** 按顶层分隔符拆分类型文本，避免切开 `array<string, 2>` 这类泛型类型。 */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "<" || ch === "(") depth++;
    else if (ch === ">" || ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map(part => part.trim());
}

/** 把 style-spec 的类型名（number/string/array<string, 2>...）转成中文；未知类型保持原样。 */
function translateType(token: string, translate: Translate): string {
  const normalized = token.trim().replace(/^["']|["']$/g, "");
  if (!normalized) return token.trim();
  const arrayMatch = normalized.match(/^array<([\s\S]+)>$/);
  if (arrayMatch) {
    const parts = splitTopLevel(arrayMatch[1], ",");
    const inner = translateType(parts[0], translate);
    if (parts.length > 1 && /^\d+$/.test(parts[1])) {
      return translate("style-error.type.arrayOfLength", { type: inner, length: parts[1] });
    }
    return translate("style-error.type.arrayOf", { type: inner });
  }
  const key = `style-error.type.${normalized}`;
  const translated = translate(key);
  return translated === key ? token.trim() : translated;
}

/** 翻译可能由 `or` / 逗号连接的类型短语，如 `string or array`、`array<string>, number`。 */
function translateTypePhrase(phrase: string, translate: Translate): string {
  const trimmed = phrase.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return "";
  const wholeKey = `style-error.type.${trimmed}`;
  const whole = translate(wholeKey);
  if (whole !== wholeKey) return whole;

  // 「string, number, or boolean」这类列表在逗号后的 or 前面没有可依附的词，
  // 先归一为「string, number or boolean」，避免把 "or boolean" 当作一个未知类型原样输出。
  const tokenText = trimmed.replace(/,\s*or\s+/gi, " or ");
  const tokens: string[] = [];
  let buffer = "";
  let depth = 0;
  for (let i = 0; i < tokenText.length; i++) {
    const ch = tokenText[i];
    if (ch === "<" || ch === "(") depth++;
    else if (ch === ">" || ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && ch === ",") {
      if (buffer.trim()) tokens.push(buffer.trim());
      buffer = "";
      tokens.push("、");
      while (i + 1 < tokenText.length && /\s/.test(tokenText[i + 1])) i++;
      continue;
    }
    if (depth === 0 && /\s/.test(ch)) {
      const rest = tokenText.slice(i);
      const orMatch = rest.match(/^\s+or\s+/);
      if (orMatch) {
        if (buffer.trim()) tokens.push(buffer.trim());
        buffer = "";
        tokens.push("或");
        i += orMatch[0].length - 1;
        continue;
      }
    }
    buffer += ch;
  }
  if (buffer.trim()) tokens.push(buffer.trim());
  return tokens
    .map(token => (token === "、" || token === "或" ? token : translateType(token, translate)))
    .join("");
}

/** 翻译 `get` 这类复合表达式的重载签名列表，如 `(string) | (string, object)`。 */
function translateSignatureList(text: string, translate: Translate): string {
  const signatures = splitTopLevel(text, "|");
  return signatures.map((signature) => {
    const wrapped = signature.match(/^\(([\s\S]*)\)$/);
    if (!wrapped) return translateTypePhrase(signature, translate);
    const args = wrapped[1].trim();
    if (!args) return "（）";
    const translatedArgs = splitTopLevel(args, ",").map(arg => translateTypePhrase(arg, translate));
    return `（${translatedArgs.join("，")}）`;
  }).join(" | ");
}

function translateExpectedPhrase(phrase: string, translate: Translate): string {
  const trimmed = phrase.trim();
  if (trimmed.startsWith("value to be of type ")) {
    return translateTypePhrase(trimmed.slice("value to be of type ".length), translate);
  }
  const withArticle = trimmed.match(/^(?:an?|the)\s+(.+)$/);
  if (withArticle) return translateTypePhrase(withArticle[1], translate);
  return translateTypePhrase(trimmed, translate);
}

const CATEGORICAL_HINT = '\nIf you intended to use a categorical function, specify `"type": "categorical"`.';

function formatStyleErrorDetail(text: string, translate: Translate): string {
  let m: RegExpMatchArray | null;

  if (text === CATEGORICAL_HINT || text === CATEGORICAL_HINT.slice(1)) {
    return translate('If you intended to use a categorical function, specify `"type": "categorical"`.');
  }
  if (text.endsWith(CATEGORICAL_HINT)) {
    const head = text.slice(0, -CATEGORICAL_HINT.length);
    return `${formatStyleErrorDetail(head, translate)}\n${translate('If you intended to use a categorical function, specify `"type": "categorical"`.')}`;
  }

  // 基础类型 / 长度 / 范围 / 枚举
  if ((m = text.match(/^color expected, (".*") found$/))) {
    return translate("Invalid color value {value}", { value: m[1] });
  }
  if ((m = text.match(/^(.+) expected, (.+) found$/))
    && /^(?:color|number|string|boolean|object|array|string or array|string, number, or boolean)$/.test(m[1])) {
    return translate("Expected {expected}, found {actual}", {
      expected: translateTypePhrase(m[1], translate),
      actual: translateType(m[2], translate),
    });
  }
  if ((m = text.match(/^array length (\d+) expected, length (\d+) found$/))) {
    return translate("array length {expected} expected, length {actual} found", { expected: m[1], actual: m[2] });
  }
  if ((m = text.match(/^array length at least (\d+) expected, length (\d+) found$/))) {
    return translate("Array length must be at least {expected}, but was {actual}", { expected: m[1], actual: m[2] });
  }
  if ((m = text.match(/^(.+) is less than the minimum value (.+)$/))) {
    return translate("{value} is less than the minimum value {min}", { value: m[1], min: m[2] });
  }
  if ((m = text.match(/^(.+) is greater than the maximum value (.+)$/))) {
    return translate("{value} is greater than the maximum value {max}", { value: m[1], max: m[2] });
  }
  if ((m = text.match(/^expected one of \[(.*)\], (.+) found$/))) {
    return translate("expected one of [{values}], {actual} found", { values: m[1], actual: m[2] });
  }

  // 对象字段
  if ((m = text.match(/^missing required property "(.+)"$/))) {
    return translate('missing required property "{property}"', { property: m[1] });
  }
  if ((m = text.match(/^unknown property "(.+)"$/))) {
    return translate('unknown property "{property}"', { property: m[1] });
  }
  if ((m = text.match(/^"(.+)" is required$/))) {
    return translate('"{property}" is required', { property: m[1] });
  }
  if (text === 'either "type" or "ref" is required') {
    return translate('either "type" or "ref" is required');
  }
  if ((m = text.match(/^"(.+)" is prohibited for ref layers$/))) {
    return translate('"{property}" is prohibited for ref layers', { property: m[1] });
  }
  if ((m = text.match(/^"(.+)" property is required$/))) {
    return translate('"{property}" property is required', { property: m[1] });
  }
  if ((m = text.match(/^object stop key must have (.+)$/))) {
    return translate("object stop key must have {field}", { field: m[1] });
  }

  // 图层、数据源与引用
  if (text === "duplicate layer id [empty_string], previously used") {
    return translate("duplicate empty layer id");
  }
  if ((m = text.match(/^duplicate layer id (.+), previously used(?: at line .+)?$/))) {
    return translate("duplicate layer id {id}, previously used", { id: m[1] });
  }
  if ((m = text.match(/^source "(.+)" not found$/))) {
    return translate('source "{source}" not found', { source: m[1] });
  }
  if ((m = text.match(/^ref layer "(.+)" not found$/))) {
    return translate('ref layer "{ref}" not found', { ref: m[1] });
  }
  if (text === "ref cannot reference another ref layer") {
    return translate("ref cannot reference another ref layer");
  }
  if ((m = text.match(/^layer "(.+)" requires a raster source$/))) {
    return translate('layer "{layer}" requires a raster source', { layer: m[1] });
  }
  if ((m = text.match(/^layer "(.+)" requires a raster-dem source$/))) {
    return translate('layer "{layer}" requires a raster-dem source', { layer: m[1] });
  }
  if ((m = text.match(/^layer "(.+)" requires a vector source$/))) {
    return translate('layer "{layer}" requires a vector source', { layer: m[1] });
  }
  if ((m = text.match(/^layer "(.+)" must specify a "source-layer"$/))) {
    return translate('layer "{layer}" must specify a "source-layer"', { layer: m[1] });
  }
  if (text === "raster-dem source can only be used with layer type 'hillshade' or 'color-relief'.") {
    return translate("raster-dem source can only be used with layer type 'hillshade' or 'color-relief'.");
  }
  if ((m = text.match(/^layer "(.+)" specifies a line-gradient, which requires a GeoJSON source with `lineMetrics` enabled\.$/))) {
    return translate("layer \"{layer}\" specifies a line-gradient, which requires a GeoJSON source with `lineMetrics` enabled.", { layer: m[1] });
  }
  if ((m = text.match(/^layer "(.+)" redundantly specifies "resampling" and "raster-resampling" paint properties, but only one is allowed\. It is advised to use "resampling"\.$/))) {
    return translate('layer "{layer}" redundantly specifies "resampling" and "raster-resampling" paint properties, but only one is allowed. It is advised to use "resampling".', { layer: m[1] });
  }
  if ((m = text.match(/^In "([^"]+)": "([^"]+)" is only valid when "encoding" is set to "custom"\. (.+) encoding found$/))) {
    return translate('In "{scope}": "{property}" is only valid when "encoding" is set to "custom". {encoding} encoding found', {
      scope: m[1],
      property: m[2],
      encoding: m[3] === "Default" ? translate("style-error.encodingDefault") : m[3],
    });
  }

  // glyphs / sprite / 其他样式级校验
  if ((m = text.match(/^"glyphs" url must include a "(.+)" token$/))) {
    return translate('"glyphs" url must include a "{token}" token', { token: m[1] });
  }
  if ((m = text.match(/^all the sprites' ids must be unique, but (.+) is duplicated$/))) {
    return translate("all the sprites' ids must be unique, but {id} is duplicated", { id: m[1] });
  }
  if ((m = text.match(/^all the sprites' URLs must be unique, but (.+) is duplicated$/))) {
    return translate("all the sprites' URLs must be unique, but {url} is duplicated", { url: m[1] });
  }
  if ((m = text.match(/^invalid unicode range, expected a value such as "(.+)", "(.+)" or "(.+)"$/))) {
    return translate('invalid unicode range, expected a value such as "{a}", "{b}" or "{c}"', { a: m[1], b: m[2], c: m[3] });
  }
  if (text === "unicode range is out of bounds, the maximum code point is U+10FFFF") {
    return translate("unicode range is out of bounds, the maximum code point is U+10FFFF");
  }
  if ((m = text.match(/^unicode range start must not be greater than its end, but (.+) is$/))) {
    return translate("unicode range start must not be greater than its end, but {range} is", { range: m[1] });
  }
  if ((m = text.match(/^padding requires 1 to 4 values; (\d+) values found$/))) {
    return translate("padding requires 1 to 4 values; {count} values found", { count: m[1] });
  }
  if (text === "variableAnchorOffsetCollection requires a non-empty array of even length") {
    return translate("variableAnchorOffsetCollection requires a non-empty array of even length");
  }
  if ((m = text.match(/^projection expected, invalid type "(.+)" found$/))) {
    return translate('projection expected, invalid type "{type}" found', { type: m[1] });
  }
  if ((m = text.match(/^projection expected, invalid array (.+) found$/))) {
    return translate("projection expected, invalid array {value} found", { value: m[1] });
  }
  if (text === "Please use runtime APIs to add canvas sources, rather than including them in stylesheets.") {
    return translate("Please use runtime APIs to add canvas sources, rather than including them in stylesheets.");
  }
  if (text === "constants have been deprecated as of v8") {
    return translate("constants have been deprecated as of v8");
  }

  // 过滤器
  if (text === "filter array must have at least 1 element") {
    return translate("filter array must have at least 1 element");
  }
  if ((m = text.match(/^filter array for operator "(.+)" must have 3 elements$/))) {
    return translate('filter array for operator "{op}" must have 3 elements', { op: m[1] });
  }
  if ((m = text.match(/^filter array for "(.+)" operator must have 2 elements$/))) {
    return translate('filter array for "{op}" operator must have 2 elements', { op: m[1] });
  }
  if ((m = text.match(/^"\$type" cannot be use with operator "(.+)"$/))) {
    return translate('"$type" cannot be use with operator "{op}"', { op: m[1] });
  }
  if ((m = text.match(/^Cannot compare types '(.+)' and '(.+)'\.$/))) {
    return translate("Cannot compare types '{a}' and '{b}'.", { a: m[1], b: m[2] });
  }
  if ((m = text.match(/^Mixing deprecated filter syntax with expression syntax is not supported\. Replace (.+) with (.+)\.$/))) {
    return translate("Mixing deprecated filter syntax with expression syntax is not supported. Replace {old} with {new}.", { old: m[1], new: m[2] });
  }
  if ((m = text.match(/^Mixing deprecated filter syntax with expression syntax is not supported\. Convert (.+) to expression syntax\.$/))) {
    return translate("Mixing deprecated filter syntax with expression syntax is not supported. Convert {filter} to expression syntax.", { filter: m[1] });
  }

  // 表达式与函数
  if (text === 'Expected an array with at least one element. If you wanted a literal array, use ["literal", []].') {
    return translate('Expected an array with at least one element. If you wanted a literal array, use ["literal", []].');
  }
  if (text === 'Bare objects invalid. Use ["literal", {...}] instead.') {
    return translate('Bare objects invalid. Use ["literal", {...}] instead.');
  }
  if (text === "'undefined' value invalid. Use null instead.") {
    return translate("'undefined' value invalid. Use null instead.");
  }
  if ((m = text.match(/^invalid value of type "([^"]+)"$/))) {
    return translate('invalid value of type "{type}"', { type: translateType(m[1], translate) });
  }
  if ((m = text.match(/^'(literal|semiliteral|distance|within)' expression requires exactly one argument, but found (\d+) instead\.$/))) {
    return translate('"{name}" expression requires exactly one argument, but found {actual} instead.', { name: m[1], actual: m[2] });
  }
  if ((m = text.match(/^'(distance|within)' expression requires valid geojson object that contains polygon geometry type\.$/))) {
    return translate('"{name}" expression requires valid geojson object that contains polygon geometry type.', { name: m[1] });
  }
  if (text === "'var' expression requires exactly one string literal argument.") {
    return translate("'var' expression requires exactly one string literal argument.");
  }
  if ((m = text.match(/^Unknown variable "([^"]+)"\. Make sure "([^"]+)" has been bound in an enclosing "let" expression before using it\.$/))) {
    return translate('Unknown variable "{name}". Make sure "{name}" has been bound in an enclosing "let" expression before using it.', { name: m[1] });
  }
  if (text === "Variable names must contain only alphanumeric characters or '_'.") {
    return translate("Variable names must contain only alphanumeric characters or '_'.");
  }
  if (text === "Branch labels must be numbers or strings.") {
    return translate("Branch labels must be numbers or strings.");
  }
  if (text === "Branch labels must be unique.") {
    return translate("Branch labels must be unique.");
  }
  if (text === "Numeric branch labels must be integer values.") {
    return translate("Numeric branch labels must be integer values.");
  }
  if (text === "Global state property must be defined.") {
    return translate("Global state property must be defined.");
  }
  if (text === "Collator options argument must be an object.") {
    return translate("Collator options argument must be an object.");
  }
  if (text === "NumberFormat options argument must be an object.") {
    return translate("NumberFormat options argument must be an object.");
  }
  if (text === "NumberFormat options `currency` and `unit` are mutually exclusive") {
    return translate("NumberFormat options `currency` and `unit` are mutually exclusive");
  }
  if (text === "Cannot use collator to compare non-string types.") {
    return translate("Cannot use collator to compare non-string types.");
  }
  if ((m = text.match(/^Unknown interpolation type (.+)$/))) {
    return translate("Unknown interpolation type {type}", { type: m[1] });
  }
  if (text === "Exponential interpolation requires a numeric base.") {
    return translate("Exponential interpolation requires a numeric base.");
  }
  if (text === "Cubic bezier interpolation requires four numeric arguments with values between 0 and 1.") {
    return translate("Cubic bezier interpolation requires four numeric arguments with values between 0 and 1.");
  }
  if ((m = text.match(/^Input\/output pairs for "(interpolate|step)" expressions must be defined using literal numeric values \(not computed expressions\) for the input values\.$/))) {
    return translate('Input/output pairs for "{op}" expressions must be defined using literal numeric values (not computed expressions) for the input values.', { op: m[1] });
  }
  if ((m = text.match(/^Input\/output pairs for "(interpolate|step)" expressions must be arranged with input values in strictly ascending order\.$/))) {
    return translate('Input/output pairs for "{op}" expressions must be arranged with input values in strictly ascending order.', { op: m[1] });
  }
  if ((m = text.match(/^Type (.+) is not interpolatable\.$/))) {
    return translate("Type {type} is not interpolatable.", { type: translateType(m[1], translate) });
  }
  if (text === 'The item type argument of "array" must be one of string, number, boolean') {
    return translate('The item type argument of "array" must be one of string, number, boolean');
  }
  if (text === 'The length argument to "array" must be a positive integer literal') {
    return translate('The length argument to "array" must be a positive integer literal');
  }
  if (text === "First argument must be an image or text section.") {
    return translate("First argument must be an image or text section.");
  }
  if (text === "Formatted text type must be 'string', 'value', 'image' or 'null'.") {
    return translate("Formatted text type must be 'string', 'value', 'image' or 'null'.");
  }
  if (text === '"pitch", "bearing" and "distance-from-camera" expressions are only supported in symbol layer filters.') {
    return translate('"pitch", "bearing" and "distance-from-camera" expressions are only supported in symbol layer filters.');
  }
  if (text === '"zoom" expression may only be used as input to a top-level "step" or "interpolate" expression.') {
    return translate('"zoom" expression may only be used as input to a top-level "step" or "interpolate" expression.');
  }
  if (text === 'Only one zoom-based "step" or "interpolate" subexpression may be used in an expression.') {
    return translate('Only one zoom-based "step" or "interpolate" subexpression may be used in an expression.');
  }
  if (text === "No image name provided.") {
    return translate("No image name provided.");
  }
  if ((m = text.match(/^Could not parse (\w+) from value '([\s\S]*)'$/))) {
    return translate("Could not parse {kind} from value '{value}'", { kind: translateType(m[1], translate), value: m[2] });
  }
  if ((m = text.match(/^Could not convert (.+) to number\.$/))) {
    return translate("Could not convert {value} to number.", { value: m[1] });
  }
  if ((m = text.match(/^Invalid rgba value (.+): expected an array containing either three or four numeric values\.$/))) {
    return translate("Invalid rgba value {value}: expected an array containing either three or four numeric values.", { value: m[1] });
  }
  if ((m = text.match(/^Invalid rgba value (.+): 'r', 'g', and 'b' must be between 0 and 255\.$/))) {
    return translate("Invalid rgba value {value}: 'r', 'g', and 'b' must be between 0 and 255.", { value: m[1] });
  }
  if ((m = text.match(/^Invalid rgba value (.+): 'a' must be between 0 and 1\.$/))) {
    return translate("Invalid rgba value {value}: 'a' must be between 0 and 1.", { value: m[1] });
  }
  if ((m = text.match(/^Array index out of bounds: (-?\d+) < 0\.$/))) {
    return translate("Array index out of bounds: {index} < 0.", { index: m[1] });
  }
  if ((m = text.match(/^Array index out of bounds: (-?\d+) > (-?\d+)\.$/))) {
    return translate("Array index out of bounds: {index} > {max}.", { index: m[1], max: m[2] });
  }
  if ((m = text.match(/^Expected arguments for "(.+)" to be \(string, string\) or \(number, number\), but found \(([^,]+), ([^)]+)\) instead\.$/))) {
    return translate('Expected arguments for "{op}" to be (string, string) or (number, number), but found ({a}, {b}) instead.', {
      op: m[1],
      a: translateType(m[2], translate),
      b: translateType(m[3], translate),
    });
  }
  if ((m = text.match(/^Unknown expression "(.+)"\. If you wanted a literal array, use \["literal", \[\.\.\.\]\]\.$/))) {
    return translate('Unknown expression "{op}". If you wanted a literal array, use ["literal", [...]].', { op: m[1] });
  }
  if ((m = text.match(/^Expression name must be a string, but found (.+) instead\. If you wanted a literal array, use \["literal", \[\.\.\.\]\]\.$/))) {
    return translate('Expression name must be a string, but found {actual} instead. If you wanted a literal array, use ["literal", [...]].', {
      actual: translateTypePhrase(m[1], translate),
    });
  }
  if ((m = text.match(/^Expected at least (\d+) arguments?, but found (?:only )?(\d+)(?: instead)?\.$/))) {
    return translate("Expected at least {min} arguments, but found {actual}.", { min: m[1], actual: m[2] });
  }
  if ((m = text.match(/^Expected (\d+) or (\d+) arguments?, but found (?:only )?(\d+)(?: instead)?\.$/))) {
    return translate("Expected {a} or {b} arguments, but found {actual} instead.", { a: m[1], b: m[2], actual: m[3] });
  }
  if ((m = text.match(/^Expected (\d+) arguments?, but found (?:only )?(\d+)(?: instead)?\.$/))) {
    return translate("Expected {expected} arguments, but found {actual} instead.", { expected: m[1], actual: m[2] });
  }
  if (text === "Expected an even number of arguments.") return translate("Expected an even number of arguments.");
  if (text === "Expected an odd number of arguments.") return translate("Expected an odd number of arguments.");
  if (text === "Expected at least one argument.") return translate("Expected at least one argument.");
  if (text === "Expected one argument.") return translate("Expected one argument.");
  if (text === "Expected two arguments.") return translate("Expected two arguments.");
  if (text === "Expected two or three arguments.") return translate("Expected two or three arguments.");
  if (text === "Expected at least one branch label.") return translate("Expected at least one branch label.");
  if (text === "Expected an interpolation type expression.") return translate("Expected an interpolation type expression.");
  if (text === 'Expected an array with at least one element. If you wanted a literal array, use ["literal", [...]].') {
    return translate('Expected an array with at least one element. If you wanted a literal array, use ["literal", [...]].');
  }
  if ((m = text.match(/^Expected value to be one of (.+), but found (.+) instead\.$/))) {
    return translate("Expected value to be one of {values}, but found {actual} instead.", {
      values: m[1],
      actual: translateTypePhrase(m[2], translate),
    });
  }
  if ((m = text.match(/^Expected first argument to be of type array or string, but found (.+) instead\.?$/))) {
    return translate("Expected first argument to be of type array or string, but found {actual} instead.", {
      actual: translateTypePhrase(m[1], translate),
    });
  }
  if ((m = text.match(/^Expected second argument to be of type array or string, but found (.+) instead\.?$/))) {
    return translate("Expected second argument to be of type array or string, but found {actual} instead.", {
      actual: translateTypePhrase(m[1], translate),
    });
  }
  if ((m = text.match(/^Expected first argument to be of type boolean, string, number or null, but found (.+) instead\.?$/))) {
    return translate("Expected first argument to be of type boolean, string, number or null, but found {actual} instead.", {
      actual: translateTypePhrase(m[1], translate),
    });
  }
  if ((m = text.match(/^Expected argument of type string or array, but found (.+) instead\.?$/))) {
    return translate("Expected argument of type string or array, but found {actual} instead.", {
      actual: translateTypePhrase(m[1], translate),
    });
  }
  if ((m = text.match(/^Expected arguments of type (.+), but found \((.*)\) instead\.$/))) {
    return translate("Expected arguments of type {expected}, but found ({actual}) instead.", {
      expected: translateSignatureList(m[1], translate),
      actual: translateTypePhrase(m[2], translate),
    });
  }
  if ((m = text.match(/^Expected (.+?),? but found (.+) instead\.?$/))) {
    return translate("Expected {expected}, found {actual}", {
      expected: translateExpectedPhrase(m[1], translate),
      actual: translateTypePhrase(m[2], translate),
    });
  }
  if ((m = text.match(/^"(.+)" comparisons are not supported for type '(.+)'\.$/))) {
    return translate("\"{op}\" comparisons are not supported for type '{type}'.", { op: m[1], type: translateType(m[2], translate) });
  }
  if ((m = text.match(/^Array index must be an integer, but found (.+) instead\.$/))) {
    return translate("Array index must be an integer, but found {index} instead.", { index: m[1] });
  }
  if ((m = text.match(/^Branch labels must be integers no larger than (\d+)\.$/))) {
    return translate("Branch labels must be integers no larger than {max}.", { max: m[1] });
  }
  if ((m = text.match(/^'([^']+)' must be one of: (.+) but found ('.+') instead\.$/))) {
    return translate("'{property}' must be one of: {values} but found {actual} instead.", { property: m[1], values: m[2], actual: m[3] });
  }
  if ((m = text.match(/^Global state property must be string, but found (.+) instead\.$/))) {
    return translate("Global state property must be string, but found {actual} instead.", { actual: translateTypePhrase(m[1], translate) });
  }
  if ((m = text.match(/^Invalid data expression for "(.+)"\. Output values must be contained as literals within the expression\.$/))) {
    return translate('Invalid data expression for "{property}". Output values must be contained as literals within the expression.', { property: m[1] });
  }
  if (text === '"feature-state" data expressions are not supported with layout properties.') {
    return translate('"feature-state" data expressions are not supported with layout properties.');
  }
  if (text === '"feature-state" data expressions are not supported with filters.') {
    return translate('"feature-state" data expressions are not supported with filters.');
  }
  if (text === '"zoom" and "feature-state" expressions are not supported with cluster properties.') {
    return translate('"zoom" and "feature-state" expressions are not supported with cluster properties.');
  }
  if (text === "Feature data expressions are not supported with initial expression part of cluster properties.") {
    return translate("Feature data expressions are not supported with initial expression part of cluster properties.");
  }
  if ((m = text.match(/^"(.+)" does not support identity functions$/))) {
    return translate('"{property}" does not support identity functions', { property: m[1] });
  }
  if ((m = text.match(/^"(.+)" does not support interpolation syntax\s+Use an identity property function instead: `(.+)`\.$/))) {
    return translate('"{property}" does not support interpolation syntax. Use an identity property function instead: `{example}`.', { property: m[1], example: m[2] });
  }
  if (text === "data expressions not supported") return translate("data expressions not supported");
  if (text === "zoom expressions not supported") return translate("zoom expressions not supported");
  if (text === "array must have at least one stop") return translate("array must have at least one stop");
  if (text === "exponential functions not supported") return translate("exponential functions not supported");
  if (text === "property functions not supported") return translate("property functions not supported");
  if (text === "zoom functions not supported") return translate("zoom functions not supported");
  if (text === "stop zoom values must appear in ascending order") return translate("stop zoom values must appear in ascending order");
  if (text === "stop domain values must appear in ascending order") return translate("stop domain values must appear in ascending order");
  if (text === "stop domain values must be unique") return translate("stop domain values must be unique");
  if (text === "stop domain value must be a number, string, or boolean") return translate("stop domain value must be a number, string, or boolean");
  if (text === "expressions are not allowed in function stops.") return translate("expressions are not allowed in function stops.");
  if (text === 'identity function may not have a "stops" property') return translate('identity function may not have a "stops" property');
  if ((m = text.match(/^(.+) stop domain type must match previous stop domain type (.+)$/))) {
    return translate("{type} stop domain type must match previous stop domain type {previous}", {
      type: translateType(m[1], translate),
      previous: translateType(m[2], translate),
    });
  }
  if ((m = text.match(/^integer expected, found (.+)$/))) {
    return translate("integer expected, found {value}", { value: m[1] });
  }

  return text;
}

/**
 * 将 MapLibre style-spec 的英文校验消息转为中文，保留错误路径（如 `layers[0].paint.fill-color`）与关键标识符。
 * 未识别的消息原样返回。
 */
export function formatStyleErrorMessage(message: string, translate: Translate = t): string {
  if (!message) return message;
  if (message.includes("\n")) {
    // 字段内联错误会把同一字段的多条错误用换行合并，逐行翻译并保留各自子路径。
    return message
      .split("\n")
      .map(line => (line.trim() ? formatStyleErrorMessage(line, translate) : line))
      .join("\n");
  }
  const pathMatch = message.match(/^((?:[A-Za-z_$][A-Za-z0-9_$-]*|\[\d+\])(?:(?:\.[A-Za-z0-9_$-]+)|(?:\[\d+\]))*):\s+([\s\S]+)$/);
  if (pathMatch) {
    const [, path, detail] = pathMatch;
    const localizedDetail = formatStyleErrorDetail(detail, translate);
    if (path === "sources") {
      return translate("Sources: {{detail}}", { detail: localizedDetail });
    }
    if (path.startsWith("sources.")) {
      const rest = path.slice("sources.".length);
      const dotIndex = rest.indexOf(".");
      const id = dotIndex === -1 ? rest : rest.slice(0, dotIndex);
      const field = dotIndex === -1 ? "" : rest.slice(dotIndex + 1);
      if (!field) {
        return translate("Source '{{id}}': {{detail}}", { id, detail: localizedDetail });
      }
      return translate("Source '{{id}}' field '{{field}}': {{detail}}", {
        id,
        field,
        detail: localizedDetail,
      });
    }
    return `${path}: ${localizedDetail}`;
  }
  return formatStyleErrorDetail(message, translate);
}

/**
 * 将浏览器 JSON.parse 的常见英文语法错误转为中文，未识别时原样返回。
 * 供 JSON 代码编辑器诊断与“打开样式”错误提示复用。
 */
export function formatJsonSyntaxError(message: string, translate: Translate = t): string {
  if (!message) return message;
  let m: RegExpMatchArray | null;
  if ((m = message.match(/^Unexpected token '(.+)', .* is not valid JSON$/))) {
    return translate("Invalid JSON: unexpected token {token}", { token: `'${m[1]}'` });
  }
  if (message === "Unexpected end of JSON input") {
    return translate("Invalid JSON: unexpected end of input");
  }
  const locationMatch = message.match(/^(.+?)(?: in JSON)? at position (\d+)(?: \(line (\d+) column (\d+)\))?$/);
  if (!locationMatch) return message;
  const [, detail, position, line, column] = locationMatch;
  const detailKeyMap: Array<[string, string]> = [
    ["Expected double-quoted property name", "Invalid JSON: expected double-quoted property name"],
    ["Expected property name or '}'", "Invalid JSON: expected property name or '}'"],
    ["Expected ':' after property name", "Invalid JSON: expected ':' after property name"],
    ["Expected ',' or '}' after property value", "Invalid JSON: expected ',' or '}' after property value"],
    ["Expected ',' or ']' after array element", "Invalid JSON: expected ',' or ']' after array element"],
    ["Unexpected non-whitespace character after JSON", "Invalid JSON: unexpected non-whitespace character after JSON"],
    ["Unterminated string", "Invalid JSON: unterminated string"],
  ];
  const found = detailKeyMap.find(([prefix]) => detail === prefix);
  if (!found) return message;
  const prefix = translate(found[1]);
  if (line && column) {
    return `${prefix}${translate("(line {line}, column {column})", { line, column })}`;
  }
  return `${prefix}${translate("(position {position})", { position })}`;
}
