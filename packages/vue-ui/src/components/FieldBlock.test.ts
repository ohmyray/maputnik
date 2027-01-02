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

  it("用可见字段标签为插槽内无显式标签的控件建立 aria-labelledby 关联", () => {
    const wrapper = mount(FieldBlock, {
      props: { label: "填充颜色" },
      slots: {
        default: `
          <input class="bare" type="text" />
          <select class="sel"><option>a</option></select>
          <input class="named" type="text" aria-label="自定义标签" />
          <label class="wrapped"><input class="checkbox" type="checkbox" /></label>
          <input class="hidden" type="hidden" />
        `,
      },
    });
    const labelId = wrapper.find(".mut-field__label-text").attributes("id");
    expect(labelId).toBeTruthy();
    expect(wrapper.find(".bare").attributes("aria-labelledby")).toBe(labelId);
    expect(wrapper.find(".sel").attributes("aria-labelledby")).toBe(labelId);
    expect(wrapper.find(".named").attributes("aria-labelledby")).toBeUndefined();
    expect(wrapper.find(".checkbox").attributes("aria-labelledby")).toBeUndefined();
    expect(wrapper.find(".hidden").attributes("aria-labelledby")).toBeUndefined();
  });

  it("无 label 时不生成标签 id、不改写插槽控件", () => {
    const wrapper = mount(FieldBlock, { slots: { default: "<input class='bare' type='text' />" } });
    expect(wrapper.find(".mut-field__label-text").exists()).toBe(false);
    expect(wrapper.find(".bare").attributes("aria-labelledby")).toBeUndefined();
  });

  it("有 error 时展示错误信息并带错误样式类", () => {
    const wrapper = mount(FieldBlock, {
      props: { label: "Opacity", error: "Expected number" },
    });
    expect(wrapper.classes()).toContain("mut-field--error");
    expect(wrapper.find(".mut-field__error").text()).toBe("Expected number");
  });

  it("将 style-spec 校验错误本地化展示，未知消息保持原样", () => {
    const translated = mount(FieldBlock, {
      props: { label: "颜色", error: 'color expected, "not-a-color" found' },
    });
    expect(translated.classes()).toContain("mut-field--error");
    expect(translated.find(".mut-field__error").text()).toBe('无效的颜色值 "not-a-color"');

    const fallback = mount(FieldBlock, {
      props: { label: "未知", error: "some new upstream message" },
    });
    expect(fallback.find(".mut-field__error").text()).toBe("some new upstream message");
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
    expect(btn.attributes("aria-label")).toBe("展开属性文档：A");
    expect(btn.attributes("title")).toBe("展开属性文档：A");
    expect(wrapper.find(".mut-field__doc").exists()).toBe(false);

    await btn.trigger("click");
    expect(wrapper.find(".mut-field__doc").text()).toBe("一段属性说明");
    expect(btn.attributes("aria-expanded")).toBe("true");
    expect(btn.attributes("aria-label")).toBe("收起属性文档：A");
    expect(btn.attributes("title")).toBe("收起属性文档：A");

    await btn.trigger("click");
    expect(wrapper.find(".mut-field__doc").exists()).toBe(false);
    expect(btn.attributes("aria-expanded")).toBe("false");
    expect(btn.attributes("aria-label")).toBe("展开属性文档：A");
    expect(btn.attributes("title")).toBe("展开属性文档：A");
  });
});