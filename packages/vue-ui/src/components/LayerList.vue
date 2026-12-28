<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { collectLayerErrors, getLayerTypes } from "@maputnik/core";
import type { StyleLayer } from "@maputnik/core";
import { useCordis } from "../context";
import { useStyleState } from "../composables/useStyleState";
import { t } from "../i18n";

/**
 * 图层列表（对应 React 版 LayerList.tsx）：
 * 选择/添加/切换可见性/复制删除/拖拽排序，按 ID 前缀分组折叠，
 * 列表按“地图渲染顺序反向”展示（最上层在最前）。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

const newLayerType = ref("fill");
const layerTypes = getLayerTypes();
const listEl = ref<HTMLElement | null>(null);
const collapsed = ref<Record<string, boolean>>({});
const dragSourceIndex = ref<number | null>(null);
const dragTargetIndex = ref<number | null>(null);

function layerPrefix(name: string): string {
  return name.replace(" ", "-").replace("_", "-").split("-")[0] || "(unnamed)";
}

const rows = computed(() => state.layers.value.map((layer, index) => {
  const layerErrors = collectLayerErrors(state.errors.value, index);
  return {
    layer: layer as StyleLayer,
    index,
    errorCount: Object.keys(layerErrors).length,
  };
}).reverse());

const groups = computed(() => {
  const result: Array<{ key: string; prefix: string; rows: typeof rows.value }> = [];
  for (const row of rows.value) {
    const prefix = layerPrefix(row.layer.id);
    const last = result[result.length - 1];
    if (last && last.prefix === prefix) {
      last.rows.push(row);
    } else {
      result.push({ key: `${prefix}-${result.length}`, prefix, rows: [row] });
    }
  }
  return result;
});

const collapsibleGroups = computed(() => groups.value.filter(group => group.rows.length > 1));
const allCollapsed = computed(() =>
  collapsibleGroups.value.length > 0 && collapsibleGroups.value.every(group => collapsed.value[group.key]));

function isHidden(layer: StyleLayer): boolean {
  return (layer as any).layout?.visibility === "none";
}

function isRowVisible(groupKey: string, index: number): boolean {
  return !collapsed.value[groupKey] || index === state.selectedLayerIndex.value;
}

function toggleGroup(groupKey: string) {
  collapsed.value = { ...collapsed.value, [groupKey]: !collapsed.value[groupKey] };
}

function toggleAllGroups() {
  const next = !allCollapsed.value;
  const map: Record<string, boolean> = {};
  for (const group of collapsibleGroups.value) map[group.key] = next;
  collapsed.value = map;
}

function addLayer() {
  ctx.style.addLayer(newLayerType.value);
}

function duplicateRow(index: number, event: MouseEvent) {
  event.stopPropagation();
  ctx.style.duplicateLayer(index);
}

function removeRow(index: number, event: MouseEvent) {
  event.stopPropagation();
  ctx.style.removeLayer(index);
}

function onDragStart(index: number, event: DragEvent) {
  dragSourceIndex.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    try {
      event.dataTransfer.setData("text/plain", String(index));
    } catch {
      // 某些环境不允许写入 dataTransfer，忽略
    }
  }
}

function onDragOver(index: number) {
  dragTargetIndex.value = index;
}

function onDrop(index: number) {
  const from = dragSourceIndex.value;
  dragSourceIndex.value = null;
  dragTargetIndex.value = null;
  if (from === null || from === index) return;
  ctx.style.moveLayer({ oldIndex: from, newIndex: index });
}

function onDragEnd() {
  dragSourceIndex.value = null;
  dragTargetIndex.value = null;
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
      <button
        v-if="collapsibleGroups.length > 0"
        type="button"
        class="mut-btn mut-layer-list__collapse-all"
        :title="allCollapsed ? '展开全部图层组' : '折叠全部图层组'"
        data-wd-key="layer-collapse-all"
        @click="toggleAllGroups"
      >{{ allCollapsed ? "展开全部" : "折叠全部" }}</button>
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

    <div v-if="rows.length" ref="listEl" class="mut-layer-list__items">
      <template v-for="group in groups" :key="group.key">
        <div v-if="group.rows.length > 1" class="mut-layer-group">
          <button
            type="button"
            class="mut-layer-group__toggle"
            :aria-expanded="!collapsed[group.key]"
            :data-wd-key="`layer-group:${group.prefix}`"
            @click="toggleGroup(group.key)"
          >
            <span class="mut-layer-group__caret">{{ collapsed[group.key] ? "▸" : "▾" }}</span>
            <span>{{ group.prefix }}</span>
            <span class="mut-layer-group__count">{{ group.rows.length }}</span>
          </button>
        </div>
        <ul v-show="group.rows.length === 1 || !collapsed[group.key]" class="mut-layer-list__group-items">
          <template v-for="row in group.rows" :key="`${row.index}:${row.layer.id}`">
            <li
              v-if="isRowVisible(group.key, row.index)"
              class="mut-layer-item"
              :class="{
                'is-selected': row.index === state.selectedLayerIndex.value,
                'is-dragging': dragSourceIndex === row.index,
                'is-drop-target': dragTargetIndex === row.index && dragSourceIndex !== row.index,
              }"
              :data-selected="row.index === state.selectedLayerIndex.value ? 'true' : undefined"
              :data-layer-index="row.index"
              draggable="true"
              @dragstart="onDragStart(row.index, $event)"
              @dragover.prevent="onDragOver(row.index)"
              @drop.prevent="onDrop(row.index)"
              @dragend="onDragEnd"
            >
              <span class="mut-layer-item__drag" title="拖动排序" aria-hidden="true">⋮⋮</span>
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

              <button
                type="button"
                class="mut-layer-item__action"
                title="复制图层"
                :aria-label="`复制图层 ${row.layer.id}`"
                :data-wd-key="`layer-list-copy:${row.index}`"
                @click="duplicateRow(row.index, $event)"
              >⧉</button>
              <button
                type="button"
                class="mut-layer-item__action mut-layer-item__action--danger"
                title="删除图层"
                :aria-label="`删除图层 ${row.layer.id}`"
                :data-wd-key="`layer-list-delete:${row.index}`"
                @click="removeRow(row.index, $event)"
              >✕</button>
            </li>
          </template>
        </ul>
      </template>
    </div>

    <div v-else class="mut-empty">{{ t("No layers") }}</div>
  </section>
</template>