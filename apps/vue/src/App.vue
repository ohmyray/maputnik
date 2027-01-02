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
  t,
  formatStyleErrorMessage,
  useCordis,
  useStyleState,
} from "@maputnik/vue-ui";
import { formatLayerId, hashStyle, rendererFromMetadata, type MappedError, type StyleSpecificationWithId } from "@maputnik/core";
import AppToolbar from "./components/AppToolbar.vue";
import { useMapState } from "./composables/useMapState";
import { useSidebarLayout } from "./composables/useSidebarLayout";
import { useTheme } from "./composables/useTheme";
import { filterNameForView, focusMapSurface, isMapViewMode, type MapViewMode, type ModalName } from "./map-view";

/**
 * 应用外壳：只负责布局、弹窗装配、快捷键与底部校验错误栏。
 * 左 / 中 / 右三个区域全部由 `ctx.ui.panelsIn(area)` 动态决定，
 * 面板组件本身通过 Cordis 插件注册（见 packages/vue-ui/src/plugins 与 apps/vue/src/plugins）。
 */
const ctx = useCordis();
const state = useStyleState(ctx);
useTheme();
const { center, zoom, bearing, pitch, debug } = useMapState(ctx);
const {
  listWidth,
  drawerWidth,
  sidebarWidth,
  minSidebarWidth,
  maxSidebarWidth,
  dragging,
  startInnerDrag,
  startSidebarDrag,
  onInnerKeydown,
  onSidebarKeydown,
  resetLayout,
} = useSidebarLayout();

const leftPanels = computed(() => ctx.ui.panelsIn("left"));
const centerPanels = computed(() => ctx.ui.panelsIn("center"));
const rightPanels = computed(() => ctx.ui.panelsIn("right"));

const renderer = computed(() => rendererFromMetadata(state.style.value.metadata));
const errors = computed(() => state.errors.value);
const infos = ref<string[]>(ctx.style.infos ? [...ctx.style.infos] : []);

const MODAL_NAMES: ModalName[] = [
  "settings", "sources", "open", "export", "addLayer", "globalState", "shortcuts", "debug", "codeEditor",
];
const openModals = ref<ModalName[]>([]);
const fileHandle = ref<FileSystemFileHandle | null>(null);
const openStyleUrl = ref("");
const mapView = ref<MapViewMode>(readInitialView());
const filterName = computed(() => filterNameForView(mapView.value));

function readInitialView(): MapViewMode {
  if (typeof location === "undefined") return "map";
  const view = new URLSearchParams(location.search).get("view");
  return view && isMapViewMode(view) ? view : "map";
}

function isModalOpen(modal: ModalName): boolean {
  return openModals.value.includes(modal);
}

function toggleModal(modal: ModalName) {
  if (isModalOpen(modal)) {
    openModals.value = openModals.value.filter(name => name !== modal);
  } else {
    openModals.value = [...openModals.value, modal];
  }
}

function closeModal(modal?: ModalName) {
  if (modal) {
    openModals.value = openModals.value.filter(name => name !== modal);
  } else {
    openModals.value = [];
  }
}

function openStyle(style: StyleSpecificationWithId, handle?: FileSystemFileHandle | null) {
  fileHandle.value = handle ?? null;
  ctx.style.load(style);
  closeModal("open");
}

function setFileHandle(handle: FileSystemFileHandle | null) {
  fileHandle.value = handle;
}

function syncUrl() {
  if (typeof location === "undefined" || typeof history === "undefined") return;
  try {
    const url = new URL(location.href);
    const open = MODAL_NAMES.filter(name => openModals.value.includes(name));
    if (open.length > 0) url.searchParams.set("modal", open.join(","));
    else url.searchParams.delete("modal");
    if (mapView.value === "map") url.searchParams.delete("view");
    else url.searchParams.set("view", mapView.value);
    url.searchParams.set("layer", `${hashStyle(state.style.value)}~${state.selectedLayerIndex.value}`);
    history.replaceState(history.state, "Maputnik", url.href);
  } catch {
    // 非浏览器或受限环境忽略 URL 同步
  }
}

function restoreFromUrl() {
  if (typeof location === "undefined") return;
  const params = new URLSearchParams(location.search);
  const modal = params.get("modal");
  if (modal && modal !== "") {
    const names = modal.split(",").filter(name => (MODAL_NAMES as string[]).includes(name)) as ModalName[];
    openModals.value = Array.from(new Set(names));
  }
  const layer = params.get("layer");
  if (layer) {
    const parts = layer.split("~");
    if (parts.length === 2) {
      const [hashVal, indexRaw] = parts;
      const index = Number.parseInt(indexRaw, 10);
      const hashMatches = hashVal === "-" || Number.parseInt(hashVal, 10) === hashStyle(state.style.value);
      if (hashMatches && Number.isFinite(index) && index >= 0 && index < state.layers.value.length) {
        ctx.style.selectLayer(index);
      }
    }
  }
}

// 先根据地址栏恢复初始弹窗 / 选中图层，再启动 URL 同步（避免 immediate watch 覆盖入参）
restoreFromUrl();

watch(mapView, (view) => {
  ctx.map.setInspectMode(view === "inspect");
  syncUrl();
}, { immediate: true });
watch(openModals, syncUrl, { deep: true });
watch(() => state.selectedLayerIndex.value, syncUrl);
watch(() => state.style.value, syncUrl);
// 对齐 React：切换渲染器时回到普通地图视图（不再停留于检查器配色）
watch(renderer, (value, previous) => {
  if (value !== previous && mapView.value !== "map") mapView.value = "map";
});

/** 对应 React AppMessagePanel：图层错误显示为 `Layer 'id': message` + 切换到图层按钮。 */
function layerIdLabel(error: MappedError): string {
  if (error.parsed?.type !== "layer") return "";
  const { index } = error.parsed.data;
  const layer = state.layers.value[index];
  if (!layer || typeof layer !== "object" || Array.isArray(layer)) return `#${index}`;
  return formatLayerId((layer as any).id) || t("Unnamed layer");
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

let escapeConsumedByWidget = false;

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") escapeConsumedByWidget = event.defaultPrevented;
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
    if (escapeConsumedByWidget) {
      escapeConsumedByWidget = false;
      return;
    }
    closeModal();
    // 弹窗在 keydown 已关闭并把焦点归还给触发按钮，不能在 keyup 再把该按钮 blur 掉；
    // 仅当 Escape 作用在可编辑控件或地图画布上时取消其焦点。
    const target = event.target;
    if (target instanceof HTMLElement && (isEditableTarget(target) || target.closest(".maplibregl-canvas"))) {
      target.blur();
    }
    return;
  }
  // 弹窗打开时禁用后台快捷键（仅保留 `?` 帮助与 Escape 关闭），避免焦点在弹窗按钮/复选框上时误开其他弹窗或切换视图
  if (openModals.value.length > 0 && !isModalOpen("shortcuts") && event.key !== "?") return;
  const editing = isEditableTarget(document.activeElement) || isEditableTarget(event.target);
  if (editing && !isModalOpen("shortcuts")) return;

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
    case "m":
      focusMapSurface();
      break;
    case "!":
      toggleModal("debug");
      break;
    default:
      break;
  }
}

const offInfos = ctx.on("style/infos", (messages) => {
  infos.value = [...messages];
});

onMounted(() => {
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("keyup", onKeyup);
});
onBeforeUnmount(() => {
  offInfos();
  window.removeEventListener("keydown", onKeydown);
  window.removeEventListener("keyup", onKeyup);
});
</script>

<template>
  <div
    class="mut-app"
    :class="[
      filterName ? `mut-app--view-filter-${filterName}` : undefined,
      dragging ? `mut-app--resizing mut-app--resizing-${dragging}` : undefined,
    ]"
    :data-map-view="mapView"
  >
    <AppToolbar :map-view="mapView" @open-modal="toggleModal" @update:map-view="mapView = $event" />

    <div class="mut-app__body">
      <aside
        class="mut-app__sidebar"
        :style="{ width: `${sidebarWidth}px`, flexBasis: `${sidebarWidth}px` }"
        data-wd-key="sidebar-panel"
      >
        <div
          class="mut-app__pane mut-app__pane--left"
          :style="{ width: `${listWidth}px`, flexBasis: `${listWidth}px` }"
          data-wd-key="layer-list-panel"
        >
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
        </div>

        <div
          class="mut-app__resize-handle"
          :class="{ 'is-dragging': dragging === 'inner' }"
          role="separator"
          aria-orientation="vertical"
          :aria-label="t('Drag to resize the layer list')"
          :title="t('Drag to resize the layer list')"
          :aria-valuenow="listWidth"
          :aria-valuemin="100"
          :aria-valuemax="listWidth + drawerWidth - 150"
          tabindex="0"
          data-wd-key="inner-resize-handle"
          @pointerdown="startInnerDrag"
          @keydown="onInnerKeydown"
          @dblclick="resetLayout"
        ></div>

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
      </aside>

      <div
        class="mut-app__resize-handle"
        :class="{ 'is-dragging': dragging === 'sidebar' }"
        role="separator"
        aria-orientation="vertical"
        :aria-label="t('Drag to resize the sidebar')"
        :title="t('Drag to resize the sidebar')"
        :aria-valuenow="sidebarWidth"
        :aria-valuemin="minSidebarWidth"
        :aria-valuemax="maxSidebarWidth"
        tabindex="0"
        data-wd-key="sidebar-resize-handle"
        @pointerdown="startSidebarDrag"
        @keydown="onSidebarKeydown"
        @dblclick="resetLayout"
      ></div>

      <main class="mut-app__pane mut-app__pane--right" data-wd-key="map-panel">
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

    <!-- 对应 React AppMessagePanel：仅在存在校验错误或撤销/重做信息时显示 -->
    <footer
      v-if="errors.length > 0 || infos.length > 0"
      class="mut-app__status maputnik-message-panel"
      :class="{ 'has-errors': errors.length > 0 }"
      data-wd-key="validation-status"
    >
      <template v-if="errors.length > 0">
        <p
          v-for="(error, idx) in errors"
          :key="`error-${idx}`"
          class="mut-app__message maputnik-message-panel-error"
          :title="formatStyleErrorMessage(error.message)"
        >
          <template v-if="error.parsed?.type === 'layer'">
            {{ t("Layer") }} <span>{{ layerIdLabel(error) }}</span>：{{ formatStyleErrorMessage(error.parsed.data.message ?? error.message) }}
            <template v-if="state.selectedLayerIndex.value !== error.parsed.data.index">
              &nbsp;&mdash;&nbsp;
              <button
                type="button"
                class="mut-link-btn maputnik-message-panel__switch-button"
                @click="focusError(error)"
              >{{ t("switch to layer") }}</button>
            </template>
          </template>
          <template v-else>{{ formatStyleErrorMessage(error.message) }}</template>
        </p>
      </template>
      <template v-if="infos.length > 0">
        <p v-for="(info, idx) in infos" :key="`info-${idx}`" class="mut-app__message">{{ info }}</p>
      </template>
    </footer>

    <ModalOpen
      v-if="isModalOpen('open')"
      :file-handle="fileHandle"
      :url="openStyleUrl"
      @update:url="openStyleUrl = $event"
      @close="closeModal('open')"
      @open="openStyle"
    />
    <ModalExport
      v-if="isModalOpen('export')"
      :file-handle="fileHandle"
      @close="closeModal('export')"
      @set-file-handle="setFileHandle"
    />
    <ModalSources v-if="isModalOpen('sources')" @close="closeModal('sources')" />
    <ModalSettings
      v-if="isModalOpen('settings')"
      :current-view="{ center, zoom, bearing, pitch }"
      @close="closeModal('settings')"
    />
    <ModalAddLayer v-if="isModalOpen('addLayer')" @close="closeModal('addLayer')" />
    <ModalGlobalState v-if="isModalOpen('globalState')" @close="closeModal('globalState')" />
    <ModalShortcuts v-if="isModalOpen('shortcuts')" :renderer="renderer" @close="closeModal('shortcuts')" />
    <ModalDebug
      v-if="isModalOpen('debug')"
      :debug-options="debug"
      :renderer="renderer"
      :view="{ center, zoom }"
      @close="closeModal('debug')"
      @update:debug="ctx.map.setDebugOptions($event)"
    />
    <ModalCodeEditor v-if="isModalOpen('codeEditor')" @close="closeModal('codeEditor')" />
  </div>
</template>