<script setup lang="ts">
import { computed, markRaw, ref, watch } from "vue";
import type { Component } from "vue";
import {
  NON_SOURCE_LAYERS,
  collectLayerErrors,
  formatLayerId,
  getLayerEditorGroups,
  getLayerPropertyNames,
  getLayerTypes,
  labelFromFieldName,
  styleSpec,
} from "@maputnik/core";
import type { StyleLayer } from "@maputnik/core";
import { useCordis } from "../context";
import { useStyleState } from "../composables/useStyleState";
import FilterEditor from "./FilterEditor.vue";
import FieldBlock from "./FieldBlock.vue";
import HighlightText from "./HighlightText.vue";
import JsonCodeEditor from "./JsonCodeEditor.vue";
import PropertyGroup from "./PropertyGroup.vue";
import AutocompleteInput from "./AutocompleteInput.vue";
import LayerEditorMenu, { type LayerEditorMenuItem } from "./LayerEditorMenu.vue";
import Icon from "./Icon.vue";
import NumberInput from "./NumberInput.vue";
import { t } from "../i18n";
import { formatLayerType } from "../labels";

/**
 * 图层属性编辑器（对应 React 版 LayerEditor.tsx）。
 *
 * 只负责“视图编排”：数据与命令全部来自 `ctx.style`（Cordis 的 StyleService），
 * 折叠分组来自 `@maputnik/core` 的 getLayerEditorGroups，并支持其它插件通过
 * `ctx.ui.registerEditorGroup` 追加自定义分组组件。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

function isLayerObject(value: unknown): value is StyleLayer {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const rawLayer = computed<unknown>(() => state.selectedLayer.value);
const index = computed(() => state.selectedLayerIndex.value);
const hasSelection = computed(() => index.value >= 0 && index.value < state.layers.value.length);
const layer = computed<StyleLayer | undefined>(() => isLayerObject(rawLayer.value) ? rawLayer.value : undefined);
const layerErrors = computed(() => collectLayerErrors(state.errors.value, index.value));

const layerTypes = getLayerTypes();
const layerTitle = computed(() => {
  if (!layer.value) return `#${index.value}`;
  return formatLayerId((layer.value as any).id) || t("Unnamed layer");
});
const layerIdValue = computed(() => {
  const id = (layer.value as any)?.id;
  if (typeof id === "string") return id;
  if (id === undefined || id === null) return "";
  return String(id);
});
const layerTypeValue = computed(() => {
  const type = (layer.value as any)?.type;
  return typeof type === "string" && layerTypes.includes(type) ? type : "";
});
const minZoomSpec = styleSpec.layer?.minzoom ?? {};
const maxZoomSpec = styleSpec.layer?.maxzoom ?? {};
const sourceIds = computed(() => Object.keys(state.sources.value));
const layerHidden = computed(() => (layer.value as any)?.layout?.visibility === "none");

const sourceLayerIds = computed<string[]>(() => {
  const src = (layer.value as any)?.source;
  if (typeof src !== "string" || !src) return [];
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
  const comment = metadata ? metadata["maputnik:comment"] : "";
  // 畸形 metadata（字符串/数组/对象备注）不直接渲染成 [object Object]，留空等待用户覆盖修复。
  return typeof comment === "string" ? comment : "";
});

const layerJsonError = ref("");

// 折叠状态（按分组 id 记录）
const collapsed = ref<Record<string, boolean>>({});
const propertyFilter = ref("");
const propertyFilterQuery = computed(() => propertyFilter.value.trim().toLowerCase());
const propertyFilterActive = computed(() => propertyFilterQuery.value.length > 0);

function isOpen(id: string): boolean {
  if (propertyFilterActive.value) return true;
  return !collapsed.value[id];
}
function toggleGroup(id: string) {
  if (propertyFilterActive.value) return;
  collapsed.value = { ...collapsed.value, [id]: !collapsed.value[id] };
}
function clearPropertyFilter() {
  propertyFilter.value = "";
}

// 对齐 React App.tsx 以 selectedLayerOriginalId 作为 LayerEditor key：
// 用户显式切换选中图层时重建编辑器折叠状态；移动/重命名/复制等索引偏移不重置。
watch(() => state.selectionRevision.value, () => {
  collapsed.value = {};
  propertyFilter.value = "";
  layerJsonError.value = "";
});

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

interface BaseFieldDefinition {
  key: string;
  labelKey: string;
  keywords?: string[];
  available?: (current: StyleLayer) => boolean;
}

/** 基础信息字段的检索元数据：属性 key、本地化标签与常见别名。 */
const baseFieldDefinitions: BaseFieldDefinition[] = [
  { key: "id", labelKey: "ID", keywords: ["layer id"] },
  { key: "type", labelKey: "Type" },
  { key: "source", labelKey: "Source", available: current => current.type !== "background" },
  {
    key: "source-layer",
    labelKey: "Source Layer",
    available: current => !NON_SOURCE_LAYERS.includes(current.type),
  },
  { key: "minzoom", labelKey: "Min Zoom", keywords: ["zoom"] },
  { key: "maxzoom", labelKey: "Max Zoom", keywords: ["zoom"] },
  { key: "comment", labelKey: "Comments", keywords: ["comment", "comments", "maputnik:comment"] },
];

function queryMatches(query: string, values: Array<string | undefined>): boolean {
  return values.some(value => (value ?? "").toLowerCase().includes(query));
}

function baseFieldVisible(key: string): boolean {
  if (!propertyFilterActive.value) return true;
  const definition = baseFieldDefinitions.find(item => item.key === key);
  if (!definition) return true;
  return queryMatches(propertyFilterQuery.value, [
    definition.key,
    t(definition.labelKey),
    ...(definition.keywords ?? []),
  ]);
}

/** 属性分组在筛选时只展示命中的属性；若匹配的是分组标题/ID 则保留整组。 */
function visibleFieldsForGroup(group: RenderedGroup): string[] {
  const fields = group.fields ?? [];
  if (!propertyFilterActive.value) return fields;
  const query = propertyFilterQuery.value;
  if (queryMatches(query, [group.title, group.id])) return fields;
  return fields.filter(field => queryMatches(query, [field, t(labelFromFieldName(field))]));
}

const visibleGroups = computed<RenderedGroup[]>(() => {
  if (!propertyFilterActive.value) return groups.value;
  const current = layer.value;
  if (!current) return [];
  const query = propertyFilterQuery.value;
  return groups.value.filter(group => {
    if (group.type === "layer") {
      return baseFieldDefinitions.some(definition =>
        (!definition.available || definition.available(current))
        && queryMatches(query, [definition.key, t(definition.labelKey), ...(definition.keywords ?? [])]));
    }
    if (group.type === "properties" && group.fields) {
      return visibleFieldsForGroup(group).length > 0;
    }
    return queryMatches(query, [group.title, group.id, group.type === "jsoneditor" ? "json" : ""]);
  });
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

const menuItems = computed<LayerEditorMenuItem[]>(() => [
  { text: t("Delete"), handler: remove, wdKey: "menu-delete-layer" },
  { text: t("Duplicate"), handler: duplicate, wdKey: "menu-duplicate-layer" },
  { text: layerHidden.value ? t("Show") : t("Hide"), handler: toggleVisibility, wdKey: "menu-hide-layer" },
  { text: t("Move layer up"), handler: moveUp, disabled: isTopLayer.value, wdKey: "menu-move-layer-up" },
  { text: t("Move layer down"), handler: moveDown, disabled: isBottomLayer.value, wdKey: "menu-move-layer-down" },
]);

/* ------------------------------ 属性修改 ------------------------------ */

function onIdChange(event: Event) {
  ctx.style.renameLayer(index.value, (event.target as HTMLInputElement).value);
}

function onTypeChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (!value) return;
  ctx.style.changeLayerType(index.value, value);
}

function onSourceChange(value: string | undefined) {
  ctx.style.changeLayerProperty(index.value, null, "source", value);
}

function onSourceLayerChange(value: string | undefined) {
  ctx.style.changeLayerProperty(index.value, null, "source-layer", value);
}

function onMinzoomChange(value: number | undefined) {
  ctx.style.changeLayerProperty(index.value, null, "minzoom", value);
}

function onMaxzoomChange(value: number | undefined) {
  ctx.style.changeLayerProperty(index.value, null, "maxzoom", value);
}

function onCommentChange(event: Event) {
  const value = (event.target as HTMLTextAreaElement).value;
  ctx.style.changeLayerProperty(index.value, "metadata", "maputnik:comment", value === "" ? undefined : value);
}

function onFilterChange(filter: unknown) {
  ctx.style.changeLayerFilter(index.value, filter);
}

function onPropertyChange(group: "paint" | "layout", property: string, value: unknown) {
  ctx.style.changeLayerProperty(index.value, group, property, value);
}

function onLayerJsonChange(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || typeof (value as any).id !== "string" || typeof (value as any).type !== "string") {
    layerJsonError.value = t("Layer JSON must be an object with string id and type");
    return;
  }
  layerJsonError.value = "";
  ctx.style.changeLayer(index.value, value as StyleLayer);
}
</script>

<template>
  <section class="mut-layer-editor" :class="{ 'is-empty': !hasSelection }" role="main" :aria-label="t('Layer editor')" data-wd-key="layer-editor">
    <div v-if="!hasSelection" class="mut-empty mut-empty--stacked">
      <span class="mut-empty__icon" aria-hidden="true"><Icon name="layers" :size="20" /></span>
      <span>{{ t("No layer selected") }}</span>
    </div>

    <template v-else-if="!layer">
      <header class="mut-layer-editor__header" data-wd-key="layer-editor.header">
        <div class="mut-layer-editor__header-row">
          <h2 class="mut-layer-editor__title">{{ t("Layer") }}：{{ layerTitle }}</h2>
        </div>
      </header>
      <div class="mut-empty mut-empty--stacked mut-layer-editor__invalid" role="alert" data-wd-key="layer-editor.invalid-entry">
        <span class="mut-empty__icon" aria-hidden="true"><Icon name="alert-triangle" :size="20" /></span>
        <span>{{ t("Invalid layer entry") }}</span>
        <span class="mut-layer-editor__invalid-hint">{{ t("This layer entry is not a JSON object, so it cannot be edited here. Delete it or fix it in the code editor.") }}</span>
        <button type="button" class="mut-btn mut-btn--ghost" data-wd-key="layer-editor.invalid-delete" @click="remove">{{ t("Delete layer") }}</button>
      </div>
    </template>

    <template v-else>
      <header class="mut-layer-editor__header" data-wd-key="layer-editor.header">
        <div class="mut-layer-editor__header-row">
          <h2 class="mut-layer-editor__title">{{ t("Layer") }}：{{ layerTitle }}</h2>
          <LayerEditorMenu :items="menuItems" />
        </div>
        <div class="mut-list-filter mut-layer-editor__filter">
          <span class="mut-list-filter__icon" aria-hidden="true"><Icon name="search" :size="14" /></span>
          <input
            v-model="propertyFilter"
            type="search"
            class="mut-list-filter__input"
            :placeholder="t('Filter properties…')"
            :aria-label="t('Filter properties…')"
            data-wd-key="layer-editor-property-filter"
            autocomplete="off"
            spellcheck="false"
            @keydown.esc="clearPropertyFilter"
          />
          <button
            v-if="propertyFilter"
            type="button"
            class="mut-list-filter__clear"
            :aria-label="t('Clear filter')"
            :title="t('Clear filter')"
            data-wd-key="layer-editor-property-filter-clear"
            @click="clearPropertyFilter"
          >
            <Icon name="x" :size="13" />
          </button>
        </div>
      </header>

      <div
        v-if="propertyFilterActive && visibleGroups.length === 0"
        role="status"
        class="mut-empty mut-empty--stacked mut-layer-editor__no-matches"
      >
        <span class="mut-empty__icon" aria-hidden="true"><Icon name="search" :size="20" /></span>
        <span>{{ t("No matching properties") }}</span>
        <button
          type="button"
          class="mut-btn mut-btn--ghost"
          data-wd-key="layer-editor-property-filter-reset"
          @click="clearPropertyFilter"
        >{{ t("Clear filter") }}</button>
      </div>

      <div v-for="group in visibleGroups" :key="group.id" class="mut-group" :class="{ 'is-open': isOpen(group.id) }">
        <button
          type="button"
          class="mut-group__toggle"
          :data-wd-key="`layer-editor-group:${group.title}`"
          :aria-expanded="isOpen(group.id)"
          :disabled="propertyFilterActive"
          @click="toggleGroup(group.id)"
        >
          <span class="mut-group__caret" aria-hidden="true">
            <Icon :name="isOpen(group.id) ? 'chevron-down' : 'chevron-right'" :size="12" />
          </span>
          <span class="mut-group__title"><HighlightText :text="group.title" :query="propertyFilterQuery" /></span>
        </button>

        <div v-show="isOpen(group.id)" class="mut-group__body">
          <!-- 图层基础信息 -->
          <template v-if="group.type === 'layer'">
            <FieldBlock v-if="baseFieldVisible('id')" :label="t('ID')" :field-spec="styleSpec.layer?.id ?? {}" :error="layerErrors['id']?.message" :highlight-query="propertyFilterQuery" data-wd-key="layer-editor.layer-id">
              <input
                class="mut-input mut-input--mono"
                type="text"
                :value="layerIdValue"
                :aria-label="t('ID')"
                data-wd-key="layer-editor.layer-id.input"
                @change="onIdChange"
              />
            </FieldBlock>

            <FieldBlock v-if="baseFieldVisible('type')" :label="t('Type')" :field-spec="styleSpec.layer?.type ?? {}" :error="layerErrors['type']?.message" :highlight-query="propertyFilterQuery" data-wd-key="layer-editor.layer-type">
              <select
                class="mut-select"
                :value="layerTypeValue"
                :aria-label="t('Type')"
                data-wd-key="layer-editor.layer-type.select"
                @change="onTypeChange"
              >
                <option v-if="layerTypeValue === ''" value="" disabled>{{ t("Unknown type") }}</option>
                <option v-for="type in layerTypes" :key="type" :value="type">{{ formatLayerType(type) }}</option>
              </select>
            </FieldBlock>

            <FieldBlock
              v-if="layer.type !== 'background' && baseFieldVisible('source')"
              :label="t('Source')"
              :field-spec="styleSpec.layer?.source ?? {}"
              :error="layerErrors['source']?.message"
              :highlight-query="propertyFilterQuery"
              data-wd-key="layer-editor.layer-source"
            >
              <AutocompleteInput
                :model-value="(layer as any).source"
                :options="sourceIds"
                :aria-label="t('Source')"
                @update:model-value="onSourceChange"
              />
            </FieldBlock>

            <FieldBlock
              v-if="!NON_SOURCE_LAYERS.includes(layer.type) && baseFieldVisible('source-layer')"
              :label="t('Source Layer')"
              :field-spec="styleSpec.layer?.['source-layer'] ?? {}"
              :error="layerErrors['source-layer']?.message"
              :highlight-query="propertyFilterQuery"
              data-wd-key="layer-source-layer"
            >
              <AutocompleteInput
                :model-value="(layer as any)['source-layer']"
                :options="sourceLayerIds"
                :aria-label="t('Source Layer')"
                @update:model-value="onSourceLayerChange"
              />
            </FieldBlock>

            <FieldBlock v-if="baseFieldVisible('minzoom')" :label="t('Min Zoom')" :field-spec="minZoomSpec" :error="layerErrors['minzoom']?.message" :highlight-query="propertyFilterQuery" data-wd-key="min-zoom">
              <NumberInput
                :model-value="typeof (layer as any).minzoom === 'number' ? (layer as any).minzoom : undefined"
                :default-value="Number(minZoomSpec.default ?? 0)"
                :min="0"
                :max="24"
                allow-range
                :range-step="1"
                :aria-label="t('Min Zoom')"
                data-wd-key="min-zoom.input"
                @update:model-value="onMinzoomChange"
              />
            </FieldBlock>

            <FieldBlock v-if="baseFieldVisible('maxzoom')" :label="t('Max Zoom')" :field-spec="maxZoomSpec" :error="layerErrors['maxzoom']?.message" :highlight-query="propertyFilterQuery" data-wd-key="max-zoom">
              <NumberInput
                :model-value="typeof (layer as any).maxzoom === 'number' ? (layer as any).maxzoom : undefined"
                :default-value="Number(maxZoomSpec.default ?? 24)"
                :min="0"
                :max="24"
                allow-range
                :range-step="1"
                :aria-label="t('Max Zoom')"
                data-wd-key="max-zoom.input"
                @update:model-value="onMaxzoomChange"
              />
            </FieldBlock>

            <FieldBlock
              v-if="baseFieldVisible('comment')"
              :label="t('Comments')"
              :field-spec="{ doc: t('Comments for the current layer. This is non-standard and not in the spec.') }"
              :error="layerErrors['comment']?.message"
              :highlight-query="propertyFilterQuery"
              data-wd-key="layer-comment"
            >
              <textarea
                class="mut-input mut-textarea"
                rows="2"
                :value="rawComment"
                :placeholder="t('Comment...')"
                :aria-label="t('Comments')"
                data-wd-key="layer-comment.input"
                @change="onCommentChange"
              ></textarea>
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
            :group-fields="visibleFieldsForGroup(group)"
            :errors="layerErrors"
            :highlight-query="propertyFilterQuery"
            :property-options="Object.keys(filterProperties)"
            @change="onPropertyChange"
          />

          <!-- 原始 JSON -->
          <template v-else-if="group.type === 'jsoneditor'">
            <p
              v-if="layerJsonError"
              class="mut-modal-error maputnik-modal-error"
              role="alert"
              data-wd-key="layer-editor.json-error"
            >{{ layerJsonError }}</p>
            <JsonCodeEditor
              :model-value="layer"
              lint-type="layer"
              :aria-label="t('JSON Editor')"
              @update:model-value="onLayerJsonChange"
            />
          </template>

          <!-- 插件提供的自定义分组 -->
          <component :is="group.component" v-else-if="group.type === 'custom' && group.component" v-bind="group.props" />
        </div>
      </div>
    </template>
  </section>
</template>