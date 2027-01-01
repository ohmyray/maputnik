import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import JsonCodeEditor from "./JsonCodeEditor.vue";
import { mount } from "@vue/test-utils";

describe("JsonCodeEditor（CodeMirror 冒烟）", () => {
  it("挂载后展示格式化后的 JSON 文档", async () => {
    const wrapper = mount(JsonCodeEditor, {
      props: { modelValue: { a: 1 }, lintType: "json", ariaLabel: "样式 JSON" },
      attachTo: document.body,
    });
    await nextTick();
    expect(wrapper.find(".cm-editor").exists()).toBe(true);
    expect(wrapper.find(".cm-content").attributes("aria-label")).toBe("样式 JSON");
    const text = wrapper.find(".cm-content").text();
    expect(text).toContain("a");
    wrapper.unmount();
  });
});