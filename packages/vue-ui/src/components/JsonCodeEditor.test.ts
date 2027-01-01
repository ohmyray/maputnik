import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import JsonCodeEditor from "./JsonCodeEditor.vue";
import { mount } from "@vue/test-utils";
import { codeEditorPhrases, EDITOR_PHRASE_KEYS } from "../code-editor-phrases";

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

  it("为 CodeMirror 折叠、搜索、诊断与补全短语提供中文翻译", () => {
    const phrases = codeEditorPhrases();
    expect(phrases["Fold line"]).toBe("折叠代码行");
    expect(phrases["Unfold line"]).toBe("展开代码行");
    expect(phrases["No diagnostics"]).toBe("无诊断信息");
    expect(phrases["Find"]).toBe("查找");
    expect(phrases["replace all"]).toBe("全部替换");
    for (const key of EDITOR_PHRASE_KEYS) {
      expect(phrases[key]).toBeTruthy();
      expect(phrases[key]).not.toBe(key);
    }
  });
});