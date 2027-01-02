<script setup lang="ts">
import { computed, onBeforeUnmount } from "vue";
import NumberInput from "../NumberInput.vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";
import { mapSettingsTitleKey } from "../../map-settings-label";

/**
 * 调试设置弹窗（对应 React 版 ModalDebug.tsx / Maplibre Settings）：
 * MapLibre / Mapbox GL 渲染器下开关瓦片边界、碰撞框、过绘制检查并设置 maxZoom；
 * OpenLayers 渲染器下只提供 debugToolbox（坐标/中心/旋转调试浮层）开关。
 */
type DebugOptions = {
  showTileBoundaries?: boolean;
  showCollisionBoxes?: boolean;
  showOverdrawInspector?: boolean;
  maxZoom?: number;
  debugToolbox?: boolean;
};

const props = withDefaults(defineProps<{
  debugOptions?: DebugOptions;
  view?: { center: [number, number]; zoom: number };
  renderer?: string;
}>(), {
  debugOptions: () => ({}),
  renderer: "mlgljs",
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:debug", value: DebugOptions): void;
}>();

const options = computed(() => props.debugOptions ?? {});
const settingsTitle = computed(() => mapSettingsTitleKey(props.renderer));
const isOpenLayers = computed(() => settingsTitle.value === "OpenLayers Settings");
const toggles = [
  "showTileBoundaries",
  "showCollisionBoxes",
  "showOverdrawInspector",
] as const;

const toggleLabels: Record<typeof toggles[number], string> = {
  showTileBoundaries: "Show tile boundaries",
  showCollisionBoxes: "Show collision boxes",
  showOverdrawInspector: "Show overdraw inspector",
};

function toggle(key: typeof toggles[number], event: Event) {
  emit("update:debug", { [key]: (event.target as HTMLInputElement).checked });
}

function toggleDebugToolbox(event: Event) {
  emit("update:debug", { debugToolbox: (event.target as HTMLInputElement).checked });
}

let maxZoomTimer: number | undefined;
let hasPendingMaxZoom = false;
let pendingMaxZoom: number | undefined;

function flushMaxZoom() {
  if (maxZoomTimer !== undefined) {
    window.clearTimeout(maxZoomTimer);
    maxZoomTimer = undefined;
  }
  if (!hasPendingMaxZoom) return;
  hasPendingMaxZoom = false;
  emit("update:debug", { maxZoom: pendingMaxZoom });
}

function onMaxZoom(value: number | undefined) {
  pendingMaxZoom = value;
  hasPendingMaxZoom = true;
  if (maxZoomTimer !== undefined) window.clearTimeout(maxZoomTimer);
  maxZoomTimer = window.setTimeout(() => {
    maxZoomTimer = undefined;
    flushMaxZoom();
  }, 500);
}

onBeforeUnmount(() => {
  // 关闭弹窗时立即提交仍在 500ms 防抖窗口中的 maxZoom，避免用户输入后快速关闭导致修改丢失
  flushMaxZoom();
});

const osmLink = computed(() => {
  const view = props.view;
  if (!view) return "https://www.openstreetmap.org/";
  const zoom = Math.round(view.zoom) + 1;
  const lon = Number(view.center[0]).toFixed(5);
  const lat = Number(view.center[1]).toFixed(5);
  return `https://www.openstreetmap.org/#map=${zoom}/${lat}/${lon}`;
});
</script>

<template>
  <ModalShell :title="settingsTitle" data-wd-key="modal:debug" size="sm" @close="emit('close')">
    <section class="mut-modal-section">
      <h3>{{ t("Options") }}</h3>
      <ul v-if="!isOpenLayers" class="mut-check-list">
        <li v-for="key in toggles" :key="key">
          <label class="mut-checkbox">
            <input
              type="checkbox"
              :checked="!!options[key]"
              :data-wd-key="`modal:debug.${key}`"
              @change="toggle(key, $event)"
            />
            <span>{{ t(toggleLabels[key]) }}</span>
          </label>
        </li>
      </ul>
      <ul v-else class="mut-check-list">
        <li>
          <label class="mut-checkbox">
            <input
              type="checkbox"
              :checked="!!options.debugToolbox"
              data-wd-key="modal:debug.debugToolbox"
              @change="toggleDebugToolbox"
            />
            <span>{{ t("Debug toolbox") }}</span>
          </label>
        </li>
      </ul>
      <div v-if="!isOpenLayers" class="mut-field">
        <div class="mut-field__head"><div class="mut-field__label"><span>{{ t("Max Zoom") }}</span></div></div>
        <div class="mut-field__body">
          <NumberInput
            :model-value="typeof options.maxZoom === 'number' ? options.maxZoom : undefined"
            :min="0"
            data-wd-key="modal:debug.max-zoom"
            :aria-label="t('Max Zoom')"
            @update:model-value="onMaxZoom"
          />
        </div>
      </div>
    </section>
    <section class="mut-modal-section">
      <h3>{{ t("Links") }}</h3>
      <p class="mut-debug-osm">
        <span><a :href="osmLink" target="_blank" rel="noopener noreferrer" data-wd-key="modal:debug.osm">{{ t("Open in OSM") }}</a>{{ t(".") }}</span><span class="mut-debug-osm__hint">{{ t("Opens the current view on openstreetmap.org") }}</span>
      </p>
    </section>
  </ModalShell>
</template>