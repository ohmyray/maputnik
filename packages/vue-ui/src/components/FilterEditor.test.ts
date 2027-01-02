import { describe, expect, it } from "vitest";
import FilterEditor from "./FilterEditor.vue";
import { createTestContext, mountWithCordis } from "../test-utils";

const JsonCodeEditorStub = { name: "JsonCodeEditor", props: ["modelValue", "lintType", "fieldSpec"], template: "<div class='json-editor-stub' />" };

function mountFilter(props: Record<string, unknown> = {}) {
  return mountWithCordis(FilterEditor, createTestContext(), {
    props: { filter: ["all", ["==", "kind", "city"]], errors: {}, ...props },
    stubs: { JsonCodeEditor: JsonCodeEditorStub },
  });
}

describe("FilterEditor", () => {
  it("简单过滤器：渲染组合运算符、子过滤器与添加按钮", () => {
    const wrapper = mountFilter();
    const select = wrapper.find(".mut-field select");
    expect((select.element as HTMLSelectElement).value).toBe("all");
    expect(select.findAll("option").map(o => o.text())).toEqual([
      "每个过滤器都匹配",
      "没有过滤器匹配",
      "任何过滤器匹配",
    ]);

    const part = wrapper.find(".mut-single-filter");
    expect(part.exists()).toBe(true);
    expect((part.findAll("input")[0].element as HTMLInputElement).value).toBe("kind");
    expect((part.findAll("input")[1].element as HTMLInputElement).value).toBe("city");
    expect(wrapper.find("[data-wd-key='layer-filter-button']").text()).toContain("添加过滤器");
    expect(wrapper.find("[data-wd-key='layer-filter-button'] [data-icon='plus']").exists()).toBe(true);
    expect(wrapper.find(".mut-single-filter__prop").attributes("aria-label")).toBe("过滤器 1 属性");
    expect(wrapper.find(".mut-single-filter__op").attributes("aria-label")).toBe("过滤器 1 运算符");
    expect(wrapper.find(".mut-single-filter__args").attributes("aria-label")).toBe("过滤器 1 值");
    expect(wrapper.find(".mut-filter-block > button").attributes("aria-label")).toBe("删除过滤器块 1");
  });

  it("切换组合运算符、修改子过滤器、删除子过滤器与添加子过滤器", async () => {
    const wrapper = mountFilter();

    await wrapper.find(".mut-field select").setValue("any");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["any", ["==", "kind", "city"]]]);

    await wrapper.find(".mut-single-filter").findAll("input")[0].setValue("name");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([["all", ["==", "name", "city"]]]);

    await wrapper.find(".mut-filter-block > button").trigger("click");
    expect(wrapper.emitted("update:modelValue")![2]).toEqual([["all"]]);

    await wrapper.find("[data-wd-key='layer-filter-button']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![3]).toEqual([["all", ["==", "kind", "city"], ["==", "name", ""]]]);
    await wrapper.setProps({ filter: ["all", ["==", "kind", "city"], ["!has", "name"]] });
    await wrapper.vm.$nextTick();
    expect(wrapper.findAll(".mut-filter-block > button").map(button => button.attributes("aria-label"))).toEqual([
      "删除过滤器块 1",
      "删除过滤器块 2",
    ]);
    expect(wrapper.findAll(".mut-single-filter__prop").map(input => input.attributes("aria-label"))).toEqual([
      "过滤器 1 属性",
      "过滤器 2 属性",
    ]);
  });

  it("展示 `filter[idx+1]` 对应的子过滤器错误，并中文化 style-spec 错误", () => {
    const wrapper = mountFilter({
      errors: { "filter[1]": { message: "expected string for kind" } },
    });
    expect(wrapper.find(".mut-inline-error").text()).toBe("expected string for kind");

    const localized = mountFilter({
      errors: { "filter[1]": { message: "string expected, number found" } },
    });
    expect(localized.find(".mut-inline-error").text()).toBe("需要字符串，实际为数字");
  });

  it("点击 ƒ(x) 把简单过滤器升级为表达式，并切换到表达式编辑器", async () => {
    const wrapper = mountFilter();
    await wrapper.find("[data-wd-key='filter-convert-to-expression']").trigger("click");
    const emitted = wrapper.emitted("update:modelValue")![0][0] as any[];
    expect(Array.isArray(emitted)).toBe(true);
    expect(emitted).not.toEqual(["all", ["==", "kind", "city"]]);

    await wrapper.vm.$nextTick();
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);
    expect(wrapper.find(".mut-single-filter").exists()).toBe(false);
  });

  it("畸形过滤器回退表达式编辑器，不渲染可视化子过滤器也不触发渲染异常", () => {
    for (const filter of [
      ["all", { a: 1 }],
      ["all", null],
      ["all", "bad"],
      ["any", 123],
      ["none", []],
      ["all", ["all", ["==", "name", null]]],
    ]) {
      const wrapper = mountFilter({ filter });
      expect(wrapper.find(".json-editor-stub").exists()).toBe(true);
      expect(wrapper.find(".mut-single-filter").exists()).toBe(false);
      expect(wrapper.find(".mut-filter-unsupported").exists()).toBe(false);
    }
    const invalidLegacyOp = mountFilter({ filter: ["==", 123, "x"] });
    expect(invalidLegacyOp.find(".json-editor-stub").exists()).toBe(true);
    expect(invalidLegacyOp.find(".mut-single-filter").exists()).toBe(false);

    const withError = mountFilter({
      filter: ["==", 123, "x"],
      errors: { "filter[1]": { message: "string expected, number found" } },
    });
    expect(withError.find(".mut-field__error").text()).toBe("需要字符串，实际为数字");
  });

  it("嵌套过滤器：提示不支持并允许升级为表达式", async () => {
    const wrapper = mountFilter({ filter: ["all", ["any", ["==", "a", 1]]] });
    expect(wrapper.find(".mut-filter-unsupported").text()).toContain("不支持嵌套过滤器。");

    await wrapper.find(".mut-filter-unsupported button").trigger("click");
    const emitted = wrapper.emitted("update:modelValue")![0][0] as any[];
    expect(Array.isArray(emitted)).toBe(true);

    await wrapper.vm.$nextTick();
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);
  });

  it("表达式过滤器直接进入表达式编辑器，删除表达式回到默认组合过滤器", async () => {
    const expressionFilter = ["==", ["get", "kind"], "city"];
    const wrapper = mountFilter({ filter: expressionFilter });
    expect(wrapper.find(".json-editor-stub").exists()).toBe(true);
    expect(wrapper.find(".mut-single-filter").exists()).toBe(false);

    await wrapper.find("[data-wd-key='delete-expression']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["all"]]);

    await wrapper.vm.$nextTick();
    expect(wrapper.find(".mut-single-filter").exists()).toBe(true);
  });

  it("表达式模式下手动输入旧式过滤器时提示并可切回过滤器编辑器", async () => {
    const wrapper = mountFilter({ filter: ["==", ["get", "kind"], "city"] });
    await wrapper.setProps({ filter: ["==", "kind", "city"] });
    const infobox = wrapper.find(".mut-expr-infobox");
    expect(infobox.exists()).toBe(true);
    expect(infobox.text()).toContain("您输入了一个旧风格的过滤器。");

    await infobox.find("button").trigger("click");
    expect(wrapper.find(".mut-single-filter").exists()).toBe(true);
    expect(wrapper.find(".mut-expr-infobox").exists()).toBe(false);
  });
});