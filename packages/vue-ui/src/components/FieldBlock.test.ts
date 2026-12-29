import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import FieldBlock from "./FieldBlock.vue";

describe("FieldBlock", () => {
  it("渲染标签、主体插槽与操作插槽", () => {
    const wrapper = mount(FieldBlock, {
      props: { label: "填充颜色", fieldSpec: {} },
      slots: {
        default: "<span class='body-content'>主体</span>",
        actions: "<button class='action-btn'>act</button>",
      },
    });
    expect(wrapper.find(".mut-field__label").text()).toContain("填充颜色");
    expect(wrapper.find(".body-content").exists()).toBe(true);
    expect(wrapper.find(".mut-field__actions .action-btn").exists()).toBe(true);
  });

  it("有 error 时展示错误信息并带错误样式类", () => {
    const wrapper = mount(FieldBlock, {
      props: { label: "Opacity", error: "Expected number" },
    });
    expect(wrapper.classes()).toContain("mut-field--error");
    expect(wrapper.find(".mut-field__error").text()).toBe("Expected number");
  });

  it("wide 为 true 时附加 wide 修饰类", () => {
    const wrapper = mount(FieldBlock, { props: { label: "X", wide: true } });
    expect(wrapper.classes()).toContain("mut-field--wide");
  });

  it("只有 fieldSpec.doc 存在时才展示文档按钮，点击可展开/收起文档", async () => {
    const withoutDoc = mount(FieldBlock, { props: { label: "A" } });
    expect(withoutDoc.find(".mut-field__doc-btn").exists()).toBe(false);
    expect(withoutDoc.find(".mut-field__doc").exists()).toBe(false);

    const wrapper = mount(FieldBlock, {
      props: { label: "A", fieldSpec: { doc: "一段属性说明" } },
    });
    const btn = wrapper.find(".mut-field__doc-btn");
    expect(btn.exists()).toBe(true);
    expect(btn.attributes("data-wd-key")).toBe("field-doc-button-A");
    expect(btn.attributes("aria-label")).toBe("open property documentation");
    expect(wrapper.find(".mut-field__doc").exists()).toBe(false);

    await btn.trigger("click");
    expect(wrapper.find(".mut-field__doc").text()).toBe("一段属性说明");
    expect(btn.attributes("aria-expanded")).toBe("true");
    expect(btn.attributes("aria-label")).toBe("close property documentation");

    await btn.trigger("click");
    expect(wrapper.find(".mut-field__doc").exists()).toBe(false);
    expect(btn.attributes("aria-expanded")).toBe("false");
    expect(btn.attributes("aria-label")).toBe("open property documentation");
  });
});