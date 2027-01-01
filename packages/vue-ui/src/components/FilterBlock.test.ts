import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import FilterBlock from "./FilterBlock.vue";

describe("FilterBlock", () => {
  it("渲染默认插槽内容，点击删除按钮派发 delete 事件", async () => {
    const wrapper = mount(FilterBlock, {
      slots: { default: "<p class='inner'>子过滤器</p>" },
    });
    expect(wrapper.find(".inner").text()).toBe("子过滤器");
    const button = wrapper.find("button.mut-icon-btn--danger");
    expect(button.attributes("title")).toBe("删除过滤器块");
    expect(button.find("[data-icon='x']").exists()).toBe(true);
    await button.trigger("click");
    expect(wrapper.emitted("delete")).toHaveLength(1);

    const indexed = mount(FilterBlock, {
      props: { index: 1 },
      slots: { default: "<p class='inner'>第二个过滤器</p>" },
    });
    const indexedButton = indexed.find("button.mut-icon-btn--danger");
    expect(indexedButton.attributes("title")).toBe("删除过滤器块 2");
    expect(indexedButton.attributes("aria-label")).toBe("删除过滤器块 2");
  });
});