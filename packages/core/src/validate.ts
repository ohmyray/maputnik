import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";
import { cloneJson } from "./helpers";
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
  if (style && style.layers) {
    const foundLayers = new Map<string, boolean>();
    style.layers.forEach((layer, index) => {
      if (layer.id === "" && foundLayers.has(layer.id)) {
        layerErrors.push({
          message: `layers[${index}]: duplicate layer id [empty_string], previously used`,
        });
      }
      foundLayers.set(layer.id, true);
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

    const layerMatch = message.match(/layers\[(\d+)\]\.(?:(\S+)\.)?(\S+): (.*)/);
    if (layerMatch) {
      const [, index, group, property, propMessage] = layerMatch;
      const key = (group && property) ? [group, property].join(".") : property;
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
export function buildDirtyStyle(
  style: StyleSpecificationWithId,
  validationErrors: ValidationErrorLike[],
): StyleSpecificationWithId | undefined {
  if (!validationErrors || validationErrors.length === 0) {
    return undefined;
  }

  const dirtyStyle = cloneJson(style);

  for (const error of validationErrors) {
    const { message } = error;
    if (!message) continue;
    try {
      const objPath = message.split(":")[0];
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
      errorData[error.parsed.data.key] = {
        message: error.parsed.data.message,
      };
    }
  }
  return errorData;
}