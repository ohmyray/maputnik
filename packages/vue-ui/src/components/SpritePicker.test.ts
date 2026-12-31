import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import SpritePicker from "./SpritePicker.vue";

const sprites = [
  { id: "airport", imageUrl: "https://x/sprite.png", x: 0, y: 0, width: 10, height: 10, pixelRatio: 1 },
  { id: "park", imageUrl: "https://x/sprite.png", x: 10, y: 0, width: 10, height: 10, pixelRatio: 1, sdf: true },
  { id: "sdf-circle", imageUrl: "https://x/sprite.png", x: 20, y: 0, width: 10, height: 10, pixelRatio: 1, sdf: true },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SpritePicker 交互对齐", () => {
  it("透传 data-wd-key，无自定义键时退化为 sprite-input", () => {
    const fallback = mount(SpritePicker, { props: { modelValue: "airport", suggestions: ["airport"] } });
    expect(fallback.find("input").attributes("data-wd-key")).toBe("sprite-input");
    const custom = mount(SpritePicker, { props: { modelValue: "airport", dataWdKey: "spec-field-input:icon-image" } });
    expect(custom.find("input").attributes("data-wd-key")).toBe("spec-field-input:icon-image");
  });

  it("方向键高亮候选，Enter 选中，Escape 关闭但不改输入", async () => {
    const wrapper = mount(SpritePicker, { props: { modelValue: "airport", sprites } });
    const input = wrapper.find("input");
    await input.trigger("focus");
    await input.setValue("sdf");
    expect(wrapper.findAll("[data-wd-key^='sprite-option:']").map(node => node.text())).toEqual(["sdf-circle"]);

    await input.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.find("[data-wd-key='sprite-option:sdf-circle']").classes()).toContain("maputnik-autocomplete-menu-item-selected");
    await input.trigger("keydown", { key: "Enter" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["sdf-circle"]);
    expect(wrapper.find(".mut-sprite-picker__menu").exists()).toBe(false);

    await input.trigger("focus");
    expect(wrapper.find(".mut-sprite-picker__menu").exists()).toBe(true);
    await input.setValue("gr");
    const countBeforeEscape = wrapper.emitted("update:modelValue")!.length;
    await input.trigger("keydown", { key: "Escape" });
    expect(wrapper.find(".mut-sprite-picker__menu").exists()).toBe(false);
    expect(wrapper.emitted("update:modelValue")).toHaveLength(countBeforeEscape);
    expect((input.element as HTMLInputElement).value).toBe("gr");
  });

  it("方向键支持在候选中上下循环", async () => {
    const wrapper = mount(SpritePicker, { props: { modelValue: "", sprites } });
    const input = wrapper.find("input");
    await input.trigger("focus");
    await input.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.find("[data-wd-key='sprite-option:airport']").classes()).toContain("maputnik-autocomplete-menu-item-selected");
    await input.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.find("[data-wd-key='sprite-option:park']").classes()).toContain("maputnik-autocomplete-menu-item-selected");
    await input.trigger("keydown", { key: "ArrowUp" });
    expect(wrapper.find("[data-wd-key='sprite-option:airport']").classes()).toContain("maputnik-autocomplete-menu-item-selected");
  });

  it("视口底部空间不足时菜单向上翻转并限制高度", async () => {
    const wrapper = mount(SpritePicker, { props: { modelValue: "", sprites } });
    const root = wrapper.find(".mut-sprite-picker").element as HTMLElement;
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue({
      left: 0, right: 200, top: 600, bottom: 630, width: 200, height: 30, x: 0, y: 600, toJSON: () => ({}),
    } as DOMRect);
    const input = wrapper.find("input");
    await input.trigger("focus");
    await nextTick();
    await nextTick();
    const menu = wrapper.find(".mut-sprite-picker__menu");
    expect((menu.element as HTMLElement).style.bottom).toBe("100%");
    expect((menu.element as HTMLElement).style.top).toBe("auto");
    expect(parseInt((menu.element as HTMLElement).style.maxHeight, 10)).toBeLessThanOrEqual(240);

    (root.getBoundingClientRect as any).mockReturnValue({
      left: 0, right: 200, top: 200, bottom: 230, width: 200, height: 30, x: 0, y: 200, toJSON: () => ({}),
    } as DOMRect);
    window.dispatchEvent(new Event("resize"));
    await nextTick();
    expect((menu.element as HTMLElement).style.top).toBe("100%");
    expect((menu.element as HTMLElement).style.bottom).toBe("auto");
  });

  it("大量精灵只渲染前 80 项并提示继续输入，无匹配时显示空态并补齐 ARIA 关联", async () => {
    const many = Array.from({ length: 120 }, (_, index) => ({
      id: `icon-${String(index).padStart(3, "0")}`,
      imageUrl: "https://x/sprite.png",
      x: index * 10,
      y: 0,
      width: 10,
      height: 10,
      pixelRatio: 1,
    }));
    const wrapper = mount(SpritePicker, { props: { modelValue: "", sprites: many } });
    const input = wrapper.find("input");
    expect(input.attributes("aria-autocomplete")).toBe("list");
    expect(input.attributes("aria-controls")).toBe("mut-sprite-options-icon-image");

    await input.trigger("focus");
    expect(wrapper.findAll("[data-wd-key^='sprite-option:']")).toHaveLength(80);
    expect(wrapper.find(".mut-sprite-picker__more").text()).toContain("40");

    await input.trigger("keydown", { key: "ArrowDown" });
    expect(input.attributes("aria-activedescendant")).toBe("mut-sprite-options-icon-image-0");

    await input.setValue("does-not-exist");
    expect(wrapper.findAll("[data-wd-key^='sprite-option:']")).toHaveLength(0);
    expect(wrapper.find(".mut-sprite-picker__empty").text()).toBe("没有匹配项");
  });

  it("图集加载完成后渲染 36px CSS 尺寸的预览 canvas", async () => {
    class FakeImage {
      crossOrigin = "";
      onload: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);
    const wrapper = mount(SpritePicker, { props: { modelValue: "", sprites } });
    const input = wrapper.find("input");
    await input.trigger("focus");
    await nextTick();
    await nextTick();
    await nextTick();
    const canvas = wrapper.find("canvas[data-wd-key='sprite-preview:airport']");
    expect(canvas.exists()).toBe(true);
    expect(canvas.attributes("style")).toContain("width: 36px");
    expect(canvas.attributes("style")).toContain("height: 36px");
    wrapper.unmount();
  });
});
