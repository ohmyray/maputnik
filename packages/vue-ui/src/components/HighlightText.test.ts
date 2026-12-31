import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { mount } from "@vue/test-utils";
import HighlightText from "./HighlightText.vue";

function mountInLabel(text: string | number, query: string) {
  const Host = defineComponent({
    setup() {
      return () => h("label", { class: "host" }, [h(HighlightText, { text, query })]);
    },
  });
  return mount(Host);
}

describe("HighlightText", () => {
  it("无查询或无命中时直接输出纯文本，不增加包裹元素", () => {
    for (const [text, query] of [["背景图层", ""], ["背景图层", "water"]] as const) {
      const wrapper = mountInLabel(text, query);
      expect(wrapper.find(".host").text()).toBe(text);
      expect(wrapper.find(".host > span").exists()).toBe(false);
      expect(wrapper.find(".host > mark").exists()).toBe(false);
      expect(wrapper.find(".host").element.children).toHaveLength(0);
    }
  });

  it("大小写不敏感地高亮全部命中片段并保持完整文本", () => {
    const wrapper = mountInLabel("Water water WATER", "water");
    const marks = wrapper.findAll(".host > mark");
    expect(marks.map(mark => mark.text())).toEqual(["Water", "water", "WATER"]);
    expect(marks.every(mark => mark.classes().includes("mut-highlight__match"))).toBe(true);
    expect(wrapper.find(".host").text()).toBe("Water water WATER");
    expect(wrapper.find(".host > span").exists()).toBe(false);
  });

  it("支持数字文本并忽略查询词首尾空白", () => {
    const wrapper = mountInLabel(7007, " 7 ");
    expect(wrapper.find(".host").text()).toBe("7007");
    expect(wrapper.findAll(".host > mark").map(mark => mark.text())).toEqual(["7", "7"]);
  });
});
