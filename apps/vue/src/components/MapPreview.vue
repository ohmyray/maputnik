<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, computed } from "vue";
import * as maplibregl from "maplibre-gl";
import { cloneJson } from "@maputnik/core";
import { useCordis, useStyleState } from "@maputnik/vue-ui";

/**
 * 地图预览面板（应用级插件注册到右侧区域）。
 *
 * 只读取 Cordis 的 StyleService 状态（经 useStyleState 桥接为响应式）：
 * 校验失败时优先使用 buildDirtyStyle 生成的 dirtyStyle（移除了无效属性），
 * 每次状态变化通过 map.setStyle 做增量更新。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

const container = ref<HTMLDivElement | null>(null);
const zoomLevel = ref(0);
const mapError = ref("");
let map: maplibregl.Map | undefined;

const errorCount = computed(() => state.errors.value.length);

const previewStyle = computed(() => {
  const source = state.dirtyStyle.value ?? state.style.value;
  const style = cloneJson(source) as any;
  if (!Array.isArray(style.layers) || style.layers.length === 0) {
    style.layers = [{ id: "__preview-background", type: "background", paint: { "background-color": "#eef2f6" } }];
  }
  return style;
});

function applyStyle() {
  if (!map) return;
  try {
    map.setStyle(previewStyle.value);
    mapError.value = "";
  } catch (err) {
    mapError.value = err instanceof Error ? err.message : String(err);
  }
}

onMounted(() => {
  if (!container.value) return;
  const style = previewStyle.value;
  try {
    map = new maplibregl.Map({
      container: container.value,
      style,
      center: Array.isArray(style.center) ? style.center : [113.3, 23.127],
      zoom: typeof style.zoom === "number" ? style.zoom : 12,
      attributionControl: { compact: true },
    });
  } catch (err) {
    mapError.value = err instanceof Error ? err.message : String(err);
    return;
  }

  map.on("error", (event) => {
    const message = (event as unknown as { error?: { message?: string } }).error?.message;
    if (message) mapError.value = message;
  });
  const updateZoom = () => {
    if (map) zoomLevel.value = map.getZoom();
  };
  map.on("load", updateZoom);
  map.on("zoom", updateZoom);
  map.on("moveend", updateZoom);
});

watch(previewStyle, applyStyle);

onBeforeUnmount(() => {
  map?.remove();
  map = undefined;
});
</script>

<template>
  <div class="mut-map-preview" data-wd-key="map-preview-panel">
    <div ref="container" class="mut-map-preview__canvas"></div>

    <div class="mut-map-preview__hud">
      <span class="mut-map-preview__title">地图预览</span>
      <span class="mut-map-preview__zoom">z {{ zoomLevel.toFixed(1) }}</span>
      <span v-if="errorCount > 0" class="mut-map-preview__warn">
        {{ errorCount }} 个校验错误 · 预览已忽略无效属性
      </span>
    </div>

    <div v-if="mapError" class="mut-map-preview__error">
      {{ mapError }}
      <button type="button" class="mut-link-btn" @click="mapError = ''">关闭</button>
    </div>
  </div>
</template>