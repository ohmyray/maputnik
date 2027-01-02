import { describe, expect, it } from "vitest";
import {
  addFilterItem,
  buildSingleFilter,
  checkIfSimpleFilter,
  combiningFilter,
  deleteFilterItem,
  hasNestedCombiningFilter,
  migrateFilter,
  otherFilterOps,
  parseFilterValue,
  setFilterPart,
} from "./filter";

describe("filter 纯逻辑", () => {
  it("combiningFilter 规范化组合过滤器", () => {
    expect(combiningFilter(undefined)).toEqual(["all"]);
    expect(combiningFilter(["any", ["==", "a", 1]])).toEqual(["any", ["==", "a", 1]]);
    expect(combiningFilter(["==", "a", 1])).toEqual(["all", ["==", "a", 1]]);
  });

  it("checkIfSimpleFilter 区分旧式过滤器与表达式", () => {
    expect(checkIfSimpleFilter(["all"])).toBe(true);
    expect(checkIfSimpleFilter(["all", ["==", "class", "water"]])).toBe(true);
    expect(checkIfSimpleFilter(["==", "class", "water"] as any)).toBe(true);
    expect(checkIfSimpleFilter(["match", ["get", "class"], ["water"], true, false] as any)).toBe(false);
    // has / !has 转换成表达式后与旧式写法一致，仍应留在可视化面板编辑
    expect(checkIfSimpleFilter(["all", ["has", "kind"]])).toBe(true);
    expect(checkIfSimpleFilter(["all", ["!has", "kind"]])).toBe(true);
    expect(checkIfSimpleFilter(["all", ["has", "kind"], ["==", "class", "water"]])).toBe(true);
    expect(checkIfSimpleFilter(["all", ["has", ["get", "kind"]]] as any)).toBe(false);
    expect(checkIfSimpleFilter(["all", ["==", ["get", "kind"], "water"]] as any)).toBe(false);
  });

  it("checkIfSimpleFilter 对畸形过滤器回退表达式编辑器而非误判为旧式过滤器", () => {
    const invalidFilters: any[] = [
      [],
      null,
      "bad",
      {},
      123,
      { a: 1 },
      ["all", { a: 1 }],
      ["all", null],
      ["all", "bad"],
      ["any", 123],
      ["none", []],
      ["all", ["all", { a: 1 }]],
      ["all", ["==", 123, "x"]],
      ["all", ["==", "name", {}]],
      ["all", ["all", ["==", "name", null]]],
      ["all", ["in", "name", "a", null]],
      ["==", 123, "x"],
      ["==", "name", {}],
    ];
    for (const filter of invalidFilters) {
      expect(checkIfSimpleFilter(filter)).toBe(false);
    }
    // 合法旧式过滤器（含嵌套组合与 has / !has）仍使用可视化面板
    expect(checkIfSimpleFilter(["all", ["all", ["==", "a", 1]]])).toBe(true);
    expect(checkIfSimpleFilter(["all", ["has", "kind"]])).toBe(true);
  });

  it("hasNestedCombiningFilter 检测嵌套组合过滤器", () => {
    expect(hasNestedCombiningFilter(["all", ["==", "a", 1]])).toBe(false);
    expect(hasNestedCombiningFilter(["all", ["any", ["==", "a", 1]]])).toBe(true);
  });

  it("setFilterPart / deleteFilterItem / addFilterItem 均返回新数组", () => {
    const filter = ["all", ["==", "a", 1]] as any;
    const changed = setFilterPart(filter, 0, "any");
    expect(changed).toEqual(["any", ["==", "a", 1]]);
    expect(filter[0]).toBe("all");

    expect(setFilterPart(filter, 1, ["<=", "b", 2])).toEqual(["all", ["<=", "b", 2]]);

    const added = addFilterItem(filter);
    expect(added).toHaveLength(3);
    expect(added[2]).toEqual(["==", "name", ""]);

    expect(deleteFilterItem(added, 0)).toEqual(["all", ["==", "name", ""]]);
    expect(deleteFilterItem(added, 1)).toEqual(["all", ["==", "a", 1]]);
  });

  it("migrateFilter 把旧式过滤器升级为表达式", () => {
    // 单个子项时 migrate 会直接返回表达式本身
    const migrated = migrateFilter(["all", ["==", "class", "water"]]);
    expect(migrated).toEqual(["==", ["get", "class"], "water"]);

    const nested = migrateFilter(["all", ["==", "a", 1], ["==", "b", 2]]);
    expect(nested[0]).toBe("all");
    expect(nested[1]).toEqual(["==", ["get", "a"], 1]);
    expect(nested[2]).toEqual(["==", ["get", "b"], 2]);
  });

  it("parseFilterValue 解析数字与布尔值", () => {
    expect(parseFilterValue("12")).toBe(12);
    expect(parseFilterValue("1.5")).toBe(1.5);
    expect(parseFilterValue(" true ")).toBe(true);
    expect(parseFilterValue("false")).toBe(false);
    expect(parseFilterValue("")).toBe("");
    expect(parseFilterValue("water")).toBe("water");
  });

  it("buildSingleFilter 生成单条过滤器", () => {
    expect(buildSingleFilter("==", "class", ["12"])).toEqual(["==", "class", 12]);
    expect(buildSingleFilter("has", "name", [])).toEqual(["has", "name"]);
    expect(buildSingleFilter("in", "class", ["a", "b"])).toEqual(["in", "class", "a", "b"]);
    expect(buildSingleFilter("==", "name", [])).toEqual(["==", "name", ""]);
  });

  it("otherFilterOps 不含组合运算符", () => {
    expect(otherFilterOps).not.toContain("all");
    expect(otherFilterOps).toContain("==");
    expect(otherFilterOps).toContain("has");
  });
});