<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Icon, downloadText, formatJsonSyntaxError, mapSettingsTitleKey, setLanguage, t, useCordis, useStyleState } from "@maputnik/vue-ui";
import { exportBaseName, rendererFromMetadata, serializeExportStyle } from "@maputnik/core";
import pkg from "../../../../package.json";
import logoUrl from "../assets/maputnik-logo.svg";
import { useTheme } from "../composables/useTheme";
import { createBlankStyle, createDemoStyle } from "../demo-style";
import { calculateVisibleToolbarCount } from "../toolbar-layout";
import type { ToolbarItem } from "../toolbar";
import type { MapViewMode, ModalName } from "../map-view";
import { focusMapSurface } from "../map-view";
import ToolbarItemView from "./ToolbarItem.vue";

/**
 * 顶部工具栏（对应 React 版 AppToolbar.tsx）：
 * 品牌 / 版本号、撤销重做、全部弹窗入口、视图与语言选择器；
 * 空间不足时按 React 版优先级把低优先级入口收进溢出菜单（nav:menu），
 * 并保留额外的演示样式 / 导入导出等开发便捷入口（同样参与溢出）。
 * 所有命令直接调用 Cordis 服务 `ctx.style`，弹窗由应用外壳管理。
 */
const props = withDefaults(defineProps<{ mapView?: MapViewMode }>(), {
  mapView: "map",
});

const emit = defineEmits<{
  (e: "open-modal", modal: ModalName): void;
  (e: "update:mapView", view: MapViewMode): void;
}>();

const ctx = useCordis();
const state = useStyleState(ctx);
const { theme, toggleTheme } = useTheme();

const appName = pkg.name;
const appVersion = pkg.version;
const OVERFLOW_MENU_BUTTON_WIDTH = 44;

const fileInput = ref<HTMLInputElement | null>(null);
const actionsWrap = ref<HTMLElement | null>(null);
const measureRef = ref<HTMLElement | null>(null);
const menuContainerRef = ref<HTMLElement | null>(null);
const menuOpen = ref(false);
const visibleCount = ref(Number.MAX_SAFE_INTEGER);
let resizeObserver: ResizeObserver | undefined;

const toast = ref("");
const toastKind = ref<"info" | "error">("info");
let toastTimer: number | undefined;

const errorCount = computed(() => state.errors.value.length);
const themeToggleLabel = computed(() => (
  theme.value === "dark" ? t("Switch to light theme") : t("Switch to dark theme")
));
const styleName = computed(() => {
  const { name, id } = state.style.value;
  if (typeof name === "string" && name) return name;
  if (typeof id === "string" && id) return id;
  return t("Untitled style");
});
const renderer = computed(() => rendererFromMetadata(state.style.value.metadata));

function flash(text: string, kind: "info" | "error" = "info") {
  toast.value = text;
  toastKind.value = kind;
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (toast.value === text) toast.value = "";
  }, 3200);
}

function openModal(modal: ModalName) {
  emit("open-modal", modal);
}

function skipTo(target: "layer-list" | "layer-editor" | "map") {
  if (typeof document === "undefined") return;
  if (target === "map") {
    focusMapSurface();
    return;
  }
  // 与 React 一致：图层列表 / 图层编辑器直接聚焦对应的可交互容器。
  const element = document.querySelector(`#skip-target-${target}`);
  if (element instanceof HTMLElement) element.focus();
}

function loadDemo() {
  ctx.style.load(createDemoStyle());
  flash(t("Demo style loaded"));
}

function newBlank() {
  ctx.style.load(createBlankStyle());
  flash(t("Blank style created"));
}

function undo() {
  ctx.style.undo();
}

function redo() {
  ctx.style.redo();
}

function pickFile() {
  fileInput.value?.click();
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const text = await file.text();
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      throw new Error(formatJsonSyntaxError(err instanceof Error ? err.message : String(err)));
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(t("Style must be a JSON object"));
    }
    if (parsed.version !== 8) {
      throw new Error(t("Unsupported style version (expected 8)"));
    }
    if (!Array.isArray(parsed.layers)) {
      throw new Error(t("Style is missing a layers array"));
    }
    if (!parsed.sources || typeof parsed.sources !== "object" || Array.isArray(parsed.sources)) {
      throw new Error(t("Style is missing a sources object"));
    }
    if (!parsed.layers.every((layer: unknown) => layer && typeof layer === "object" && !Array.isArray(layer)
      && typeof (layer as any).id === "string" && typeof (layer as any).type === "string")) {
      throw new Error(t("Every layer must be an object with string id and type"));
    }
    if (!Object.values(parsed.sources).every(source => source && typeof source === "object" && !Array.isArray(source))) {
      throw new Error(t("Every source must be a JSON object"));
    }
    ctx.style.load(parsed);
    flash(t("Imported {name}", { name: file.name }));
  } catch (err) {
    flash(t("Import failed: {message}", { message: err instanceof Error ? err.message : String(err) }), "error");
  }
}

function exportStyle() {
  const name = `${exportBaseName(state.style.value)}.json`;
  downloadText(name, serializeExportStyle(state.style.value), "application/json");
  flash(t("Exported JSON"));
}

/**
 * 优先级与 React 版 AppToolbar 的 toolbarItems 完全一致：
 * open → export → codeEditor → sources → settings → globalState → view → language → maplibreSettings → help，
 * 额外的 Vue 便捷入口排在 help 之后，空间不足时优先进入溢出菜单。
 */
const toolbarItems = computed<ToolbarItem[]>(() => [
  {
    id: "open",
    kind: "action",
    wdKey: "nav:open",
    label: t("Open"),
    title: `${t("Open")} (o)`,
    run: () => openModal("open"),
  },
  {
    id: "export",
    kind: "action",
    wdKey: "nav:export",
    label: t("Save"),
    title: `${t("Save")} (e)`,
    run: () => openModal("export"),
  },
  {
    id: "codeEditor",
    kind: "action",
    wdKey: "nav:code-editor",
    label: t("Code Editor"),
    title: t("Code Editor"),
    run: () => openModal("codeEditor"),
  },
  {
    id: "sources",
    kind: "action",
    wdKey: "nav:sources",
    label: t("Data Sources"),
    title: `${t("Data Sources")} (d)`,
    run: () => openModal("sources"),
  },
  {
    id: "settings",
    kind: "action",
    wdKey: "nav:settings",
    label: t("Style Settings"),
    title: `${t("Style Settings")} (s)`,
    run: () => openModal("settings"),
  },
  {
    id: "globalState",
    kind: "action",
    wdKey: "nav:global-state",
    label: t("Global State"),
    title: `${t("Global State")} (g)`,
    run: () => openModal("globalState"),
  },
  {
    id: "view",
    kind: "view",
    wdKey: "nav:inspect",
    label: t("View"),
  },
  {
    id: "language",
    kind: "language",
    wdKey: "nav:language",
    label: t("Language"),
  },
  {
    id: "maplibreSettings",
    kind: "action",
    wdKey: "nav:maplibre-settings",
    label: t(mapSettingsTitleKey(renderer.value)),
    title: `${t(mapSettingsTitleKey(renderer.value))} (!)`,
    run: () => openModal("debug"),
  },
  {
    id: "help",
    kind: "link",
    wdKey: "nav:help",
    label: t("Help"),
    title: t("Help"),
    href: "https://github.com/maplibre/maputnik/wiki",
  },
  {
    id: "addLayer",
    kind: "action",
    wdKey: "toolbar-add-layer",
    label: t("Add Layer"),
    title: t("Add Layer"),
    run: () => openModal("addLayer"),
  },
  {
    id: "shortcuts",
    kind: "action",
    wdKey: "toolbar-shortcuts",
    label: t("Shortcuts"),
    title: `${t("Shortcuts")} (?)`,
    run: () => openModal("shortcuts"),
  },
  {
    id: "loadDemo",
    kind: "action",
    wdKey: "toolbar-load-demo",
    label: t("Load demo style"),
    run: loadDemo,
  },
  {
    id: "newBlank",
    kind: "action",
    wdKey: "toolbar-new-blank",
    label: t("New blank style"),
    run: newBlank,
  },
  {
    id: "importJson",
    kind: "action",
    wdKey: "toolbar-import",
    label: t("Import JSON"),
    title: t("Import a JSON style file"),
    run: pickFile,
  },
  {
    id: "downloadJson",
    kind: "action",
    wdKey: "toolbar-download-json",
    label: t("Download JSON"),
    title: t("Download current style JSON"),
    run: exportStyle,
  },
]);

const visibleItems = computed(() => toolbarItems.value.slice(0, visibleCount.value));
const overflowItems = computed(() => toolbarItems.value.slice(visibleCount.value));

function closeMenu() {
  menuOpen.value = false;
}

function updateVisibleCount() {
  const wrap = actionsWrap.value;
  const measure = measureRef.value;
  if (!wrap || !measure) return;
  const itemWidths = Array.from(measure.children).map(el => Math.ceil(el.getBoundingClientRect().width));
  const nextVisibleCount = calculateVisibleToolbarCount(
    itemWidths,
    wrap.clientWidth,
    OVERFLOW_MENU_BUTTON_WIDTH,
  );
  if (nextVisibleCount !== visibleCount.value) {
    visibleCount.value = nextVisibleCount;
    if (nextVisibleCount >= itemWidths.length) {
      closeMenu();
    }
  }
}

function handleItemTrigger(item: ToolbarItem) {
  closeMenu();
  item.run?.();
}

function handleViewChange(view: MapViewMode) {
  closeMenu();
  emit("update:mapView", view);
}

function handleLanguageChange(language: string) {
  closeMenu();
  setLanguage(language);
}

function onDocumentMouseDown(event: MouseEvent) {
  if (!menuOpen.value) return;
  const container = menuContainerRef.value;
  if (container && event.target instanceof Node && !container.contains(event.target)) {
    closeMenu();
  }
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape" && menuOpen.value) closeMenu();
}

watch(toolbarItems, async () => {
  await nextTick();
  visibleCount.value = Math.min(visibleCount.value, toolbarItems.value.length);
  updateVisibleCount();
});

onMounted(() => {
  visibleCount.value = toolbarItems.value.length;
  if (typeof window !== "undefined") window.addEventListener("resize", updateVisibleCount);
  if (typeof document !== "undefined") {
    document.addEventListener("mousedown", onDocumentMouseDown);
    document.addEventListener("keydown", onDocumentKeyDown);
  }
  void nextTick(() => {
    updateVisibleCount();
    if (typeof ResizeObserver !== "undefined" && actionsWrap.value) {
      resizeObserver = new ResizeObserver(() => updateVisibleCount());
      resizeObserver.observe(actionsWrap.value);
    }
  });
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  if (typeof window !== "undefined") {
    window.removeEventListener("resize", updateVisibleCount);
    if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  }
  if (typeof document !== "undefined") {
    document.removeEventListener("mousedown", onDocumentMouseDown);
    document.removeEventListener("keydown", onDocumentKeyDown);
  }
});
</script>

<template>
  <nav class="mut-toolbar" data-wd-key="app-toolbar">
    <div class="mut-toolbar__inner">
      <div class="mut-toolbar__brand">
        <button type="button" class="mut-toolbar__skip" data-wd-key="root:skip:layer-list" @click="skipTo('layer-list')">
          {{ t("Layers list") }}
        </button>
        <button type="button" class="mut-toolbar__skip" data-wd-key="root:skip:layer-editor" @click="skipTo('layer-editor')">
          {{ t("Layer editor") }}
        </button>
        <button type="button" class="mut-toolbar__skip" data-wd-key="root:skip:map-view" @click="skipTo('map')">
          {{ t("Map view") }}
        </button>
        <a
          class="mut-toolbar__logo-link"
          href="https://github.com/maplibre/maputnik"
          target="_blank"
          rel="noopener noreferrer"
          :title="`${appName} v${appVersion} · Vue · Cordis Workspace`"
        >
          <img class="mut-toolbar__logo" :src="logoUrl" :alt="t('Maputnik on GitHub')" />
          <h1 class="mut-toolbar__brand-text">
            <span class="mut-toolbar__name">{{ appName }}</span>
            <span class="mut-toolbar__version">v{{ appVersion }}</span>
          </h1>
        </a>
      </div>

      <div class="mut-toolbar__controls">
        <span class="mut-toolbar__style" :title="styleName">
          <span class="mut-toolbar__style-name">{{ styleName }}</span>
        </span>
        <div class="mut-toolbar__group">
          <button
            type="button"
            class="mut-btn mut-toolbar__btn mut-toolbar__icon-btn"
            :disabled="!state.canUndo.value"
            :aria-label="t('Undo')"
            :title="`${t('Undo')} (Ctrl/⌘+Z)`"
            data-wd-key="toolbar-undo"
            @click="undo"
          >
            <Icon name="undo" :size="16" />
          </button>
          <button
            type="button"
            class="mut-btn mut-toolbar__btn mut-toolbar__icon-btn"
            :disabled="!state.canRedo.value"
            :aria-label="t('Redo')"
            :title="`${t('Redo')} (Ctrl/⌘+Shift+Z)`"
            data-wd-key="toolbar-redo"
            @click="redo"
          >
            <Icon name="redo" :size="16" />
          </button>
        </div>
      </div>

      <div ref="actionsWrap" class="mut-toolbar__actions-wrap">
        <div v-if="overflowItems.length > 0" ref="menuContainerRef" class="mut-toolbar__menu-container">
          <button
            type="button"
            class="mut-toolbar__action mut-toolbar__menu-button"
            data-wd-key="nav:menu"
            :aria-label="t('Menu')"
            :title="t('Menu')"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          >
            <Icon name="more-horizontal" :size="18" />
          </button>
          <div v-if="menuOpen" class="mut-toolbar__menu" role="menu" data-wd-key="nav:menu-dropdown">
            <ToolbarItemView
              v-for="item in overflowItems"
              :key="item.id"
              :item="item"
              :map-view="props.mapView"
              :renderer="renderer"
              @trigger="handleItemTrigger"
              @update:map-view="handleViewChange"
              @update:language="handleLanguageChange"
            />
          </div>
        </div>
        <div class="mut-toolbar__actions" role="navigation" :aria-label="t('Toolbar')">
          <ToolbarItemView
            v-for="item in visibleItems"
            :key="item.id"
            :item="item"
            :map-view="props.mapView"
            :renderer="renderer"
            @trigger="handleItemTrigger"
            @update:map-view="handleViewChange"
            @update:language="handleLanguageChange"
          />
        </div>
      </div>

      <span
        class="mut-toolbar__status"
        :class="errorCount > 0 ? 'has-errors' : 'is-ok'"
        role="status"
        aria-live="polite"
        data-wd-key="toolbar-validation"
      >
        <Icon :name="errorCount > 0 ? 'alert-triangle' : 'check-circle'" :size="14" />
        <span>{{ errorCount > 0 ? t("{count} validation errors", { count: errorCount }) : t("Validation passed") }}</span>
      </span>

      <button
        type="button"
        class="mut-icon-btn mut-toolbar__theme"
        :aria-label="themeToggleLabel"
        :title="themeToggleLabel"
        :aria-pressed="theme === 'dark'"
        data-wd-key="toolbar-theme-toggle"
        @click="toggleTheme"
      >
        <Icon :name="theme === 'dark' ? 'sun' : 'moon'" :size="16" />
      </button>

      <div ref="measureRef" class="mut-toolbar__measure" aria-hidden="true">
        <ToolbarItemView
          v-for="item in toolbarItems"
          :key="`measure:${item.id}`"
          :item="item"
          :map-view="props.mapView"
          :renderer="renderer"
          measure
        />
      </div>

      <input
        ref="fileInput"
        class="mut-toolbar__file"
        type="file"
        accept="application/json,.json"
        data-wd-key="toolbar-file-input"
        @change="onFileChange"
      />
    </div>

    <div v-if="toast" class="mut-toolbar__toast" :class="`is-${toastKind}`" role="status" aria-live="polite" data-wd-key="toolbar-toast">
      {{ toast }}
    </div>
  </nav>
</template>