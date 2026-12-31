// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { mount } from "@vue/test-utils";
import {
  DEFAULT_DRAWER_WIDTH,
  DEFAULT_LIST_WIDTH,
  MIN_DRAWER_WIDTH,
  MIN_LIST_WIDTH,
  RESIZE_HANDLE_WIDTH,
  SIDEBAR_LAYOUT_STORAGE_KEY,
  normalizeSidebarWidths,
  useSidebarLayout,
  type SidebarLayout,
} from "./useSidebarLayout";

function mountLayout() {
  let layout!: SidebarLayout;
  const Host = defineComponent({
    setup() {
      layout = useSidebarLayout();
      return () => h("div");
    },
  });
  const wrapper = mount(Host);
  return { wrapper, layout };
}

function pointerDown(clientX: number) {
  return { button: 0, clientX, preventDefault() {} } as unknown as PointerEvent;
}

describe("useSidebarLayout", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, "innerWidth", { value: 1440, configurable: true });
  });

  it("默认列表 200px、编辑器 370px、侧栏 570px", () => {
    const { wrapper, layout } = mountLayout();
    expect(layout.listWidth.value).toBe(DEFAULT_LIST_WIDTH);
    expect(layout.drawerWidth.value).toBe(DEFAULT_DRAWER_WIDTH);
    expect(layout.sidebarWidth.value).toBe(570);
    wrapper.unmount();
  });

  it("normalizeSidebarWidths 按视口收缩并保持最小宽度", () => {
    expect(normalizeSidebarWidths(200, 370, 1440)).toEqual({ listWidth: 200, drawerWidth: 370 });
    // 视口 600 时侧栏最多 395（预留地图 200 与 5px 分隔手柄）：先压缩编辑器到 195
    expect(normalizeSidebarWidths(200, 370, 600)).toEqual({ listWidth: 200, drawerWidth: 195 });
    // 视口 450 时侧栏最多 280：编辑器到 150 后列表收缩到 130
    expect(normalizeSidebarWidths(200, 370, 450)).toEqual({ listWidth: 130, drawerWidth: 150 });
    // 也保证单个面板不低于最小宽度
    expect(normalizeSidebarWidths(10, 20, 1440)).toEqual({ listWidth: MIN_LIST_WIDTH, drawerWidth: 180 });
  });

  it("拖拽内部分隔条与侧栏分隔条并持久化到 localStorage", () => {
    const { wrapper, layout } = mountLayout();
    layout.startInnerDrag(pointerDown(100));
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 150 }));
    expect(layout.listWidth.value).toBe(250);
    expect(layout.drawerWidth.value).toBe(320);
    window.dispatchEvent(new MouseEvent("pointerup"));
    expect(layout.dragging.value).toBeNull();
    let stored = JSON.parse(localStorage.getItem(SIDEBAR_LAYOUT_STORAGE_KEY)!);
    expect(stored).toEqual({ listWidth: 250, drawerWidth: 320 });

    layout.startSidebarDrag(pointerDown(100));
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 200 }));
    window.dispatchEvent(new MouseEvent("pointerup"));
    expect(layout.listWidth.value).toBe(250);
    expect(layout.drawerWidth.value).toBe(420);
    expect(layout.sidebarWidth.value).toBe(670);
    stored = JSON.parse(localStorage.getItem(SIDEBAR_LAYOUT_STORAGE_KEY)!);
    expect(stored).toEqual({ listWidth: 250, drawerWidth: 420 });

    // 重新挂载后恢复持久化宽度
    wrapper.unmount();
    const second = mountLayout();
    expect(second.layout.listWidth.value).toBe(250);
    expect(second.layout.drawerWidth.value).toBe(420);
    second.wrapper.unmount();
  });

  it("键盘方向键 / Shift 大步长 / Home 边界可调整宽度", () => {
    const { wrapper, layout } = mountLayout();
    layout.onInnerKeydown(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(layout.listWidth.value).toBe(210);
    layout.onInnerKeydown(new KeyboardEvent("keydown", { key: "ArrowLeft", shiftKey: true }));
    expect(layout.listWidth.value).toBe(160);
    layout.onInnerKeydown(new KeyboardEvent("keydown", { key: "Home" }));
    expect(layout.listWidth.value).toBe(MIN_LIST_WIDTH);
    layout.onInnerKeydown(new KeyboardEvent("keydown", { key: "End" }));
    expect(layout.drawerWidth.value).toBe(MIN_DRAWER_WIDTH);

    layout.onSidebarKeydown(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(layout.sidebarWidth.value).toBe(layout.listWidth.value + layout.drawerWidth.value);
    layout.onSidebarKeydown(new KeyboardEvent("keydown", { key: "End" }));
    expect(layout.sidebarWidth.value).toBe(layout.maxSidebarWidth.value);
    expect(layout.sidebarWidth.value).toBe(1440 - 200 - RESIZE_HANDLE_WIDTH);

    layout.resetLayout();
    expect(layout.listWidth.value).toBe(DEFAULT_LIST_WIDTH);
    expect(layout.drawerWidth.value).toBe(DEFAULT_DRAWER_WIDTH);
    wrapper.unmount();
  });

  it("非法 localStorage 数据回退默认值", () => {
    localStorage.setItem(SIDEBAR_LAYOUT_STORAGE_KEY, "not-json");
    const { wrapper, layout } = mountLayout();
    expect(layout.listWidth.value).toBe(DEFAULT_LIST_WIDTH);
    expect(layout.drawerWidth.value).toBe(DEFAULT_DRAWER_WIDTH);
    wrapper.unmount();
  });
});