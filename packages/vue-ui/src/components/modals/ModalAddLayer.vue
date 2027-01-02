<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { NON_SOURCE_LAYERS, getLayerTypes, getSourcesForLayerType, styleSpec } from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import AutocompleteInput from "../AutocompleteInput.vue";
import FieldBlock from "../FieldBlock.vue";
import Icon from "../Icon.vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";
import { formatLayerType } from "../../labels";

/**
 * 添加图层弹窗（对应 React 版 ModalAdd.tsx）：
 * 输入 ID、选择图层类型、选择匹配的 source 与 source-layer（组合框），校验后添加到样式顶层。
 */
const emit = defineEmits<{ (e: "close"): void }>();

const ctx = useCordis();
const state = useStyleState(ctx);

const layerTypes = getLayerTypes();
const layerTypeOptions = computed(() => layerTypes.map(type => ({
  value: type,
  label: formatLayerType(type),
})));
const type = ref("fill");
const id = ref("");
const source = ref("");
const sourceLayer = ref("");
const error = ref("");

const idSpec = styleSpec.layer?.id ?? {};
const typeSpec = styleSpec.layer?.type ?? {};
const sourceSpec = styleSpec.layer?.source ?? {};
const sourceLayerSpec = styleSpec.layer?.["source-layer"] ?? {};

const catalog = computed(() => state.sources.value);
const availableSources = computed(() => getSourcesForLayerType(catalog.value, type.value));
const layersForSource = computed<string[]>(() => {
  if (!source.value) return [];
  return catalog.value[source.value]?.layers ?? [];
});
const requiresSource = computed(() => type.value !== "background");

watch(id, () => {
  error.value = "";
});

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

function onSourceInput(value: string | undefined) {
  source.value = value ?? "";
}

function onSourceLayerInput(value: string | undefined) {
  sourceLayer.value = value ?? "";
}

function add() {
  const layerId = id.value.trim();
  if (layerId === "") {
    error.value = t("Layer ID cannot be empty");
    return;
  }
  if (ctx.style.layers.some((layer: any) => layer && typeof layer === "object" && layer.id === layerId)) {
    error.value = t("Layer ID already exists");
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
    <p v-if="error" class="mut-modal-error maputnik-modal-error" role="alert" data-wd-key="modal:add-layer.error">
      {{ error }}
      <button
        type="button"
        class="mut-icon-btn mut-modal-error__close maputnik-modal-error-close"
        :aria-label="t('Close error')"
        data-wd-key="modal:add-layer.error.close"
        @click="error = ''"
      ><Icon name="x" :size="14" /></button>
    </p>
    <div class="mut-form-grid">
      <FieldBlock :label="t('ID')" :field-spec="idSpec" data-wd-key="add-layer.layer-id">
        <input
          v-model="id"
          class="mut-input mut-input--mono"
          type="text"
          :placeholder="t('Layer ID')"
          :aria-label="t('ID')"
          data-wd-key="add-layer.layer-id.input"
          @keydown.enter="add"
        />
      </FieldBlock>
      <FieldBlock :label="t('Type')" :field-spec="typeSpec" data-wd-key="add-layer.layer-type">
        <select v-model="type" class="mut-select" :aria-label="t('Layer type')" data-wd-key="add-layer.layer-type.select">
          <option v-for="item in layerTypeOptions" :key="item.value" :value="item.value">{{ item.label }}</option>
        </select>
      </FieldBlock>
      <FieldBlock
        v-if="requiresSource"
        :label="t('Source')"
        :field-spec="sourceSpec"
        data-wd-key="add-layer.layer-source-block"
      >
        <AutocompleteInput
          :model-value="source || undefined"
          :options="availableSources"
          :aria-label="t('Source')"
          @update:model-value="onSourceInput"
        />
      </FieldBlock>
      <FieldBlock
        v-if="requiresSource && !NON_SOURCE_LAYERS.includes(type)"
        :label="t('Source Layer')"
        :field-spec="sourceLayerSpec"
        data-wd-key="layer-source-layer"
      >
        <AutocompleteInput
          :model-value="sourceLayer || undefined"
          :options="layersForSource"
          :aria-label="t('Source Layer')"
          @update:model-value="onSourceLayerInput"
        />
      </FieldBlock>
    </div>
    <div class="mut-modal-actions">
      <button type="button" class="mut-btn" @click="emit('close')">{{ t("Cancel") }}</button>
      <button type="button" class="mut-btn mut-btn--primary" data-wd-key="add-layer" @click="add">{{ t("Add Layer") }}</button>
    </div>
  </ModalShell>
</template>
