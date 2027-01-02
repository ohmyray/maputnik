import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import { cloneJson, isPlainObject } from "./helpers";
import type { MappedError, MappedLayerErrors, StyleSpecificationWithId } from "./types";

/**
 * 本文件从 React 版 `App.tsx` 的 `onStyleChanged` 中抽出样式校验与错误映射逻辑，
 * 便于 Vue 版、CLI 或其他宿主复用。
 */

export type ValidationErrorLike = { message: string };

/**
 * 把 validateStyleMin 的原始错误（外加空 id 重复图层的特殊错误）映射为界面可用的错误结构。
 */
export function mapValidationErrors(
  style: Pick<StyleSpecification, "layers"> | undefined,
  errors: ValidationErrorLike[],
): MappedError[] {
  const layerErrors: ValidationErrorLike[] = [];
  if (style && Array.isArray(style.layers)) {
    const foundLayers = new Map<unknown, boolean>();
    style.layers.forEach((layer, index) => {
      if (!layer || typeof layer !== "object" || Array.isArray(layer)) return;
      const id = (layer as any).id;
      if (id === "" && foundLayers.has(id)) {
        layerErrors.push({
          message: `layers[${index}]: duplicate layer id [empty_string], previously used`,
        });
      }
      foundLayers.set(id, true);
    });
  }

  return layerErrors.concat(errors).map((error) => {
    const message = error.message;

    // 特例：重复图层 id
    const dupMatch = message.match(/layers\[(\d+)\]: (duplicate layer id "?(.*)"?, previously used)/);
    if (dupMatch) {
      const [, index, dupMessage] = dupMatch;
      return {
        message,
        parsed: {
          type: "layer" as const,
          data: {
            index: parseInt(index, 10),
            key: "id",
            message: dupMessage,
          },
        },
      };
    }

    // 特例：无效 source
    const invalidSourceMatch = message.match(/layers\[(\d+)\]: (source "(?:.*)" not found)/);
    if (invalidSourceMatch) {
      const [, index, sourceMessage] = invalidSourceMatch;
      return {
        message,
        parsed: {
          type: "layer" as const,
          data: {
            index: parseInt(index, 10),
            key: "source",
            message: sourceMessage,
          },
        },
      };
    }

    // 特例：图层根级结构错误（畸形/缺字段图层）：
    // 映射为 layer 级错误便于底部错误栏定位并切换图层，常见必填字段映射到具体 key 供字段内联展示。
    const layerRootMatch = message.match(/^layers\[(\d+)\]: ([\s\S]*)$/);
    if (layerRootMatch) {
      const [, index, rootMessage] = layerRootMatch;
      let key = "";
      if (/^missing required property "id"/.test(rootMessage)) key = "id";
      else if (/^either "type" or "ref" is required/.test(rootMessage)) key = "type";
      else if (/^missing required property "source"/.test(rootMessage)) key = "source";
      return {
        message,
        parsed: {
          type: "layer" as const,
          data: {
            index: parseInt(index, 10),
            key,
            message: rootMessage,
          },
        },
      };
    }

    // 校验错误路径可能嵌套到 stops / 表达式参数 / 嵌套过滤器：
    // -(layout|paint).<prop>.stops[0][0] / <prop>[3][1] 归一为字段 key，剩余路径保留在消息里；
    // - filter[1][0] 归一为具体过滤器行的 key `filter[1]`，剩余路径保留在消息里。
    const layerMatch = message.match(/^layers\[(\d+)\]\.([^:]+): ([\s\S]*)$/);
    if (layerMatch) {
      const [, index, rawPath, rawMessage] = layerMatch;
      let key = rawPath;
      let propMessage = rawMessage;
      const fieldMatch = rawPath.match(/^(paint|layout)\.([A-Za-z0-9_-]+)(.*)$/);
      const filterMatch = rawPath.match(/^filter(\[\d+\])(.*)$/);
      if (fieldMatch) {
        const [, group, property, rest] = fieldMatch;
        key = `${group}.${property}`;
        const suffix = rest.replace(/^\./, "");
        if (suffix) propMessage = `${suffix}: ${rawMessage}`;
      } else if (filterMatch) {
        const [, filterIndex, rest] = filterMatch;
        key = `filter${filterIndex}`;
        const suffix = rest.replace(/^\./, "");
        if (suffix) propMessage = `${suffix}: ${rawMessage}`;
      }
      return {
        message,
        parsed: {
          type: "layer" as const,
          data: {
            index: parseInt(index, 10),
            key,
            message: propMessage,
          },
        },
      };
    }

    return { message };
  });
}

/**
 * style-spec 的 `isObjectLiteral()` 通过 `value.constructor === Object` 判断纯对象，
 * 当 `state` / `font-faces` 这类映射自身拥有 `constructor` 键时会被误判为非普通对象。
 * 校验前把自有 `constructor` 键改名为临时安全键，校验后再把错误消息里的路径还原。
 */
function normalizeValidationMap(value: unknown): { value: unknown; renamedKey?: string } {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return { value };
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return { value };
  }
  const source = value as Record<string, unknown>;
  const hasOwn = (target: object, key: string) => Object.prototype.hasOwnProperty.call(target, key);
  if (proto === Object.prototype && !hasOwn(source, "constructor")) {
    return { value };
  }
  let placeholder: string | undefined;
  if (hasOwn(source, "constructor")) {
    placeholder = "__maputnik_validation_constructor__";
    while (hasOwn(source, placeholder)) placeholder += "_";
  }
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    Object.defineProperty(copy, key === "constructor" ? placeholder! : key, {
      value: source[key],
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return { value: copy, renamedKey: placeholder };
}

/** 校验样式并返回映射后的错误列表与原始校验错误。 */
export function validateStyle(style: StyleSpecification): {
  errors: MappedError[];
  validationErrors: ValidationErrorLike[];
} {
  const validationStyle: Record<string, unknown> = { ...(style as any) };
  const renamedKeys: string[] = [];
  for (const key of ["state", "font-faces"] as const) {
    if (!Object.prototype.hasOwnProperty.call(validationStyle, key)) continue;
    const normalized = normalizeValidationMap(validationStyle[key]);
    validationStyle[key] = normalized.value;
    if (normalized.renamedKey) renamedKeys.push(normalized.renamedKey);
  }
  const rawErrors = ((validateStyleMin(validationStyle as any) || []) as ValidationErrorLike[]);
  const validationErrors = renamedKeys.length === 0
    ? rawErrors
    : rawErrors.map(error => {
      let message = error.message;
      for (const placeholder of renamedKeys) {
        if (message.includes(placeholder)) message = message.split(placeholder).join("constructor");
      }
      return message === error.message ? error : { ...error, message };
    });
  return {
    errors: mapValidationErrors(style, validationErrors),
    validationErrors,
  };
}

/** 按 `a.b[0].c` 形式的路径删除对象属性（等价于 lodash unset 的最小实现）。 */
export function unsetPath(target: any, path: string): void {
  const segments = path
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(segment => segment !== "");
  if (segments.length === 0) return;

  let current = target;
  for (let i = 0; i < segments.length - 1; i++) {
    if (current === null || current === undefined) return;
    current = current[segments[i]];
  }
  if (current !== null && current !== undefined) {
    delete current[segments[segments.length - 1]];
  }
}

/**
 * 生成可交给地图渲染的“干净样式”：拷贝样式并移除校验失败的属性路径，
 * 避免一个属性写错导致整张地图无法渲染（对应 App.tsx 中的 dirtyMapStyle）。
 */
const ROOT_SECTIONS = ["light", "terrain", "sky", "transition", "projection"] as const;

/**
 * style-spec 对 light / terrain / sky 等根级子对象的字段错误不会带上容器前缀
 * （例如 `position: array expected, string found`、`exaggeration: ...`）。
 * 这里根据错误路径首段定位实际拥有该字段的根级子对象，供预览副本剔除整个无效子对象。
 */
function rootSectionsOwningPath(style: Record<string, any>, objPath: string): string[] {
  const first = objPath.split(/[.[]/)[0];
  if (!first) return [];
  return ROOT_SECTIONS.filter((section) => {
    const value = style[section];
    return isPlainObject(value) && Object.prototype.hasOwnProperty.call(value, first);
  });
}

export function buildDirtyStyle(
  style: StyleSpecificationWithId,
  validationErrors: ValidationErrorLike[],
): StyleSpecificationWithId | undefined {
  if (!validationErrors || validationErrors.length === 0) {
    return undefined;
  }

  const dirtyStyle = cloneJson(style);
  const invalidLayers = new Set<number>();
  let invalidLayersRoot = false;
  const invalidSources = new Set<string>();
  let invalidSourcesRoot = false;
  let invalidVersionRoot = false;
  const invalidRootFields = new Set<string>();
  const invalidRootSections = new Set<string>();
  const sourceKeys = isPlainObject(dirtyStyle.sources)
    ? Object.keys(dirtyStyle.sources).sort((a, b) => b.length - a.length)
    : [];

  for (const error of validationErrors) {
    const { message } = error;
    if (!message) continue;
    if (/^missing required property "sources"$/.test(message)) {
      invalidSourcesRoot = true;
      continue;
    }
    if (/^missing required property "version"$/.test(message)) {
      invalidVersionRoot = true;
      continue;
    }
    // 根级 layers 结构错误（null / 对象 / 原始值 / 缺失）无法逐层修复，预览时改用空数组兜底。
    if (/^missing required property "layers"$/.test(message) || /^layers:\s/.test(message)) {
      invalidLayersRoot = true;
      continue;
    }
    try {
      const objPath = message.split(":")[0];
      if (objPath === "version") {
        invalidVersionRoot = true;
        continue;
      }
      // 根级 sources 结构错误（null / 数组等）无法逐项修复，预览时改用空对象兜底。
      if (objPath === "sources") {
        invalidSourcesRoot = true;
        continue;
      }
      // 任一 source 根级或字段错误：预览副本直接剔除该 source，随后同时剔除引用它的图层。
      if (objPath.startsWith("sources.")) {
        const rest = objPath.slice("sources.".length);
        const matched = sourceKeys.find(key => rest === key || rest.startsWith(`${key}.`));
        const sourceId = matched ?? rest.split(".")[0];
        if (sourceId) invalidSources.add(sourceId);
        else invalidSourcesRoot = true;
        continue;
      }
      // 结构性错误无法靠移除属性修复，预览时直接跳过该图层（原样式与错误列表保持不变）。
      const rootLayerMatch = objPath.match(/^layers\[(\d+)\]$/);
      if (rootLayerMatch) {
        const body = message.slice(objPath.length + 1).trim();
        if (
          /^object expected,/.test(body)
          || /^missing required property "id"/.test(body)
          || /^either "type" or "ref" is required/.test(body)
          || /^missing required property "source"/.test(body)
          || /^source ".*" not found$/.test(body)
        ) {
          invalidLayers.add(parseInt(rootLayerMatch[1], 10));
          continue;
        }
        console.warn(`Unable to resolve error path: ${message}`);
        continue;
      }
      // 根级子对象（light / terrain / sky / transition / projection）的字段错误：
      // 预览副本移除整个无效子对象，避免引擎因单个字段错误拒绝整份样式；
      // 原样式与错误列表保持不变。
      const rootKey = objPath.split(/[.[]/)[0];
      if (rootKey !== "layers" && rootKey !== "sources") {
        if ((ROOT_SECTIONS as readonly string[]).includes(rootKey)) {
          invalidRootSections.add(rootKey);
          continue;
        }
        // 其余根级字段（version 已单独处理；name / center / zoom / sprite / glyphs 等）：
        // 出现校验错误时从预览副本删除该字段，让引擎按默认值渲染而不是报错。
        if (rootKey && invalidRootFields.has(rootKey)) continue;
        if (rootKey && Object.prototype.hasOwnProperty.call(dirtyStyle, rootKey)) {
          invalidRootFields.add(rootKey);
          delete (dirtyStyle as any)[rootKey];
          continue;
        }
        // 无容器前缀的根子对象字段（如 light.position、terrain.source、sky.sky-color）：
        // 按实际拥有该字段的根子对象定位并移除，避免残留在预览样式里触发引擎校验失败。
        const owningSections = rootSectionsOwningPath(dirtyStyle, objPath);
        if (owningSections.length > 0) {
          for (const section of owningSections) invalidRootSections.add(section);
          continue;
        }
      }
      const typePathMatch = objPath.match(/^layers\[(\d+)\]\.type$/);
      if (typePathMatch) {
        invalidLayers.add(parseInt(typePathMatch[1], 10));
      }
      // 错误可能嵌套得很深，例如 'layers[0].filter[1][1][0]'，只取到图层属性这一级
      const match = objPath.match(/^\S+?\[\d+\]\.[^[]+/);
      if (match) {
        unsetPath(dirtyStyle, match[0]);
      } else {
        console.warn(`Unable to resolve error path: ${message}`);
      }
    } catch (err) {
      console.warn(`${message} ${err}`);
    }
  }

  if (invalidVersionRoot) {
    (dirtyStyle as any).version = 8;
  }
  for (const section of invalidRootSections) {
    delete (dirtyStyle as any)[section];
  }

  if (invalidSourcesRoot || !isPlainObject(dirtyStyle.sources)) {
    (dirtyStyle as any).sources = {};
  } else if (invalidSources.size > 0) {
    const sources = dirtyStyle.sources as Record<string, unknown>;
    for (const sourceId of invalidSources) delete sources[sourceId];
  }

  if (invalidLayersRoot || !Array.isArray(dirtyStyle.layers)) {
    dirtyStyle.layers = [];
  } else {
    const validSourceIds = new Set(
      isPlainObject(dirtyStyle.sources) ? Object.keys(dirtyStyle.sources) : [],
    );
    dirtyStyle.layers = dirtyStyle.layers.filter((layer, index) => {
      if (invalidLayers.has(index)) return false;
      if (!isPlainObject(layer)) return false;
      if (layer.type === "background") return true;
      if (typeof layer.type !== "string" || typeof layer.source !== "string") return false;
      return validSourceIds.has(layer.source);
    });
  }

  return dirtyStyle;
}

/** 提取某个图层的全部错误，key 形如 `paint.fill-color` / `id` / `source`。 */
export function collectLayerErrors(errors: MappedError[], layerIndex: number): MappedLayerErrors {
  const errorData: MappedLayerErrors = {};
  for (const error of errors || []) {
    if (
      error.parsed &&
      error.parsed.type === "layer" &&
      error.parsed.data.index === layerIndex
    ) {
      const { key, message } = error.parsed.data;
      const existing = errorData[key];
      if (!existing) {
        errorData[key] = { message };
      } else {
        // 同一字段可能有多个停止点/子路径错误，全部保留供字段内联展示；
        // 错误消息自身可能包含换行（如分类函数提示），按完整消息边界去重。
        const merged = existing.message;
        const duplicate = merged === message
          || merged.startsWith(`${message}\n`)
          || merged.endsWith(`\n${message}`)
          || merged.includes(`\n${message}\n`);
        if (!duplicate) existing.message += `\n${message}`;
      }
    }
  }
  return errorData;
}