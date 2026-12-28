<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { NON_SOURCE_LAYERS, getSourcesForLayerType } from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import FieldBlock from "../FieldBlock.vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";

/**
 * 添加图层弹窗（对应 React 版 ModalAdd.tsx）：
 * 选择图层类型、输入 ID、选择匹配的 source 与 source-layer，校验 ID 后添加到样式顶层。
 */
const emit = defineEmits<{ (e: "close"): void }>();

const ctx = useCordis();
const state = useStyleState(ctx);

const layerTypes = ["background", "fill", "line", "symbol", "circle", "heatmap", "fill-extrusion", "raster", "hillshade", "color-relief", "sky"];
const type = ref("fill");
const id = ref("");
const source = ref("");
const sourceLayer = ref("");
const error = ref("");

const catalog = computed(() => state.sources.value);
const availableSources = computed(() => getSourcesForLayerType(catalog.value, type.value));
const layersForSource = computed<string[]>(() => {
  if (!source.value) return [];
  return catalog.value[source.value]?.layers ?? [];
});
const requiresSource = computed(() => type.value !== "background" && type.value !== "sky");

watch(type, () => {
  error.value = "";
  if (!availableSources.value.includes(source.value)) {
    source.value = availableSources.value[0] ?? "";
  }
  if (!layersForSource.value.includes(sourceLayer.value)) {
    sourceLayer.value = layersForSource.value[0] ?? "";
  }
});

watch(availableSources, (list) => {
  if (!list.includes(source.value)) {
    source.value = list[0] ?? "";
    sourceLayer.value = layersForSource.value[0] ?? "";
  }
});

watch(source, () => {
  if (!layersForSource.value.includes(sourceLayer.value)) {
    sourceLayer.value = layersForSource.value[0] ?? "";
  }
});

// 初始化 source 默认值
source.value = availableSources.value[0] ?? "";
sourceLayer.value = layersForSource.value[0] ?? "";

function add() {
  const layerId = id.value.trim();
  if (layerId === "") {
    error.value = t("Layer ID cannot be empty");
    return;
  }
  if (ctx.style.layers.some((layer: any) => layer.id === layerId)) {
    error.value = t("A layer with this ID already exists");
    return;
  }
  if (requiresSource.value && !source.value) {
    error.value = t("No compatible source available for this layer type");
    return;
  }
  error.value = "";
  ctx.style.addLayer(type.value, {
    id: layerId,
    source: requiresSource.value ? source.value : undefined,
    sourceLayer: requiresSource.value && !NON_SOURCE_LAYERS.includes(type.value) && sourceLayer.value ? sourceLayer.value : undefined,
  });
  emit("close");
}
</script>

<template>
  <ModalShell title="Add Layer" data-wd-key="modal:add-layer" size="md" @close="emit('close')">
    <div class="mut-form-grid">
      <FieldBlock :label="t('Type')">
        <select v-model="type" class="mut-select" aria-label="Layer type" data-wd-key="modal:add-layer.type">
          <option v-for="item in layerTypes" :key="item" :value="item">{{ item }}</option>
        </select>
      </FieldBlock>
      <FieldBlock :label="t('ID')" :error="error">
        <input v-model="id" class="mut-input mut-input--mono" type="text" placeholder="layer-id" aria-label="Layer ID" data-wd-key="modal:add-layer.id" @keydown.enter="add" />
      </FieldBlock>
      <FieldBlock v-if="requiresSource" :label="t('Source')">
        <select v-model="source" class="mut-select" aria-label="Source" data-wd-key="modal:add-layer.source">
          <option value="">{{ t("No value") }}</option>
          <option v-for="item in availableSources" :key="item" :value="item">{{ item }}</option>
        </select>
      </FieldBlock>
      <FieldBlock v-if="requiresSource && !NON_SOURCE_LAYERS.includes(type)" :label="t('Source Layer')">
        <select v-model="sourceLayer" class="mut-select" aria-label="Source Layer" data-wd-key="modal:add-layer.source-layer">
          <option value="">{{ t("No value") }}</option>
          <option v-for="item in layersForSource" :key="item" :value="item">{{ item }}</option>
        </select>
      </FieldBlock>
    </div>
    <div class="mut-modal-actions">
      <button type="button" class="mut-btn" @click="emit('close')">{{ t("Cancel") }}</button>
      <button type="button" class="mut-btn mut-btn--primary" data-wd-key="modal:add-layer.submit" @click="add">{{ t("Add Layer") }}</button>
    </div>
  </ModalShell>
</template>