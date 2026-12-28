<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useCordis, useStyleState } from "@maputnik/vue-ui";
import { useMapState } from "../composables/useMapState";

/**
 * 地图预览面板（应用级插件注册到右侧区域）。
 *
 * 不直接引入或操作 MapLibre：挂载/卸载、样式同步、错误都走 `ctx.map`（MapService），
 * 组件只负责提供容器并渲染 `useMapState` 桥接出的地图状态。
 */
const ctx = useCordis();
const state = useStyleState(ctx);
const { zoom, error: mapError } = useMapState(ctx);

const container = ref<HTMLDivElement | null>(null);
const errorCount = computed(() => state.errors.value.length);

onMounted(() => {
  if (container.value) void ctx.map.attach(container.value);
});

onBeforeUnmount(() => {
  ctx.map.detach();
});

function closeMapError() {
  ctx.map.clearError();
}
</script>

<template>
  <div class="mut-map-preview" data-wd-key="map-preview-panel">
    <div ref="container" class="mut-map-preview__canvas"></div>

    <div class="mut-map-preview__hud">
      <span class="mut-map-preview__title">地图预览</span>
      <span class="mut-map-preview__zoom">z {{ zoom.toFixed(1) }}</span>
      <span v-if="errorCount > 0" class="mut-map-preview__warn">
        {{ errorCount }} 个校验错误 · 预览已忽略无效属性
      </span>
    </div>

    <div v-if="mapError" class="mut-map-preview__error">
      {{ mapError }}
      <button type="button" class="mut-link-btn" @click="closeMapError">关闭</button>
    </div>
  </div>
</template>