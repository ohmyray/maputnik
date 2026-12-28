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

/**
 * 判断过滤器是否为「旧式（simple）过滤器」：转换结果为表达式（与原值不同）即为旧式过滤器。
 * 注意：函数名与 React 版 `checkIfSimpleFilter` 保持一致，返回值 true 表示用可视化过滤器面板编辑。
 */
export function checkIfSimpleFilter(filter: StyleFilter): boolean {
  if (filter.length === 1 && combiningFilterOps.includes(filter[0] as string)) {
    return true;
  }
  const expression = convertFilter(filter);
  return !isDeepEqual(expression, filter);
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