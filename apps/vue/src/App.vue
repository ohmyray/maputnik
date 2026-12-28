<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  ModalAddLayer,
  ModalCodeEditor,
  ModalDebug,
  ModalExport,
  ModalGlobalState,
  ModalOpen,
  ModalSettings,
  ModalShortcuts,
  ModalSources,
  useCordis,
  useStyleState,
} from "@maputnik/vue-ui";
import type { MappedError, StyleSpecificationWithId } from "@maputnik/core";
import AppToolbar from "./components/AppToolbar.vue";
import { useMapState } from "./composables/useMapState";
import { filterNameForView, isMapViewMode, type MapViewMode, type ModalName } from "./map-view";

/**
 * 应用外壳：只负责布局、弹窗装配、快捷键与底部校验错误栏。
 * 左 / 中 / 右三个区域全部由 `ctx.ui.panelsIn(area)` 动态决定，
 * 面板组件本身通过 Cordis 插件注册（见 packages/vue-ui/src/plugins 与 apps/vue/src/plugins）。
 */
const ctx = useCordis();
const state = useStyleState(ctx);
const { center, zoom, bearing, pitch, debug } = useMapState(ctx);

const leftPanels = computed(() => ctx.ui.panelsIn("left"));
const centerPanels = computed(() => ctx.ui.panelsIn("center"));
const rightPanels = computed(() => ctx.ui.panelsIn("right"));

const errors = computed(() => state.errors.value);
const visibleErrors = computed(() => errors.value.slice(0, 50));

const MODAL_NAMES: ModalName[] = [
  "settings", "sources", "open", "export", "addLayer", "globalState", "shortcuts", "debug", "codeEditor",
];
const activeModal = ref<ModalName | null>(null);
const mapView = ref<MapViewMode>(readInitialView());
const filterName = computed(() => filterNameForView(mapView.value));

function readInitialView(): MapViewMode {
  if (typeof location === "undefined") return "map";
  const view = new URLSearchParams(location.search).get("view");
  return view && isMapViewMode(view) ? view : "map";
}

function toggleModal(modal: ModalName) {
  activeModal.value = activeModal.value === modal ? null : modal;
}

function closeModal() {
  activeModal.value = null;
}

function openStyle(style: StyleSpecificationWithId) {
  ctx.style.load(style);
  closeModal();
}

function syncUrl() {
  if (typeof location === "undefined" || typeof history === "undefined") return;
  try {
    const url = new URL(location.href);
    if (activeModal.value) url.searchParams.set("modal", activeModal.value);
    else url.searchParams.delete("modal");
    if (mapView.value === "map") url.searchParams.delete("view");
    else url.searchParams.set("view", mapView.value);
    url.searchParams.set("layer", String(state.selectedLayerIndex.value));
    history.replaceState(history.state, "Maputnik", url.href);
  } catch {
    // 非浏览器或受限环境忽略 URL 同步
  }
}

function restoreFromUrl() {
  if (typeof location === "undefined") return;
  const params = new URLSearchParams(location.search);
  const modal = params.get("modal");
  if (modal) {
    const first = modal.split(",").find(name => (MODAL_NAMES as string[]).includes(name)) as ModalName | undefined;
    if (first) activeModal.value = first;
  }
  const layer = params.get("layer");
  if (layer) {
    const raw = layer.includes("~") ? layer.split("~")[1] : layer;
    const index = Number.parseInt(raw, 10);
    if (Number.isFinite(index) && index >= 0 && index < state.layers.value.length) {
      ctx.style.selectLayer(index);
    }
  }
}

watch(mapView, (view) => {
  ctx.map.setInspectMode(view === "inspect");
  syncUrl();
}, { immediate: true });
watch(activeModal, syncUrl);
watch(() => state.selectedLayerIndex.value, syncUrl);

function errorLabel(error: MappedError): string {
  if (error.parsed?.type === "layer") {
    const layer = state.layers.value[error.parsed.data.index];
    const id = layer ? layer.id : `#${error.parsed.data.index}`;
    return `[${id}] ${error.parsed.data.message ?? error.message}`;
  }
  return error.message;
}

function focusError(error: MappedError) {
  if (error.parsed?.type === "layer") {
    ctx.style.selectLayer(error.parsed.data.index);
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor")) return true;
  return false;
}

function onKeydown(event: KeyboardEvent) {
  const mod = event.metaKey || event.ctrlKey;
  if (!mod) return;
  const key = event.key.toLowerCase();
  if (key === "z" && !event.shiftKey) {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
    ctx.style.undo();
  } else if ((key === "z" && event.shiftKey) || (key === "y" && event.ctrlKey)) {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
    ctx.style.redo();
  }
}

function onKeyup(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === "Escape") {
    activeModal.value = null;
    if (event.target instanceof HTMLElement) event.target.blur();
    return;
  }
  const editing = isEditableTarget(document.activeElement) || isEditableTarget(event.target);
  if (editing && activeModal.value !== "shortcuts") return;

  switch (event.key) {
    case "?":
      toggleModal("shortcuts");
      break;
    case "o":
      toggleModal("open");
      break;
    case "e":
      toggleModal("export");
      break;
    case "d":
      toggleModal("sources");
      break;
    case "s":
      toggleModal("settings");
      break;
    case "g":
      toggleModal("globalState");
      break;
    case "i":
      mapView.value = mapView.value === "map" ? "inspect" : "map";
      break;
    case "m": {
      const canvas = document.querySelector(".maplibregl-canvas") as HTMLElement | null;
      canvas?.focus();
      break;
    }
    case "!":
      toggleModal("debug");
      break;
    default:
      break;
  }
}

onMounted(() => {
  restoreFromUrl();
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("keyup", onKeyup);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("keyup", onKeyup);
});
</script>

<template>
  <div
    class="mut-app"
    :class="filterName ? `mut-app--view-filter-${filterName}` : undefined"
    :data-map-view="mapView"
  >
    <AppToolbar :map-view="mapView" @open-modal="toggleModal" @update:map-view="mapView = $event" />

    <div class="mut-app__body">
      <aside class="mut-app__pane mut-app__pane--left">
        <div
          v-for="panel in leftPanels"
          :key="panel.id"
          class="mut-app__panel"
          role="region"
          :aria-label="panel.title"
          :data-panel-id="panel.id"
        >
          <component :is="panel.component" v-bind="panel.props" />
        </div>
      </aside>

      <section class="mut-app__pane mut-app__pane--center">
        <div
          v-for="panel in centerPanels"
          :key="panel.id"
          class="mut-app__panel"
          role="region"
          :aria-label="panel.title"
          :data-panel-id="panel.id"
        >
          <component :is="panel.component" v-bind="panel.props" />
        </div>
      </section>

      <main class="mut-app__pane mut-app__pane--right">
        <div
          v-for="panel in rightPanels"
          :key="panel.id"
          class="mut-app__panel"
          role="region"
          :aria-label="panel.title"
          :data-panel-id="panel.id"
        >
          <component :is="panel.component" v-bind="panel.props" />
        </div>
      </main>
    </div>

    <footer
      class="mut-app__status"
      :class="{ 'has-errors': errors.length > 0 }"
      data-wd-key="validation-status"
    >
      <template v-if="errors.length > 0">
        <span class="mut-app__status-count">⚠ {{ errors.length }} 个校验错误</span>
        <ul class="mut-app__error-list">
          <li v-for="(error, idx) in visibleErrors" :key="idx">
            <button
              type="button"
              class="mut-app__error-item"
              :title="error.message"
              @click="focusError(error)"
            >{{ errorLabel(error) }}</button>
          </li>
        </ul>
      </template>
      <span v-else class="mut-app__status-ok">✓ 样式校验通过，没有发现错误</span>
    </footer>

    <ModalOpen v-if="activeModal === 'open'" @close="closeModal" @open="openStyle" />
    <ModalExport v-if="activeModal === 'export'" @close="closeModal" />
    <ModalSources v-if="activeModal === 'sources'" @close="closeModal" />
    <ModalSettings
      v-if="activeModal === 'settings'"
      :current-view="{ center, zoom, bearing, pitch }"
      @close="closeModal"
    />
    <ModalAddLayer v-if="activeModal === 'addLayer'" @close="closeModal" />
    <ModalGlobalState v-if="activeModal === 'globalState'" @close="closeModal" />
    <ModalShortcuts v-if="activeModal === 'shortcuts'" @close="closeModal" />
    <ModalDebug
      v-if="activeModal === 'debug'"
      :debug-options="debug"
      :view="{ center, zoom }"
      @close="closeModal"
      @update:debug="ctx.map.setDebugOptions($event)"
    />
    <ModalCodeEditor v-if="activeModal === 'codeEditor'" @close="closeModal" />
  </div>
</template>