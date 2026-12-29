import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import LayerEditorMenu, { type LayerEditorMenuItem } from "./LayerEditorMenu.vue";

function makeItems(handler = vi.fn()) {
  const items: LayerEditorMenuItem[] = [
    { text: "Delete", handler, wdKey: "menu-delete-layer" },
    { text: "Move up", handler: vi.fn(), disabled: true, wdKey: "menu-move-layer-up" },
    { text: "Duplicate", handler, wdKey: "menu-duplicate-layer" },
  ];
  return { items, handler };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("LayerEditorMenu", () => {
  it("按钮打开 listbox，方向键跳过禁用项并在首尾循环，Enter/点击执行选项", async () => {
    const { items, handler } = makeItems();
    const wrapper = mount(LayerEditorMenu, { props: { items }, attachTo: document.body });
    const toggle = wrapper.find("[data-wd-key='skip-target-layer-editor']");
    expect(toggle.attributes("aria-haspopup")).toBe("listbox");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("[role='listbox']").exists()).toBe(false);

    await toggle.trigger("click");
    expect(toggle.attributes("aria-expanded")).toBe("true");
    const menuId = toggle.attributes("aria-controls");
    expect(menuId).toBeTruthy();
    expect(wrapper.find(`#${menuId}`).attributes("role")).toBe("listbox");
    expect(wrapper.findAll("[role='option']").map(option => option.text())).toEqual(["Delete", "Move up", "Duplicate"]);
    expect(wrapper.find("[data-wd-key='menu-move-layer-up']").attributes("aria-disabled")).toBe("true");

    await toggle.trigger("keydown", { key: "ArrowDown" });
    expect(toggle.attributes("aria-activedescendant")).toBe(`${menuId}-option-0`);
    await toggle.trigger("keydown", { key: "ArrowDown" });
    expect(toggle.attributes("aria-activedescendant")).toBe(`${menuId}-option-2`);
    await toggle.trigger("keydown", { key: "ArrowDown" });
    expect(toggle.attributes("aria-activedescendant")).toBe(`${menuId}-option-0`);
    await toggle.trigger("keydown", { key: "ArrowUp" });
    expect(toggle.attributes("aria-activedescendant")).toBe(`${menuId}-option-2`);
    await toggle.trigger("keydown", { key: "End" });
    expect(toggle.attributes("aria-activedescendant")).toBe(`${menuId}-option-2`);
    await toggle.trigger("keydown", { key: "Home" });
    expect(toggle.attributes("aria-activedescendant")).toBe(`${menuId}-option-0`);

    await toggle.trigger("keydown", { key: "Enter" });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(toggle.attributes("aria-expanded")).toBe("false");
    wrapper.unmount();
  });

  it("关闭状态 ArrowDown 高亮首个可用项、ArrowUp 高亮末个可用项，禁用项不可点击", async () => {
    const { items, handler } = makeItems();
    const wrapper = mount(LayerEditorMenu, { props: { items }, attachTo: document.body });
    const toggle = wrapper.find("[data-wd-key='skip-target-layer-editor']");

    await toggle.trigger("keydown", { key: "ArrowDown" });
    expect(toggle.attributes("aria-expanded")).toBe("true");
    expect(toggle.attributes("aria-activedescendant")).toContain("-option-0");
    await toggle.trigger("keydown", { key: "Escape" });
    expect(toggle.attributes("aria-expanded")).toBe("false");

    await toggle.trigger("keydown", { key: "ArrowUp" });
    expect(toggle.attributes("aria-expanded")).toBe("true");
    expect(toggle.attributes("aria-activedescendant")).toContain("-option-2");
    await wrapper.find("[data-wd-key='menu-move-layer-up']").trigger("click");
    expect(handler).not.toHaveBeenCalled();
    expect(toggle.attributes("aria-expanded")).toBe("true");

    await wrapper.find("[data-wd-key='menu-duplicate-layer']").trigger("click");
    expect(handler).toHaveBeenCalledTimes(1);
    expect(toggle.attributes("aria-expanded")).toBe("false");
    wrapper.unmount();
  });

  it("支持键盘空格执行、点击外部与 Tab 关闭", async () => {
    const { items, handler } = makeItems();
    const wrapper = mount(LayerEditorMenu, { props: { items }, attachTo: document.body });
    const toggle = wrapper.find("[data-wd-key='skip-target-layer-editor']");

    await toggle.trigger("keydown", { key: " " });
    expect(toggle.attributes("aria-expanded")).toBe("true");
    await toggle.trigger("keydown", { key: "ArrowDown" });
    await toggle.trigger("keydown", { key: " " });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(toggle.attributes("aria-expanded")).toBe("false");

    await toggle.trigger("click");
    await toggle.trigger("keydown", { key: "Tab" });
    expect(toggle.attributes("aria-expanded")).toBe("false");

    await toggle.trigger("click");
    document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(toggle.attributes("aria-expanded")).toBe("false");
    wrapper.unmount();
  });
});
