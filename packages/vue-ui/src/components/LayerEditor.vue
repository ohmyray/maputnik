<script setup lang="ts">
import { computed, markRaw, ref } from "vue";
import type { Component } from "vue";
import {
  NON_SOURCE_LAYERS,
  collectLayerErrors,
  formatLayerId,
  getLayerEditorGroups,
  getLayerPropertyNames,
  getLayerTypes,
} from "@maputnik/core";
import type { StyleLayer } from "@maputnik/core";
import { useCordis } from "../context";
import { useStyleState } from "../composables/useStyleState";
import FilterEditor from "./FilterEditor.vue";
import FieldBlock from "./FieldBlock.vue";
import JsonCodeEditor from "./JsonCodeEditor.vue";
import PropertyGroup from "./PropertyGroup.vue";
import { t } from "../i18n";

/**
 * 图层属性编辑器（对应 React 版 LayerEditor.tsx）。
 *
 * 只负责“视图编排”：数据与命令全部来自 `ctx.style`（Cordis 的 StyleService），
 * 折叠分组来自 `@maputnik/core` 的 getLayerEditorGroups，并支持其它插件通过
 * `ctx.ui.registerEditorGroup` 追加自定义分组组件。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

const layer = computed<StyleLayer | undefined>(() => state.selectedLayer.value);
const index = computed(() => state.selectedLayerIndex.value);
const layerErrors = computed(() => collectLayerErrors(state.errors.value, index.value));

const layerTypes = getLayerTypes();
const sourceIds = computed(() => Object.keys(state.sources.value));
const layerHidden = computed(() => (layer.value as any)?.layout?.visibility === "none");

const sourceLayerIds = computed<string[]>(() => {
  const src = (layer.value as any)?.source;
  if (!src) return [];
  return state.sources.value[src]?.layers ?? [];
});

const filterProperties = computed<Record<string, unknown>>(() => {
  const current = layer.value as any;
  if (!current) return {};
  const names = getLayerPropertyNames(state.sources.value, current.source, current["source-layer"]);
  return Object.fromEntries(names.map(name => [name, {}]));
});

const rawComment = computed(() => {
  const metadata = (layer.value as any)?.metadata;
  return metadata ? metadata["maputnik:comment"] ?? "" : "";
});

// 折叠状态（按分组 id 记录）
const collapsed = ref<Record<string, boolean>>({});
function isOpen(id: string): boolean {
  return !collapsed.value[id];
}
function toggleGroup(id: string) {
  collapsed.value = { ...collapsed.value, [id]: !collapsed.value[id] };
}

interface RenderedGroup {
  id: string;
  title: string;
  type: string;
  fields?: string[];
  component?: Component;
  props?: Record<string, unknown>;
}

const groups = computed<RenderedGroup[]>(() => {
  const current = layer.value;
  if (!current) return [];

  const builtin: RenderedGroup[] = getLayerEditorGroups(current.type).map(group => ({
    id: group.id,
    title: t(group.titleKey),
    type: group.type,
    fields: group.fields,
  }));

  const custom: RenderedGroup[] = ctx.ui.sortedEditorGroups(current as StyleLayer).map(group => ({
    id: `ext:${group.id}`,
    title: group.title,
    type: "custom",
    component: markRaw(group.component as Component),
    props: group.props ? (group.props(current as StyleLayer) as Record<string, unknown>) : {},
  }));

  return [...builtin, ...custom];
});

/* ------------------------------ 图层基础操作 ------------------------------ */

const isTopLayer = computed(() => index.value >= state.layers.value.length - 1);
const isBottomLayer = computed(() => index.value <= 0);

function moveUp() {
  if (index.value < 0 || isTopLayer.value) return;
  ctx.style.moveLayer({ oldIndex: index.value, newIndex: index.value + 1 });
}

function moveDown() {
  if (index.value <= 0) return;
  ctx.style.moveLayer({ oldIndex: index.value, newIndex: index.value - 1 });
}

function duplicate() {
  ctx.style.duplicateLayer(index.value);
}

function toggleVisibility() {
  ctx.style.toggleLayerVisibility(index.value);
}

function remove() {
  ctx.style.removeLayer(index.value);
}

/* ------------------------------ 属性修改 ------------------------------ */

function onIdChange(event: Event) {
  ctx.style.renameLayer(index.value, (event.target as HTMLInputElement).value);
}

function onTypeChange(event: Event) {
  ctx.style.changeLayerType(index.value, (event.target as HTMLSelectElement).value);
}

function onSourceChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  ctx.style.changeLayerProperty(index.value, null, "source", value === "" ? undefined : value);
}

function onSourceLayerChange(event: Event) {
  const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
  ctx.style.changeLayerProperty(index.value, null, "source-layer", value === "" ? undefined : value);
}

function onMinzoomChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  ctx.style.changeLayerProperty(index.value, null, "minzoom", raw === "" ? undefined : Number(raw));
}

function onMaxzoomChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  ctx.style.changeLayerProperty(index.value, null, "maxzoom", raw === "" ? undefined : Number(raw));
}

function onCommentChange(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  ctx.style.changeLayerProperty(index.value, "metadata", "maputnik:comment", value === "" ? undefined : value);
}

function onFilterChange(filter: unknown) {
  ctx.style.changeLayerFilter(index.value, filter);
}

function onPropertyChange(group: "paint" | "layout", property: string, value: unknown) {
  ctx.style.changeLayerProperty(index.value, group, property, value);
}

function onLayerJsonChange(value: unknown) {
  if (value && typeof value === "object") {
    ctx.style.changeLayer(index.value, value as StyleLayer);
  }
}
</script>

<template>
  <section class="mut-layer-editor" data-wd-key="layer-editor">
    <div v-if="!layer" class="mut-empty">
      {{ t("No layer selected") }}
    </div>

    <template v-else>
      <header class="mut-layer-editor__header">
        <h2 class="mut-layer-editor__title">{{ t("Layer") }} {{ formatLayerId(layer.id) }}</h2>
        <div class="mut-layer-editor__actions">
          <button
            type="button"
            class="mut-btn"
            :disabled="isTopLayer"
            :title="t('Move layer up')"
            data-wd-key="layer-move-up"
            @click="moveUp"
          >↑ {{ t("Move layer up") }}</button>
          <button
            type="button"
            class="mut-btn"
            :disabled="isBottomLayer"
            :title="t('Move layer down')"
            data-wd-key="layer-move-down"
            @click="moveDown"
          >↓ {{ t("Move layer down") }}</button>
          <button type="button" class="mut-btn" data-wd-key="layer-duplicate" @click="duplicate">
            {{ t("Duplicate layer") }}
          </button>
          <button type="button" class="mut-btn" data-wd-key="layer-visibility" @click="toggleVisibility">
            {{ layerHidden ? t("Show layer") : t("Hide layer") }}
          </button>
          <button
            type="button"
            class="mut-btn mut-btn--danger"
            data-wd-key="layer-delete"
            @click="remove"
          >{{ t("Delete layer") }}</button>
        </div>
      </header>

      <div v-for="group in groups" :key="group.id" class="mut-group" :class="{ 'is-open': isOpen(group.id) }">
        <button
          type="button"
          class="mut-group__toggle"
          :aria-expanded="isOpen(group.id)"
          @click="toggleGroup(group.id)"
        >
          <span class="mut-group__caret">{{ isOpen(group.id) ? "▾" : "▸" }}</span>
          <span class="mut-group__title">{{ group.title }}</span>
        </button>

        <div v-show="isOpen(group.id)" class="mut-group__body">
          <!-- 图层基础信息 -->
          <template v-if="group.type === 'layer'">
            <FieldBlock :label="t('ID')" :field-spec="{}" :error="layerErrors['id']?.message">
              <input
                class="mut-input mut-input--mono"
                type="text"
                :value="layer.id"
                :aria-label="t('ID')"
                data-wd-key="layer-id"
                @change="onIdChange"
              />
            </FieldBlock>

            <FieldBlock :label="t('Type')" :field-spec="{}">
              <select
                class="mut-select"
                :value="layer.type"
                :aria-label="t('Type')"
                data-wd-key="layer-type"
                @change="onTypeChange"
              >
                <option v-for="type in layerTypes" :key="type" :value="type">{{ type }}</option>
              </select>
            </FieldBlock>

            <template v-if="!NON_SOURCE_LAYERS.includes(layer.type)">
              <FieldBlock :label="t('Source')" :field-spec="{}" :error="layerErrors['source']?.message">
                <select
                  class="mut-select"
                  :value="(layer as any).source ?? ''"
                  :aria-label="t('Source')"
                  data-wd-key="layer-source"
                  @change="onSourceChange"
                >
                  <option value="">{{ t("No value") }}</option>
                  <option v-for="sourceId in sourceIds" :key="sourceId" :value="sourceId">{{ sourceId }}</option>
                </select>
              </FieldBlock>

              <FieldBlock :label="t('Source layer')" :field-spec="{}" :error="layerErrors['source-layer']?.message">
                <select
                  v-if="sourceLayerIds.length"
                  class="mut-select"
                  :value="(layer as any)['source-layer'] ?? ''"
                  :aria-label="t('Source layer')"
                  data-wd-key="layer-source-layer"
                  @change="onSourceLayerChange"
                >
                  <option value="">{{ t("No value") }}</option>
                  <option v-for="layerId in sourceLayerIds" :key="layerId" :value="layerId">{{ layerId }}</option>
                </select>
                <input
                  v-else
                  class="mut-input mut-input--mono"
                  type="text"
                  :value="(layer as any)['source-layer'] ?? ''"
                  :aria-label="t('Source layer')"
                  data-wd-key="layer-source-layer"
                  @change="onSourceLayerChange"
                />
              </FieldBlock>
            </template>

            <FieldBlock :label="t('Min zoom')" :field-spec="{}" :error="layerErrors['minzoom']?.message">
              <input
                class="mut-input mut-input--number"
                type="number"
                min="0"
                max="24"
                :value="(layer as any).minzoom ?? ''"
                :aria-label="t('Min zoom')"
                data-wd-key="layer-minzoom"
                @change="onMinzoomChange"
              />
            </FieldBlock>

            <FieldBlock :label="t('Max zoom')" :field-spec="{}" :error="layerErrors['maxzoom']?.message">
              <input
                class="mut-input mut-input--number"
                type="number"
                min="0"
                max="24"
                :value="(layer as any).maxzoom ?? ''"
                :aria-label="t('Max zoom')"
                data-wd-key="layer-maxzoom"
                @change="onMaxzoomChange"
              />
            </FieldBlock>

            <FieldBlock :label="t('Comment')" :field-spec="{}">
              <input
                class="mut-input"
                type="text"
                :value="rawComment"
                :aria-label="t('Comment')"
                data-wd-key="layer-comment"
                @change="onCommentChange"
              />
            </FieldBlock>
          </template>

          <!-- 过滤器 -->
          <FilterEditor
            v-else-if="group.type === 'filter'"
            :filter="(layer as any).filter"
            :properties="filterProperties"
            :errors="layerErrors"
            @update:model-value="onFilterChange"
          />

          <!-- paint / layout 属性 -->
          <PropertyGroup
            v-else-if="group.type === 'properties' && group.fields"
            :layer="layer"
            :group-fields="group.fields"
            :errors="layerErrors"
            @change="onPropertyChange"
          />

          <!-- 原始 JSON -->
          <JsonCodeEditor
            v-else-if="group.type === 'jsoneditor'"
            :model-value="layer"
            lint-type="layer"
            @update:model-value="onLayerJsonChange"
          />

          <!-- 插件提供的自定义分组 -->
          <component :is="group.component" v-else-if="group.type === 'custom' && group.component" v-bind="group.props" />
        </div>
      </div>
    </template>
  </section>
</template>