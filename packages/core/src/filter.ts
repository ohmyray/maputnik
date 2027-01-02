import { convertFilter, migrate } from "@maplibre/maplibre-gl-style-spec";
import type {
  ExpressionSpecification,
  LegacyFilterSpecification,
  StyleSpecification,
} from "@maplibre/maplibre-gl-style-spec";
import { isDeepEqual } from "./helpers";
import { getFilterOperators } from "./spec";

export type StyleFilter = LegacyFilterSpecification | ExpressionSpecification;

export const combiningFilterOps = ["all", "any", "none"];
export const setFilterOps = ["in", "!in"];
export const otherFilterOps = getFilterOperators().filter(op => !combiningFilterOps.includes(op));

/** 过滤器的默认值。 */
export const defaultFilter = ["all"] as StyleFilter;

/**
 * 把任意过滤器规范化为 `[combiningOp, ...parts]` 的组合过滤器形态；
 * 不是组合过滤器时整体作为 `all` 的一个子项。
 */
export function combiningFilter(filter?: any): any[] {
  const value = filter || ["all"];

  if (!Array.isArray(value)) {
    return value;
  }

  let combiningOp = value[0];
  let filters = value.slice(1);

  if (combiningFilterOps.indexOf(combiningOp) < 0) {
    combiningOp = "all";
    filters = [value.slice(0)];
  }

  return [combiningOp, ...filters];
}

function createStyleFromFilter(filter: StyleFilter): StyleSpecification {
  return {
    version: 8,
    name: "Empty Style",
    metadata: { "maputnik:renderer": "mlgljs" },
    sources: {
      tmp: {
        type: "geojson",
        data: "",
      },
    },
    sprite: "",
    glyphs: "https://orangemug.github.io/font-glyphs/glyphs/{fontstack}/{range}.pbf",
    layers: [
      {
        id: "tmp",
        type: "fill",
        source: "tmp",
        filter: filter,
      },
    ],
  };
}

/** 通过 style-spec 的 migrate 把旧式过滤器升级为表达式过滤器。 */
export function migrateFilter(filter: StyleFilter): StyleFilter {
  return (migrate(createStyleFromFilter(filter) as any).layers[0] as any).filter;
}

function isLegacyFilterPart(part: any): boolean {
  if (!Array.isArray(part) || typeof part[0] !== "string") return false;
  if (combiningFilterOps.includes(part[0])) {
    return part.slice(1).every(isLegacyFilterPart);
  }
  if (!otherFilterOps.includes(part[0])) return false;
  // 旧式过滤器的属性名必须是字符串，参数必须是字符串/数字/布尔字面量（不接受 null 或表达式数组）。
  if (typeof part[1] !== "string") return false;
  return part.slice(2).every((arg: unknown) => ["string", "number", "boolean"].includes(typeof arg));
}

/**
 * 判断过滤器是否为「旧式（simple）过滤器」：结构上必须是合法的旧式组合/单条过滤器，
 * 或能被 style-spec 稳定转换的旧式写法。`has` / `!has` 在旧式与表达式语法中完全相同，
 * 因此按操作符结构识别。
 * 注意：style-spec 的 `convertFilter` 对部分畸形输入（如 `["all", null]`）会返回 `true`，
 * 不能仅凭“转换结果与原值不同”就判定为旧式过滤器，否则会交给可视化面板并触发渲染异常。
 * 函数名与 React 版 `checkIfSimpleFilter` 保持一致，返回值 true 表示用可视化过滤器面板编辑。
 */
export function checkIfSimpleFilter(filter: StyleFilter): boolean {
  if (!Array.isArray(filter) || filter.length === 0) return false;
  if (filter.length === 1 && combiningFilterOps.includes(filter[0] as string)) {
    return true;
  }
  if (hasCombiningFilter(filter)) {
    // 至少包含一个子项时，只有每个子项都是合法旧式过滤器（含嵌套组合）才继续用可视化面板编辑；
    // 畸形子项（对象 / null / 非字符串属性名 / 非字面量参数等）一律回退表达式编辑器保留原值。
    return filter.length > 1 && filter.slice(1).every(isLegacyFilterPart);
  }
  if (isLegacyFilterPart(filter)) return true;
  const op = filter[0];
  // 旧式运算符开头但结构非法（如 ["==", 123, "x"]）不是旧式过滤器，也不应误交给可视化面板。
  if (typeof op === "string" && otherFilterOps.includes(op)) return false;
  const expression = convertFilter(filter);
  return Array.isArray(expression) && !isDeepEqual(expression, filter);
}

export function hasCombiningFilter(filter: any): boolean {
  return combiningFilterOps.indexOf(filter[0]) >= 0;
}

export function hasNestedCombiningFilter(filter: any): boolean {
  if (hasCombiningFilter(filter)) {
    return filter.slice(1)
      .map((f: any) => hasCombiningFilter(f))
      .filter((f: boolean) => f === true).length > 0;
  }
  return false;
}

/** 更新组合过滤器中第 `partIndex` 项（0 为组合运算符本身）。 */
export function setFilterPart(filter: any, partIndex: number, newPart: any): any[] {
  const next = combiningFilter(filter).slice(0) as any[];
  next[partIndex] = newPart;
  return next;
}

/** 删除组合过滤器中的第 `idx` 个子项（对应 React 版 deleteFilterItem 的 idx 从 0 计）。 */
export function deleteFilterItem(filter: any, idx: number): any[] {
  const next = combiningFilter(filter).slice(0) as any[];
  next.splice(idx + 1, 1);
  return next;
}

/** 追加一个默认子过滤器 `["==", "name", ""]`。 */
export function addFilterItem(filter: any): any[] {
  const next = combiningFilter(filter).slice(0) as any[];
  next.push(["==", "name", ""]);
  return next;
}

/** 把单条过滤器参数的字符串解析为数字 / 布尔值（解析失败保持字符串）。 */
export function parseFilterValue(v: string | boolean | number): string | boolean | number {
  if (typeof v !== "string") return v;
  let out: string | number = v;
  if (v !== "" && !isNaN(v as unknown as number)) {
    out = parseFloat(v);
  }
  if (typeof out === "string") {
    if (/^\s*true\s*$/.test(out)) return true;
    if (/^\s*false\s*$/.test(out)) return false;
  }
  return out;
}

/**
 * 根据「属性名 + 运算符 + 参数」生成单条过滤器（对应 SingleFilterEditor.onFilterPartChanged）。
 * `has` / `!has` 不带参数；其余运算符参数为空时补一个空字符串。
 */
export function buildSingleFilter(
  filterOp: string,
  propertyName: string,
  filterArgs: Array<string | boolean | number>,
): any[] {
  if (filterOp === "has" || filterOp === "!has") {
    return [filterOp, propertyName];
  }
  const args = filterArgs.length === 0 ? [""] : filterArgs;
  return [filterOp, propertyName, ...args.map(parseFilterValue)];
}