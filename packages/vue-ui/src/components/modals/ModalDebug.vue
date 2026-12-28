<script setup lang="ts">
import { computed, onBeforeUnmount } from "vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";

/**
 * 调试设置弹窗（对应 React 版 ModalDebug.tsx / Maplibre Settings）：
 * 开关瓦片边界、碰撞框、过绘制检查，设置 maxZoom，并生成当前视图的 OSM 链接。
 */
const props = withDefaults(defineProps<{
  debugOptions?: {
    showTileBoundaries?: boolean;
    showCollisionBoxes?: boolean;
    showOverdrawInspector?: boolean;
    maxZoom?: number;
  };
  view?: { center: [number, number]; zoom: number };
}>(), {
  debugOptions: () => ({}),
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:debug", value: {
    showTileBoundaries?: boolean;
    showCollisionBoxes?: boolean;
    showOverdrawInspector?: boolean;
    maxZoom?: number;
  }): void;
}>();

const options = computed(() => props.debugOptions ?? {});
const toggles = [
  "showTileBoundaries",
  "showCollisionBoxes",
  "showOverdrawInspector",
] as const;

function toggle(key: typeof toggles[number], event: Event) {
  emit("update:debug", { [key]: (event.target as HTMLInputElement).checked });
}

let maxZoomTimer: number | undefined;

function onMaxZoom(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  const value = raw === "" ? undefined : Number(raw);
  if (maxZoomTimer !== undefined) window.clearTimeout(maxZoomTimer);
  maxZoomTimer = window.setTimeout(() => {
    maxZoomTimer = undefined;
    emit("update:debug", { maxZoom: value });
  }, 500);
}

onBeforeUnmount(() => {
  if (maxZoomTimer !== undefined) window.clearTimeout(maxZoomTimer);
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
  <ModalShell title="Maplibre Settings" data-wd-key="modal:debug" size="sm" @close="emit('close')">
    <section class="mut-modal-section">
      <h3>{{ t("Options") }}</h3>
      <ul class="mut-check-list">
        <li v-for="key in toggles" :key="key">
          <label class="mut-checkbox">
            <input
              type="checkbox"
              :checked="!!options[key]"
              :data-wd-key="`modal:debug.${key}`"
              @change="toggle(key, $event)"
            />
            <span>{{ key }}</span>
          </label>
        </li>
      </ul>
      <div class="mut-field">
        <div class="mut-field__head"><div class="mut-field__label"><span>{{ t("Max Zoom") }}</span></div></div>
        <div class="mut-field__body">
          <input
            class="mut-input mut-input--number"
            type="number"
            min="0"
            :value="options.maxZoom ?? ''"
            data-wd-key="modal:debug.max-zoom"
            :aria-label="t('Max Zoom')"
            @change="onMaxZoom"
          />
        </div>
      </div>
    </section>
    <section class="mut-modal-section">
      <h3>{{ t("Links") }}</h3>
      <p>
        <a :href="osmLink" target="_blank" rel="noopener noreferrer" data-wd-key="modal:debug.osm">{{ t("Open in OSM") }}</a>.
        {{ t("Opens the current view on openstreetmap.org") }}
      </p>
    </section>
  </ModalShell>
</template>