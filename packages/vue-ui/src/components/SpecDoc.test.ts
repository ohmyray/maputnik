import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import SpecDoc from "./SpecDoc.vue";

describe("SpecDoc", () => {
  it("渲染内联 Markdown 文档链接、行内代码与加粗", () => {
    const wrapper = mount(SpecDoc, {
      props: {
        fieldSpec: {
          doc: "An object using [`global-state`](expressions/#global-state) **default** values.",
        },
      },
    });
    const doc = wrapper.find(".mut-spec-doc__doc");
    expect(doc.attributes("data-wd-key")).toBe("spec-field-doc");
    expect(doc.find("a").attributes("href")).toBe("expressions/#global-state");
    expect(doc.find("a").text()).toBe("global-state");
    expect(doc.find("code").text()).toBe("global-state");
    expect(doc.find("strong").text()).toBe("default");
  });

  it("渲染枚举值说明、SDK 支持表（含 https 链接缩写）与 Learn more", () => {
    const wrapper = mount(SpecDoc, {
      props: {
        fieldSpec: {
          doc: "A value.",
          values: {
            auto: { doc: "Automatic" },
            fixed: { doc: "Fixed value" },
          },
          "sdk-support": {
            "basic functionality": {
              js: "https://github.com/maplibre/maplibre-gl-js/releases/tag/v5.6.0",
              android: "13.7.1",
            },
          },
          docUrl: "https://maplibre.org/style-spec",
          docUrlLinkText: "Learn more",
        },
      },
    });
    expect(wrapper.findAll(".mut-spec-doc__values li").map(node => node.text())).toEqual([
      "\"auto\"Automatic",
      "\"fixed\"Fixed value",
    ]);
    const cells = wrapper.findAll(".mut-spec-doc__sdk-support__table tbody td");
    expect(cells.map(cell => cell.text())).toEqual(["基础功能", "#v5.6.0", "13.7.1", "no"]);
    expect(cells[1].find("a").attributes("href")).toContain("v5.6.0");
    expect(wrapper.find(".mut-spec-doc__learn-more a").attributes("href")).toBe("https://maplibre.org/style-spec");
  });

  it("没有 doc / values / sdk-support / docUrl 时不渲染内容", () => {
    const wrapper = mount(SpecDoc, { props: { fieldSpec: {} } });
    expect(wrapper.find(".mut-spec-doc").exists()).toBe(false);
  });

  it("docOverride 覆盖英文原文并保留行内 Markdown 链接解析", () => {
    const wrapper = mount(SpecDoc, {
      props: {
        fieldSpec: { doc: "English original" },
        docOverride: "用于定义 [`global-state`](expressions/#global-state) 表达式默认值的对象。",
      },
    });
    const doc = wrapper.find(".mut-spec-doc__doc");
    expect(doc.text()).toContain("表达式默认值的对象");
    expect(doc.text()).not.toContain("English original");
    expect(doc.find("a").attributes("href")).toBe("expressions/#global-state");
    expect(doc.find("code").text()).toBe("global-state");
  });
});
