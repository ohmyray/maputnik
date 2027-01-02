/** 字符串首字母大写（等价于 React 版使用的 lodash.capitalize）。 */
export function capitalize(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

/** 从属性名生成可读标签，例如 `fill-color` → `Color`。 */
export function labelFromFieldName(fieldName: string): string {
  let label: string;
  const parts = fieldName.split("-");
  if (parts.length > 1) {
    label = fieldName.split("-").slice(1).join(" ");
  } else {
    label = fieldName;
  }
  return capitalize(label);
}

/** 数字感知排序比较函数。 */
export function sortNumerically(num1: string | number, num2: string | number): number {
  const a = +num1;
  const b = +num2;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** 判断值是否为 JSON 对象（排除 null 与数组），用于畸形样式容错。 */
export function isPlainObject<T>(value: T): value is T & Record<string, any> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function formatLayerId(id: unknown): string {
  if (typeof id === "string") return id === "" ? "[empty_string]" : `'${id}'`;
  if (typeof id === "number" || typeof id === "boolean") return `'${String(id)}'`;
  return "";
}

/** 轻量深比较，用于样式/过滤器等 JSON 结构。 */
export function isDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (typeof a !== "object") return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    return a.every((item, idx) => isDeepEqual(item, b[idx]));
  }

  const aKeys = Object.keys(a as Record<string, unknown>);
  const bKeys = Object.keys(b as Record<string, unknown>);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => (
    Object.prototype.hasOwnProperty.call(b, key) &&
    isDeepEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
  ));
}

/** 面向 JSON 数据的深拷贝（样式对象均为纯 JSON）。 */
export function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

let uidCounter = 0;

/**
 * 与 `string-hash` 包一致的 32 位字符串哈希（djb2 变体），
 * 用于 URL 中 `layer=<hash>~<index>` 的样式指纹校验。
 */
export function stringHash(input: string): number {
  let hash = 5381;
  let i = input.length;
  while (i) {
    hash = (hash * 33) ^ input.charCodeAt(--i);
  }
  return hash >>> 0;
}

/** 计算样式 JSON 的指纹哈希（与 React 版 `hash(JSON.stringify(style))` 一致）。 */
export function hashStyle(style: unknown): number {
  return stringHash(JSON.stringify(style));
}

/** 生成简单可读的唯一 id（用于 UI 列表 key 等非持久化场景）。 */
export function generateUid(prefix = "id"): string {
  uidCounter += 1;
  return `${prefix}-${uidCounter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}