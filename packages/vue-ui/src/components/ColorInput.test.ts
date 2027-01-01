import { afterEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import ColorInput from "./ColorInput.vue";

afterEach(() => {
  vi.restoreAllMocks();
});

function mountColor(props: Record<string, unknown> = {}) {
  return mount(ColorInput, {
    props: { modelValue: "#ff0000", defaultValue: "#000000", ariaLabel: "background-color", dataWdKey: "spec-field-input:background-color", ...props },
  });
}

describe("ColorInput", () => {
  it("文本实时输入并输出字符串/undefined，色块与文本都可打开弹层", async () => {
    const wrapper = mountColor();
    const text = wrapper.find(".maputnik-color");
    expect(text.exists()).toBe(true);
    expect(text.attributes("data-wd-key")).toBe("spec-field-input:background-color");
    expect(text.attributes("aria-label")).toBe("background-color");
    expect((text.element as HTMLInputElement).value).toBe("#ff0000");
    expect(wrapper.find(".maputnik-color-swatch").attributes("aria-hidden")).toBe("true");

    await text.setValue("rgba(1, 2, 3, 0.5)");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(1, 2, 3, 0.5)"]);
    await text.setValue("");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([undefined]);

    await wrapper.find(".maputnik-color-swatch").trigger("click");
    expect(wrapper.find(".chrome-picker").exists()).toBe(true);
    expect(wrapper.find(".maputnik-color-picker-panel").exists()).toBe(true);

    await wrapper.find(".maputnik-color-picker-backdrop").trigger("click");
    expect(wrapper.find(".chrome-picker").exists()).toBe(false);

    await text.trigger("click");
    expect(wrapper.find(".chrome-picker").exists()).toBe(true);
    await text.trigger("click");
    expect(wrapper.find(".chrome-picker").exists()).toBe(false);
  });

  it("键盘可打开取色对话框并聚焦饱和度面板，Enter/Escape 关闭后归还焦点且不冒泡到 window", async () => {
    const wrapper = mount(ColorInput, {
      attachTo: document.body,
      props: { modelValue: "#ff0000", ariaLabel: "background-color" },
    });
    const windowKeyup = vi.fn();
    window.addEventListener("keyup", windowKeyup);
    try {
      const text = wrapper.find(".maputnik-color");
      const input = text.element as HTMLInputElement;
      expect(text.attributes("aria-haspopup")).toBe("dialog");
      expect(text.attributes("aria-expanded")).toBe("false");
      expect(text.attributes("aria-controls")).toBeUndefined();
      input.focus();

      await text.trigger("keydown", { key: "Enter" });
      await nextTick();
      await nextTick();
      await nextTick();
      expect(wrapper.find(".chrome-picker").exists()).toBe(true);
      expect(text.attributes("aria-expanded")).toBe("true");
      const panel = wrapper.find(".maputnik-color-picker-panel");
      expect(panel.attributes("role")).toBe("dialog");
      expect(panel.attributes("aria-label")).toBe("background-color 取色器");
      const panelId = panel.attributes("id");
      expect(panelId).toBeTruthy();
      expect(text.attributes("aria-controls")).toBe(panelId);
      const sv = wrapper.find(".mut-color-picker__sv");
      expect(document.activeElement).toBe(sv.element);

      // 在面板输入框按 Enter 关闭并归还焦点
      const hex = wrapper.find(".chrome-picker input[aria-label='hex']");
      (hex.element as HTMLInputElement).focus();
      await hex.trigger("keydown", { key: "Enter" });
      await nextTick();
      expect(wrapper.find(".chrome-picker").exists()).toBe(false);
      expect(document.activeElement).toBe(input);

      // ArrowDown 同样打开取色器
      await text.trigger("keydown", { key: "ArrowDown" });
      await nextTick();
      await nextTick();
      await nextTick();
      expect(wrapper.find(".chrome-picker").exists()).toBe(true);
      expect(document.activeElement).toBe(wrapper.find(".mut-color-picker__sv").element);

      // 面板内 Escape 关闭并归还触发输入焦点，keyup 不冒泡到 window
      const activeSv = wrapper.find(".mut-color-picker__sv");
      await activeSv.trigger("keydown", { key: "Escape" });
      await activeSv.trigger("keyup", { key: "Escape" });
      await nextTick();
      expect(wrapper.find(".chrome-picker").exists()).toBe(false);
      expect(text.attributes("aria-expanded")).toBe("false");
      expect(text.attributes("aria-controls")).toBeUndefined();
      expect(document.activeElement).toBe(input);
      expect(windowKeyup).not.toHaveBeenCalled();

      // 鼠标点击输入框打开后焦点仍在输入上，Escape 关闭且保持焦点
      input.focus();
      await text.trigger("click");
      await nextTick();
      expect(wrapper.find(".chrome-picker").exists()).toBe(true);
      await text.trigger("keyup", { key: "Escape" });
      expect(wrapper.find(".chrome-picker").exists()).toBe(false);
      expect(document.activeElement).toBe(input);
      expect(windowKeyup).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keyup", windowKeyup);
      wrapper.unmount();
    }
  });

  it("取色面板滑块与饱和度/明度区域支持键盘调整并暴露 ARIA 值", async () => {
    const wrapper = mountColor({ modelValue: "rgba(255, 0, 0, 0.5)" });
    await wrapper.find(".maputnik-color").trigger("click");

    const sv = wrapper.find(".mut-color-picker__sv");
    expect(sv.attributes("role")).toBe("group");
    expect(sv.attributes("tabindex")).toBe("0");
    expect(sv.attributes("aria-label")).toBe("饱和度与明度");
    expect(sv.attributes("aria-description")).toBe("可用方向键调整");
    await sv.trigger("keydown", { key: "ArrowLeft" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 3, 3, 0.5)"]);
    await sv.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(252, 0, 0, 0.5)"]);

    const hue = wrapper.find(".mut-color-picker__hue");
    expect(hue.attributes("role")).toBe("slider");
    expect(hue.attributes("tabindex")).toBe("0");
    expect(hue.attributes("aria-label")).toBe("色相");
    expect(hue.attributes("aria-valuemin")).toBe("0");
    expect(hue.attributes("aria-valuemax")).toBe("360");
    expect(hue.attributes("aria-valuenow")).toBe("0");
    expect(hue.attributes("aria-valuetext")).toBe("0°");
    await hue.trigger("keydown", { key: "ArrowRight" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 4, 0, 0.5)"]);
    await hue.trigger("keydown", { key: "ArrowRight", shiftKey: true });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 42, 0, 0.5)"]);
    await hue.trigger("keydown", { key: "End" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 0, 4, 0.5)"]);
    await hue.trigger("keydown", { key: "Home" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 0, 0, 0.5)"]);

    const alpha = wrapper.find(".mut-color-picker__alpha");
    expect(alpha.attributes("role")).toBe("slider");
    expect(alpha.attributes("tabindex")).toBe("0");
    expect(alpha.attributes("aria-label")).toBe("透明度");
    expect(alpha.attributes("aria-valuemin")).toBe("0");
    expect(alpha.attributes("aria-valuemax")).toBe("1");
    expect(alpha.attributes("aria-valuenow")).toBe("0.5");
    expect(alpha.attributes("aria-valuetext")).toBe("50%");
    await alpha.trigger("keydown", { key: "ArrowRight" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 0, 0, 0.51)"]);
    await alpha.trigger("keydown", { key: "ArrowLeft" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 0, 0, 0.49)"]);
    await alpha.trigger("keydown", { key: "End" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["#ff0000"]);
    await alpha.trigger("keydown", { key: "Home" });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 0, 0, 0)"]);
  });

  it("取色弹层 RGBA/HEX 通道编辑按 alpha 输出 hex 或 rgba", async () => {
    const wrapper = mountColor({ modelValue: "rgba(255, 0, 0, 0.5)" });
    await wrapper.find(".maputnik-color").trigger("click");

    const field = (name: string) => wrapper.find(`.chrome-picker input[aria-label='${name}']`);
    expect((field("r").element as HTMLInputElement).value).toBe("255");
    expect((field("g").element as HTMLInputElement).value).toBe("0");
    expect((field("b").element as HTMLInputElement).value).toBe("0");
    expect((field("a").element as HTMLInputElement).value).toBe("0.5");
    expect((field("hex").element as HTMLInputElement).value).toBe("#ff0000");

    await field("a").setValue("1");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["#ff0000"]);
    await field("a").setValue("0.25");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(255, 0, 0, 0.25)"]);

    await field("hex").setValue("#00ff00");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["#00ff00"]);

    await field("r").setValue("0");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["rgba(0, 0, 0, 0.5)"]);

    // 无效输入不提交
    const count = wrapper.emitted("update:modelValue")!.length;
    await field("a").setValue("2");
    await field("hex").setValue("zzz");
    expect(wrapper.emitted("update:modelValue")).toHaveLength(count);
  });

  it("支持编辑 R/G/B 通道并保留其他通道", async () => {
    const wrapper = mountColor({ modelValue: "#ff0000" });
    await wrapper.find(".maputnik-color").trigger("click");
    const field = (name: string) => wrapper.find(`.chrome-picker input[aria-label='${name}']`);
    await field("g").setValue("128");
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual(["#ff8000"]);
  });

  it("非法颜色回退为白色显示，不使用非法文本抛出异常", async () => {
    const wrapper = mountColor({ modelValue: "not-a-color" });
    await wrapper.find(".maputnik-color").trigger("click");
    const field = (name: string) => wrapper.find(`.chrome-picker input[aria-label='${name}']`);
    expect((field("r").element as HTMLInputElement).value).toBe("255");
    expect((field("hex").element as HTMLInputElement).value).toBe("#ffffff");
    expect((wrapper.find(".maputnik-color").element as HTMLInputElement).value).toBe("not-a-color");
  });

  it("弹层按视口边界定位，RTL 时在字段左侧显示并保持在视口内", async () => {
    const widthDescriptor = Object.getOwnPropertyDescriptor(document.documentElement, "clientWidth");
    const heightDescriptor = Object.getOwnPropertyDescriptor(document.documentElement, "clientHeight");
    Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: 1024 });
    Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, value: 768 });

    const wrapper = mountColor();
    await wrapper.find(".maputnik-color").trigger("click");
    await nextTick();
    await nextTick();

    const input = wrapper.find(".maputnik-color").element as HTMLElement;
    const panel = wrapper.find(".maputnik-color-picker-panel").element as HTMLElement;
    vi.spyOn(input, "getBoundingClientRect").mockReturnValue({
      left: 400, right: 500, top: 700, bottom: 720, width: 100, height: 20, x: 400, y: 700, toJSON: () => ({}),
    } as DOMRect);
    vi.spyOn(panel, "getBoundingClientRect").mockReturnValue({
      left: 0, right: 225, top: 0, bottom: 260, width: 225, height: 260, x: 0, y: 0, toJSON: () => ({}),
    } as DOMRect);

    window.dispatchEvent(new Event("resize"));
    await nextTick();
    const offset = wrapper.find(".maputnik-color-picker-offset");
    expect((offset.element as HTMLElement).style.visibility).toBe("visible");
    expect((offset.element as HTMLElement).style.top).toBe("500px");
    expect((offset.element as HTMLElement).style.right).toBe("291px");
    expect((offset.element as HTMLElement).style.left).toBe("");

    const originalGetComputedStyle = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element) => {
      if (element === panel) return { direction: "rtl" } as CSSStyleDeclaration;
      return originalGetComputedStyle(element);
    });
    window.dispatchEvent(new Event("resize"));
    await nextTick();
    expect((offset.element as HTMLElement).style.left).toBe("167px");
    expect((offset.element as HTMLElement).style.right).toBe("");

    wrapper.unmount();
    if (widthDescriptor) Object.defineProperty(document.documentElement, "clientWidth", widthDescriptor);
    if (heightDescriptor) Object.defineProperty(document.documentElement, "clientHeight", heightDescriptor);
  });
});
