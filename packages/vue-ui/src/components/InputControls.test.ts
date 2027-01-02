import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import ArrayInput from "./ArrayInput.vue";
import DynamicArrayInput from "./DynamicArrayInput.vue";
import VariableAnchorOffsetCollectionInput from "./VariableAnchorOffsetCollectionInput.vue";
import AutocompleteInput from "./AutocompleteInput.vue";
import UrlInput from "./UrlInput.vue";

describe("对齐 React InputSpec 的输入控件", () => {
  it("ArrayInput：定长数组只有全部填写才提交完整数组，否则提交 undefined", async () => {
    const wrapper = mount(ArrayInput, {
      props: { modelValue: undefined, length: 2, type: "number", defaultValue: [0, 0] },
    });
    const inputs = wrapper.findAll("[data-wd-key^='array-input:']");
    expect(inputs).toHaveLength(2);
    expect(inputs[0].attributes("placeholder")).toBe("0");
    expect(inputs[1].attributes("placeholder")).toBe("0");
    expect(inputs[0].attributes("aria-label")).toBe("值 1");
    expect(inputs[1].attributes("aria-label")).toBe("值 2");

    await inputs[0].setValue("5");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([undefined]);
    await inputs[1].setValue("6");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([[5, 6]]);

    const controlled = mount(ArrayInput, {
      props: { modelValue: [1, 2], length: 2, type: "number" },
    });
    const controlledInputs = controlled.findAll(".mut-number-input");
    await controlledInputs[0].setValue("");
    expect(controlled.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);
    await controlled.setProps({ modelValue: undefined });
    await controlledInputs[0].setValue("5");
    expect(controlled.emitted("update:modelValue")!.at(-1)).toEqual([[5, 2]]);
  });

  it("ArrayInput：定长数组中的畸形元素按空槽处理，不显示 [object Object]，编辑后写回干净数组", async () => {
    const strings = mount(ArrayInput, {
      props: { modelValue: ["a", { x: 1 }, 42], length: 3, type: "string" },
    });
    const inputs = strings.findAll("input");
    expect(inputs.map(input => (input.element as HTMLInputElement).value)).toEqual(["a", "", ""]);
    await inputs[1].setValue("b");
    expect(strings.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);
    await inputs[2].setValue("c");
    expect(strings.emitted("update:modelValue")!.at(-1)).toEqual([["a", "b", "c"]]);

    const numbers = mount(ArrayInput, {
      props: { modelValue: [{ x: 1 }, 2], length: 2, type: "number" },
    });
    const numberInputs = numbers.findAll(".mut-number-input");
    expect(numberInputs.map(input => (input.element as HTMLInputElement).value)).toEqual(["", "2"]);
    await numberInputs[0].setValue("1");
    expect(numbers.emitted("update:modelValue")!.at(-1)).toEqual([[1, 2]]);
  });

  it("DynamicArrayInput：按类型追加/删除，删空发送 undefined，maxLength 限制添加", async () => {
    const wrapper = mount(DynamicArrayInput, {
      props: { modelValue: [1, 2], type: "number" },
    });
    expect(wrapper.find("[data-wd-key='dynamic-array-remove:0'] [data-icon='x']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='dynamic-array-remove:0']").attributes("aria-label")).toBe("移除数组项目 1");
    expect(wrapper.find("[data-wd-key='dynamic-array-add'] [data-icon='plus']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='dynamic-array-item:0'] input").attributes("aria-label")).toBe("值 1");
    await wrapper.find("[data-wd-key='dynamic-array-add']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([[1, 2, 0]]);

    await wrapper.find("[data-wd-key='dynamic-array-remove:0']").trigger("click");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual([[2]]);

    await wrapper.setProps({ modelValue: [1] });
    await wrapper.find("[data-wd-key='dynamic-array-remove:0']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);

    const limited = mount(DynamicArrayInput, {
      props: { modelValue: [1, 2, 3, 4], type: "number", maxLength: 4 },
    });
    expect(limited.find("[data-wd-key='dynamic-array-add']").exists()).toBe(false);

    const color = mount(DynamicArrayInput, { props: { type: "color" } });
    await color.find("[data-wd-key='dynamic-array-add']").trigger("click");
    expect(color.emitted("update:modelValue")![0]).toEqual([["#000000"]]);

    const strings = mount(DynamicArrayInput, {
      props: { modelValue: ["https://x/a.mp4", { x: 1 }, 42], type: "string" },
    });
    expect(strings.findAll(".mut-dynamic-array__row input").map(input => (input.element as HTMLInputElement).value))
      .toEqual(["https://x/a.mp4", "", ""]);
  });

  it("DynamicArrayInput 数字畸形项：空槽显示，添加/编辑/删除写回干净数组", async () => {
    const wrapper = mount(DynamicArrayInput, {
      props: { modelValue: [1, "bad", 4, true, { x: 1 }], type: "number" },
    });
    expect(wrapper.findAll(".mut-number-input").map(input => (input.element as HTMLInputElement).value))
      .toEqual(["1", "", "4", "", ""]);
    await wrapper.find("[data-wd-key='dynamic-array-add']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([[1, 4, 0]]);

    await wrapper.setProps({ modelValue: [1, "bad", 4, true] });
    await wrapper.findAll(".mut-number-input")[2].setValue("7");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([[1, 7]]);

    const emittedBeforeClear = wrapper.emitted("update:modelValue")!.length;
    await wrapper.findAll(".mut-number-input")[0].setValue("");
    expect(wrapper.emitted("update:modelValue")!.length).toBe(emittedBeforeClear);

    await wrapper.setProps({ modelValue: [1, "bad", 4] });
    await wrapper.find("[data-wd-key='dynamic-array-remove:1']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([[1, 4]]);
  });

  it("DynamicArrayInput 枚举与字符串畸形项：编辑/添加时过滤非字符串与无效枚举", async () => {
    const fieldSpec = { type: "enum" as const, values: { center: {}, left: {}, right: {}, top: {} } };
    const enumWrapper = mount(DynamicArrayInput, {
      props: { modelValue: ["center", "bad", 42], type: "enum", fieldSpec },
    });
    expect(enumWrapper.findAll("select").map(select => (select.element as HTMLSelectElement).value))
      .toEqual(["center", "", ""]);
    expect(enumWrapper.findAll("select")[0].findAll("option").map(option => option.text())).not.toContain("无值");
    expect(enumWrapper.findAll("select")[1].findAll("option").map(option => option.text())).toContain("无值");
    await enumWrapper.findAll("select")[0].setValue("left");
    expect(enumWrapper.emitted("update:modelValue")!.at(-1)).toEqual([["left"]]);

    const addEnum = mount(DynamicArrayInput, {
      props: { modelValue: ["center", "bad", 42], type: "enum", fieldSpec },
    });
    await addEnum.find("[data-wd-key='dynamic-array-add']").trigger("click");
    expect(addEnum.emitted("update:modelValue")!.at(-1)).toEqual([["center", "center"]]);

    const strings = mount(DynamicArrayInput, {
      props: { modelValue: ["https://x/a.mp4", { x: 1 }, 42], type: "string" },
    });
    await strings.find("[data-wd-key='dynamic-array-add']").trigger("click");
    expect(strings.emitted("update:modelValue")!.at(-1)).toEqual([["https://x/a.mp4", ""]]);
  });

  it("VariableAnchorOffsetCollectionInput：成对增删锚点与偏移", async () => {
    const wrapper = mount(VariableAnchorOffsetCollectionInput, {
      props: { modelValue: ["top", [1, 2]] },
    });
    expect(wrapper.find("[data-wd-key='anchor-offset-row:0']").exists()).toBe(true);
    const offsets = wrapper.findAll(".mut-anchor-offset__row input");
    expect(offsets.map(input => (input.element as HTMLInputElement).value)).toEqual(["1", "2"]);
    expect(wrapper.find(".mut-anchor-offset__row select").attributes("aria-label")).toBe("值 第 1 行锚点");
    expect(offsets[0].attributes("aria-label")).toBe("值 第 1 行 X 偏移");
    expect(offsets[1].attributes("aria-label")).toBe("值 第 1 行 Y 偏移");
    expect(wrapper.find("[data-wd-key='anchor-offset-remove:0']").attributes("aria-label")).toBe("移除数组项目 1");

    await offsets[0].setValue("5");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([["top", [5, 2]]]);

    expect(wrapper.find("[data-wd-key='anchor-offset-remove:0'] [data-icon='x']").exists()).toBe(true);
    expect(wrapper.find("[data-wd-key='anchor-offset-add'] [data-icon='plus']").exists()).toBe(true);
    await wrapper.find("[data-wd-key='anchor-offset-add']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([["top", [1, 2], "center", [0, 0]]]);

    await wrapper.find("[data-wd-key='anchor-offset-remove:0']").trigger("click");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);
  });

  it("DynamicArrayInput / VariableAnchorOffsetCollectionInput：枚举与锚点选项标签中文化", () => {
    const dynamic = mount(DynamicArrayInput, {
      props: {
        modelValue: ["bevel"],
        type: "enum",
        fieldSpec: { type: "enum", values: { bevel: {}, miter: {}, round: {}, butt: {} } },
      },
    });
    expect(dynamic.find("select").findAll("option").map(option => option.text())).toEqual(["斜角", "尖角", "圆角", "平头"]);

    const anchor = mount(VariableAnchorOffsetCollectionInput, {
      props: { modelValue: ["top-left", [1, 2]] },
    });
    expect(anchor.find(".mut-anchor-offset__row select").findAll("option").map(option => option.text())).toEqual([
      "中心", "左", "右", "顶部", "底部", "左上", "右上", "左下", "右下",
    ]);
  });

  it("AutocompleteInput：聚焦展示过滤菜单，支持键盘选择、实时提交与 Escape 关闭", async () => {
    const wrapper = mount(AutocompleteInput, {
      props: { modelValue: "roads", options: [["roads", "Roads"], "rail"], dataWdKey: "demo-ac", ariaLabel: "Source Layer" },
    });
    const input = wrapper.find("[data-wd-key='demo-ac']");
    expect(input.element.tagName).toBe("INPUT");
    expect(input.attributes("role")).toBe("combobox");
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(0);

    await input.trigger("focus");
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item").map(item => item.text())).toEqual(["Roads"]);

    await input.setValue("");
    expect(wrapper.emitted("update:modelValue")![0]).toEqual([undefined]);
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item").map(item => item.text())).toEqual(["Roads", "rail"]);

    await input.setValue("ra");
    expect(wrapper.emitted("update:modelValue")![1]).toEqual(["ra"]);
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item").map(item => item.text())).toEqual(["rail"]);

    await input.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.find(".maputnik-autocomplete-menu-item-selected").text()).toBe("rail");
    await input.trigger("keydown", { key: "Enter" });
    expect(wrapper.emitted("update:modelValue")![2]).toEqual(["rail"]);
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(0);

    await input.trigger("focus");
    await input.trigger("keydown", { key: "Escape" });
    expect(wrapper.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(0);

    await input.setValue("custom");
    expect(wrapper.emitted("update:modelValue")![3]).toEqual(["custom"]);
  });

  it("AutocompleteInput：无匹配提示、超过 200 项只渲染前 200 项并提示继续输入，高亮项滚动可见", async () => {
    const options = Array.from({ length: 250 }, (_, index) => `option-${String(index).padStart(3, "0")}`);
    const scrollSpy = vi.fn();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollSpy;
    try {
      const wrapper = mount(AutocompleteInput, {
        props: { modelValue: "", options, dataWdKey: "big-ac" },
      });
      const input = wrapper.find("[data-wd-key='big-ac']");
      await input.trigger("focus");
      expect(wrapper.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(200);
      const more = wrapper.find(".maputnik-autocomplete-menu-more");
      expect(more.text()).toContain("还有更多选项");
      expect(more.text()).toContain("50");

      await input.trigger("keydown", { key: "ArrowDown" });
      await nextTick();
      await nextTick();
      expect(scrollSpy).toHaveBeenCalled();

      await input.setValue("no-such-option");
      expect(wrapper.findAll(".maputnik-autocomplete-menu-item")).toHaveLength(0);
      expect(wrapper.find(".maputnik-autocomplete-menu-empty").text()).toBe("没有匹配项");
    } finally {
      if (originalScrollIntoView) {
        HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
      } else {
        delete (HTMLElement.prototype as any).scrollIntoView;
      }
    }
  });

  it("UrlInput：输入时实时校验并派发 input，失焦或 Enter 才提交 update:modelValue", async () => {
    const wrapper = mount(UrlInput, {
      props: { modelValue: "", dataWdKey: "demo-url", ariaLabel: "Style URL", placeholder: "https://example.com/style.json" },
    });
    const input = wrapper.find("[data-wd-key='demo-url']");
    expect(input.element.tagName).toBe("INPUT");
    expect(input.attributes("aria-label")).toBe("Style URL");
    expect(input.attributes("placeholder")).toBe("https://example.com/style.json");
    expect(wrapper.find(".mut-url-input__error").exists()).toBe(false);

    (input.element as HTMLInputElement).value = "example.com/style.json";
    await input.trigger("input");
    expect(wrapper.find(".mut-url-input__error").text()).toContain("必须提供协议");
    expect(wrapper.emitted("input")!.at(-1)).toEqual(["example.com/style.json"]);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();

    await input.trigger("keydown", { key: "Enter" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["example.com/style.json"]);

    await input.setValue("https://example.com/style.json");
    expect(wrapper.find(".mut-url-input__error").exists()).toBe(false);
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["https://example.com/style.json"]);

    // 受控值变更（例如外部清空）同步输入框与校验状态
    await wrapper.setProps({ modelValue: "https://example.com/style.json" });
    await wrapper.setProps({ modelValue: "" });
    expect((input.element as HTMLInputElement).value).toBe("");
    expect(wrapper.find(".mut-url-input__error").exists()).toBe(false);
  });

});
