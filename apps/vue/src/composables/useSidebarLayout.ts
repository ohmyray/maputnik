import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type { ComputedRef, Ref } from "vue";

/**
 * 三栏可拖拽布局（对应 React AppLayout 的 react-resizable-panels）：
 * - 左侧图层列表默认 200px，最小 100px；
 * - 中间图层编辑器默认 370px，最小 150px；
 * - 左侧整体（列表 + 编辑器）最小 280px，地图区域最小 200px；
 * - 拖拽 / 键盘方向键调整，并通过 localStorage 持久化。
 */
export const DEFAULT_LIST_WIDTH = 200;
export const DEFAULT_DRAWER_WIDTH = 370;
export const MIN_LIST_WIDTH = 100;
export const MIN_DRAWER_WIDTH = 150;
export const MIN_SIDEBAR_WIDTH = 280;
export const MIN_MAP_WIDTH = 200;
/** 侧栏与地图之间的分隔手柄宽度，与 styles.css 中 `.mut-app__resize-handle` 保持一致。 */
export const RESIZE_HANDLE_WIDTH = 5;
export const SIDEBAR_LAYOUT_STORAGE_KEY = "maputnik:vue:sidebar-layout";

const MAX_LIST_WIDTH = 800;
const MAX_DRAWER_WIDTH = 1200;
const KEYBOARD_STEP = 10;
const KEYBOARD_BIG_STEP = 50;
const WIDE_VIEWPORT_FALLBACK = 1440;

type PersistedWidths = {
  listWidth: number;
  drawerWidth: number;
};

export type SidebarResizeHandle = "inner" | "sidebar";

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function readViewportWidth(): number {
  if (typeof window === "undefined" || !Number.isFinite(window.innerWidth) || window.innerWidth <= 0) {
    return WIDE_VIEWPORT_FALLBACK;
  }
  return window.innerWidth;
}

function loadWidths(): PersistedWidths {
  const fallback = { listWidth: DEFAULT_LIST_WIDTH, drawerWidth: DEFAULT_DRAWER_WIDTH };
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(SIDEBAR_LAYOUT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedWidths>;
    if (
      typeof parsed.listWidth !== "number" || !Number.isFinite(parsed.listWidth)
      || typeof parsed.drawerWidth !== "number" || !Number.isFinite(parsed.drawerWidth)
    ) {
      return fallback;
    }
    return { listWidth: parsed.listWidth, drawerWidth: parsed.drawerWidth };
  } catch {
    return fallback;
  }
}

/** 把任意宽度收敛到当前视口允许的范围：先保证列表/编辑器最小宽度，再保证地图至少 200px。 */
export function normalizeSidebarWidths(
  listWidth: number,
  drawerWidth: number,
  viewportWidth: number,
): PersistedWidths {
  let list = clamp(Math.round(listWidth), MIN_LIST_WIDTH, MAX_LIST_WIDTH);
  let drawer = clamp(Math.round(drawerWidth), MIN_DRAWER_WIDTH, MAX_DRAWER_WIDTH);

  const maxSidebar = Math.max(
    MIN_SIDEBAR_WIDTH,
    Math.round(viewportWidth) - MIN_MAP_WIDTH - RESIZE_HANDLE_WIDTH,
  );
  let excess = list + drawer - maxSidebar;
  if (excess > 0) {
    const drawerCut = Math.min(excess, Math.max(0, drawer - MIN_DRAWER_WIDTH));
    drawer -= drawerCut;
    excess -= drawerCut;
  }
  if (excess > 0) {
    const listCut = Math.min(excess, Math.max(0, list - MIN_LIST_WIDTH));
    list -= listCut;
    excess -= listCut;
  }
  if (excess > 0) {
    drawer = Math.max(MIN_DRAWER_WIDTH, drawer - excess);
  }

  const minSidebar = Math.min(MIN_SIDEBAR_WIDTH, maxSidebar);
  if (list + drawer < minSidebar) {
    drawer += minSidebar - (list + drawer);
  }
  return { listWidth: list, drawerWidth: drawer };
}

export interface SidebarLayout {
  listWidth: ComputedRef<number>;
  drawerWidth: ComputedRef<number>;
  sidebarWidth: ComputedRef<number>;
  minSidebarWidth: ComputedRef<number>;
  maxSidebarWidth: ComputedRef<number>;
  viewportWidth: Ref<number>;
  dragging: Ref<SidebarResizeHandle | null>;
  startInnerDrag(event: PointerEvent | MouseEvent): void;
  startSidebarDrag(event: PointerEvent | MouseEvent): void;
  onInnerKeydown(event: KeyboardEvent): void;
  onSidebarKeydown(event: KeyboardEvent): void;
  resetLayout(): void;
}

export function useSidebarLayout(): SidebarLayout {
  const initial = loadWidths();
  const rawListWidth = ref(initial.listWidth);
  const rawDrawerWidth = ref(initial.drawerWidth);
  const viewportWidth = ref(readViewportWidth());
  const dragging = ref<SidebarResizeHandle | null>(null);

  const effective = computed(() => normalizeSidebarWidths(rawListWidth.value, rawDrawerWidth.value, viewportWidth.value));
  const listWidth = computed(() => effective.value.listWidth);
  const drawerWidth = computed(() => effective.value.drawerWidth);
  const sidebarWidth = computed(() => listWidth.value + drawerWidth.value);
  const minSidebarWidth = computed(() => Math.max(MIN_SIDEBAR_WIDTH, listWidth.value + MIN_DRAWER_WIDTH));
  const maxSidebarWidth = computed(() => (
    Math.max(minSidebarWidth.value, viewportWidth.value - MIN_MAP_WIDTH - RESIZE_HANDLE_WIDTH)
  ));

  function commit(list: number, drawer: number) {
    const next = normalizeSidebarWidths(list, drawer, viewportWidth.value);
    rawListWidth.value = next.listWidth;
    rawDrawerWidth.value = next.drawerWidth;
  }

  function persist() {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(
        SIDEBAR_LAYOUT_STORAGE_KEY,
        JSON.stringify({ listWidth: listWidth.value, drawerWidth: drawerWidth.value }),
      );
    } catch {
      // 隐私模式 / 存储受限时忽略持久化错误
    }
  }

  let dragStartX = 0;
  let dragStartList = 0;
  let dragStartDrawer = 0;

  function applyDrag(kind: SidebarResizeHandle, clientX: number) {
    const delta = clientX - dragStartX;
    if (kind === "inner") {
      const total = dragStartList + dragStartDrawer;
      const nextList = clamp(dragStartList + delta, MIN_LIST_WIDTH, total - MIN_DRAWER_WIDTH);
      commit(nextList, total - nextList);
    } else {
      const lower = Math.max(MIN_SIDEBAR_WIDTH, dragStartList + MIN_DRAWER_WIDTH);
      const upper = Math.max(lower, viewportWidth.value - MIN_MAP_WIDTH);
      const nextSidebar = clamp(dragStartList + dragStartDrawer + delta, lower, upper);
      commit(dragStartList, nextSidebar - dragStartList);
    }
  }

  function onPointerMove(event: PointerEvent | MouseEvent) {
    if (!dragging.value) return;
    applyDrag(dragging.value, event.clientX);
  }

  function stopDragging() {
    if (!dragging.value) return;
    dragging.value = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", stopDragging);
    window.removeEventListener("pointercancel", stopDragging);
    persist();
  }

  function startDrag(kind: SidebarResizeHandle, event: PointerEvent | MouseEvent) {
    if (typeof event.button === "number" && event.button !== 0) return;
    event.preventDefault();
    stopDragging();
    dragging.value = kind;
    dragStartX = event.clientX;
    dragStartList = listWidth.value;
    dragStartDrawer = drawerWidth.value;
    if (typeof window !== "undefined") {
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", stopDragging);
      window.addEventListener("pointercancel", stopDragging);
    }
  }

  function stepFor(event: KeyboardEvent): number {
    return event.shiftKey ? KEYBOARD_BIG_STEP : KEYBOARD_STEP;
  }

  function onInnerKeydown(event: KeyboardEvent) {
    const total = dragStartSafeTotal();
    let nextList: number | null = null;
    if (event.key === "ArrowLeft") nextList = listWidth.value - stepFor(event);
    else if (event.key === "ArrowRight") nextList = listWidth.value + stepFor(event);
    else if (event.key === "Home") nextList = MIN_LIST_WIDTH;
    else if (event.key === "End") nextList = total - MIN_DRAWER_WIDTH;
    if (nextList === null) return;
    event.preventDefault();
    const clamped = clamp(nextList, MIN_LIST_WIDTH, total - MIN_DRAWER_WIDTH);
    commit(clamped, total - clamped);
    persist();
  }

  function onSidebarKeydown(event: KeyboardEvent) {
    const lower = minSidebarWidth.value;
    const upper = maxSidebarWidth.value;
    let nextSidebar: number | null = null;
    if (event.key === "ArrowLeft") nextSidebar = sidebarWidth.value - stepFor(event);
    else if (event.key === "ArrowRight") nextSidebar = sidebarWidth.value + stepFor(event);
    else if (event.key === "Home") nextSidebar = lower;
    else if (event.key === "End") nextSidebar = upper;
    if (nextSidebar === null) return;
    event.preventDefault();
    const clamped = clamp(nextSidebar, lower, upper);
    commit(listWidth.value, clamped - listWidth.value);
    persist();
  }

  function dragStartSafeTotal(): number {
    return listWidth.value + drawerWidth.value;
  }

  function resetLayout() {
    rawListWidth.value = DEFAULT_LIST_WIDTH;
    rawDrawerWidth.value = DEFAULT_DRAWER_WIDTH;
    persist();
  }

  function onResize() {
    viewportWidth.value = readViewportWidth();
  }

  onMounted(() => {
    if (typeof window !== "undefined") window.addEventListener("resize", onResize);
  });
  onBeforeUnmount(() => {
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
    }
  });

  return {
    listWidth,
    drawerWidth,
    sidebarWidth,
    minSidebarWidth,
    maxSidebarWidth,
    viewportWidth,
    dragging,
    startInnerDrag: (event) => startDrag("inner", event),
    startSidebarDrag: (event) => startDrag("sidebar", event),
    onInnerKeydown,
    onSidebarKeydown,
    resetLayout,
  };
}