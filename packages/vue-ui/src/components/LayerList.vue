<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { collectLayerErrors, getLayerTypes } from "@maputnik/core";
import type { StyleLayer } from "@maputnik/core";
import { useCordis } from "../context";
import { useStyleState } from "../composables/useStyleState";
import { t } from "../i18n";

/**
 * 图层列表（对应 React 版 LayerList.tsx）：
 * 选择/添加/切换可见性，列表按“地图渲染顺序反向”展示（最上层在最前）。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

const newLayerType = ref("fill");
const layerTypes = getLayerTypes();
const listEl = ref<HTMLElement | null>(null);

const rows = computed(() => state.layers.value.map((layer, index) => {
  const layerErrors = collectLayerErrors(state.errors.value, index);
  return {
    layer: layer as StyleLayer,
    index,
    errorCount: Object.keys(layerErrors).length,
  };
}).reverse());

function isHidden(layer: StyleLayer): boolean {
  return (layer as any).layout?.visibility === "none";
}

function addLayer() {
  ctx.style.addLayer(newLayerType.value);
}

watch(() => state.selectedLayerIndex.value, async () => {
  await nextTick();
  const selected = listEl.value?.querySelector<HTMLElement>("[data-selected='true']");
  if (selected && typeof selected.scrollIntoView === "function") {
    selected.scrollIntoView({ block: "nearest" });
  }
});
</script>

<template>
  <section class="mut-layer-list" data-wd-key="layer-list">
    <header class="mut-panel-header">
      <h2 class="mut-panel-header__title">
        {{ t("Layers") }}
        <span class="mut-badge">{{ rows.length }}</span>
      </h2>
    </header>

    <div class="mut-layer-list__add">
      <select v-model="newLayerType" class="mut-select" :aria-label="t('Layer type')" data-wd-key="layer-type-select">
        <option v-for="type in layerTypes" :key="type" :value="type">{{ type }}</option>
      </select>
      <button
        type="button"
        class="mut-btn mut-btn--primary"
        data-wd-key="layer-add"
        @click="addLayer"
      >＋ {{ t("Add layer") }}</button>
    </div>

    <ul v-if="rows.length" ref="listEl" class="mut-layer-list__items">
      <li
        v-for="row in rows"
        :key="`${row.index}:${row.layer.id}`"
        class="mut-layer-item"
        :class="{ 'is-selected': row.index === state.selectedLayerIndex.value }"
        :data-selected="row.index === state.selectedLayerIndex.value ? 'true' : undefined"
        :data-layer-index="row.index"
      >
        <button
          type="button"
          class="mut-layer-item__vis"
          :class="{ 'is-hidden': isHidden(row.layer) }"
          :title="isHidden(row.layer) ? t('Show') : t('Hide')"
          :aria-label="`${isHidden(row.layer) ? t('Show') : t('Hide')} ${row.layer.id}`"
          :aria-pressed="isHidden(row.layer)"
          @click="ctx.style.toggleLayerVisibility(row.index)"
        >{{ isHidden(row.layer) ? "◌" : "◉" }}</button>

        <button
          type="button"
          class="mut-layer-item__main"
          :aria-current="row.index === state.selectedLayerIndex.value"
          @click="ctx.style.selectLayer(row.index)"
        >
          <span class="mut-layer-item__id">{{ row.layer.id || "[empty_string]" }}</span>
          <span class="mut-layer-item__meta">
            <span class="mut-layer-item__type">{{ row.layer.type }}</span>
            <span
              v-if="row.errorCount > 0"
              class="mut-layer-item__errors"
              :title="`${row.errorCount}`"
            >! {{ row.errorCount }}</span>
          </span>
        </button>
      </li>
    </ul>

    <div v-else class="mut-empty">{{ t("No layers") }}</div>
  </section>
</template>