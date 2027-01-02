import { format } from "@maplibre/maplibre-gl-style-spec";
import { isPlainObject } from "./helpers";
import { replaceAccessTokens, stripAccessTokens } from "./style";
import type { StyleSpecificationWithId } from "./types";

type StyleSection = "light" | "terrain" | "sky" | "transition" | "projection";

/** 畸形分组值（字符串/数组/数字/null）在编辑时重建为干净对象，避免展开出 "0"/"1" 垃圾键。 */
function copyPropertyGroup(value: unknown): Record<string, any> {
  return isPlainObject(value) ? { ...value } : {};
}

/** 修改样式顶层字段；value 为 undefined 时删除该字段（返回新样式，不修改入参）。 */
export function setStyleProperty<K extends keyof StyleSpecificationWithId>(
  style: StyleSpecificationWithId,
  key: K,
  value: StyleSpecificationWithId[K] | undefined,
): StyleSpecificationWithId {
  const next = { ...style } as Record<string, any>;
  if (value === undefined) {
    delete next[key as string];
  } else {
    next[key as string] = value;
  }
  return next as StyleSpecificationWithId;
}

/** 修改 light / terrain / sky / transition / projection 等子对象中的一个属性。 */
export function setStyleSectionProperty(
  style: StyleSpecificationWithId,
  section: StyleSection,
  property: string,
  value: unknown,
): StyleSpecificationWithId {
  const current = copyPropertyGroup((style as any)[section]);
  if (value === undefined) {
    delete current[property];
  } else {
    current[property] = value;
  }
  return setStyleProperty(style, section as any, current as any);
}

/** 修改 metadata 中的单个属性；value 为 undefined 时删除。 */
export function setStyleMetadataProperty(
  style: StyleSpecificationWithId,
  property: string,
  value: unknown,
): StyleSpecificationWithId {
  const metadata = copyPropertyGroup(style.metadata);
  if (value === undefined) {
    delete metadata[property];
  } else {
    metadata[property] = value;
  }
  const next = { ...style };
  if (Object.keys(metadata).length === 0) {
    delete (next as any).metadata;
  } else {
    (next as any).metadata = metadata;
  }
  return next;
}

/* ------------------------------ 全局状态变量 ------------------------------ */

export type GlobalStateVariable = { key: string; value: unknown };

export function getGlobalStateVariables(style: StyleSpecificationWithId): GlobalStateVariable[] {
  const state = (style as any).state;
  // 根 state 畸形时（字符串/数组/数字/null）不能按索引展开伪变量，视为空状态；
  // 条目必须是对象（{ default: value }），原始值/null/数组条目不能显示成空白变量。
  if (!isPlainObject(state)) return [];
  return Object.entries(state)
    .filter(([, value]) => isPlainObject(value))
    .map(([key, value]: [string, any]) => ({
      key,
      value: value?.default,
    }));
}

export function formatGlobalStateValue(value: unknown): string {
  if (typeof value === "string") {
    // 与 React 版一致：纯文本字符串直接展示；可被 JSON.parse 解析的字符串（如 "123"、"true"）
    // 加引号展示，避免与数字/布尔值混淆，保证再次解析时仍保持字符串类型。
    try {
      JSON.parse(value);
    } catch {
      return value;
    }
  }
  if (value === undefined) return "";
  return JSON.stringify(value);
}

export function parseGlobalStateValue(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function setGlobalStateVariables(
  style: StyleSpecificationWithId,
  variables: GlobalStateVariable[],
): StyleSpecificationWithId {
  const state: Record<string, { default: unknown }> = {};
  for (const variable of variables) {
    const key = variable.key.trim();
    // 用 defineProperty 写入：像 __proto__ 这样的合法 key 不能触发对象原型 setter 而丢失。
    if (key !== "") Object.defineProperty(state, key, { value: { default: variable.value }, enumerable: true, writable: true, configurable: true });
  }
  const next = { ...style } as Record<string, any>;
  if (Object.keys(state).length > 0) {
    next.state = state;
  } else {
    delete next.state;
  }
  return next as StyleSpecificationWithId;
}

/* ------------------------------ 导出辅助 ------------------------------ */

/** 导出用样式：把 tokens 写回 URL，再剥离 metadata 里的 token，最后按 style-spec 格式化。 */
export function serializeExportStyle(style: StyleSpecificationWithId): string {
  return format(stripAccessTokens(replaceAccessTokens(style)) as any);
}

function stripControlChars(value: string): string {
  let result = "";
  for (const ch of value) {
    if (ch.charCodeAt(0) >= 0x20) result += ch;
  }
  return result;
}

/** 清理跨平台（Windows / macOS / Linux）文件名中的非法字符与保留名。 */
function sanitizeFileBaseName(value: string): string {
  const cleaned = stripControlChars(value)
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/[. ]+$/g, "");
  if (!cleaned) return "";
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned) ? `_${cleaned}` : cleaned;
}

/**
 * 由样式名生成导出文件名（对应 React 版 ModalExport 的 slugify 规则），
 * 并移除 Windows / macOS / Linux 文件名非法字符与 Windows 保留设备名。
 */
export function exportBaseName(style: StyleSpecificationWithId): string {
  // name 畸形（对象/数组/数字/null）时不能迭代或拼出 [object Object]，回退到样式 ID / 默认名。
  if (typeof style.name === "string" && style.name) {
    const slug = stripControlChars(style.name)
      .toLowerCase()
      .replace(/[*\-+~.()'"!:<>"/\\|?*]/g, "")
      .replace(/\s+/g, "_");
    const safeSlug = sanitizeFileBaseName(slug);
    if (safeSlug) return safeSlug;
  }
  const id = typeof style.id === "string" || typeof style.id === "number" ? String(style.id) : "";
  return sanitizeFileBaseName(id) || "style";
}

export type ExportHtmlOptions = { maplibreVersion?: string };

/** 生成独立可打开的 HTML 地图（对应 React 版 ModalExport 的 Create HTML）。 */
export function createExportHtml(style: StyleSpecificationWithId, options: ExportHtmlOptions = {}): string {
  const version = options.maplibreVersion ?? "6.23.1";
  const tokenStyle = serializeExportStyle(style);
  // 避免样式内容中的 </script> 提前闭合内联脚本；把 < 转为等价 JSON 的 Unicode 转义。
  const embeddedStyle = tokenStyle.replace(/</g, "\\u003c");
  const title = (typeof style.name === "string" && style.name ? style.name : "Map")
    .replace(/[<>&]/g, ch => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[ch] ?? ch));
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <meta name="viewport" content="initial-scale=1,maximum-scale=1,user-scalable=no" />
  <link href="https://unpkg.com/maplibre-gl@${version}/dist/maplibre-gl.css" rel="stylesheet" />
  <style>
    body { margin: 0; padding: 0; }
    #map { position: absolute; top: 0; bottom: 0; width: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script type="module">
    import { Map as MaplibreMap, NavigationControl } from "https://unpkg.com/maplibre-gl@${version}/dist/maplibre-gl.mjs";
    const map = new MaplibreMap({
      container: "map",
      style: ${embeddedStyle},
    });
    map.addControl(new NavigationControl());
  </script>
</body>
</html>
`;
}