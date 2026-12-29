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
  styleSpec,
} from "@maputnik/core";
import type { StyleLayer } from "@maputnik/core";
import { useCordis } from "../context";
import { useStyleState } from "../composables/useStyleState";
import FilterEditor from "./FilterEditor.vue";
import FieldBlock from "./FieldBlock.vue";
import JsonCodeEditor from "./JsonCodeEditor.vue";
import PropertyGroup from "./PropertyGroup.vue";
import AutocompleteInput from "./AutocompleteInput.vue";
import NumberInput from "./NumberInput.vue";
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
const minZoomSpec = styleSpec.layer?.minzoom ?? {};
const maxZoomSpec = styleSpec.layer?.maxzoom ?? {};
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

function formatLayerType(type: string): string {
  return type.replace(/-/g, " ").replace(/\b\w/g, char => char.toUpperCase());
}

function onSourceChange(value: string | undefined) {
  ctx.style.changeLayerProperty(index.value, null, "source", value);
}

function onSourceLayerChange(value: string | undefined) {
  ctx.style.changeLayerProperty(index.value, null, "source-layer", value);
}

function onMinzoomRange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  ctx.style.changeLayerProperty(index.value, null, "minzoom", raw === "" ? undefined : Number(raw));
}

function onMinzoomChange(value: number | undefined) {
  ctx.style.changeLayerProperty(index.value, null, "minzoom", value);
}

function onMaxzoomRange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  ctx.style.changeLayerProperty(index.value, null, "maxzoom", raw === "" ? undefined : Number(raw));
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
  if (value && typeof value === "object") {
    ctx.style.changeLayer(index.value, value as StyleLayer);
  }
}
</script>

<template>
  <section class="mut-layer-editor" data-wd-key="layer-editor">
    <span
      id="skip-target-layer-editor"
      tabindex="-1"
      class="mut-visually-hidden"
      data-wd-key="skip-target-layer-editor"
      :aria-label="t('Layer editor')"
    ></span>
    <div v-if="!layer" class="mut-empty">
      {{ t("No layer selected") }}
    </div>

    <template v-else>
      <header class="mut-layer-editor__header" data-wd-key="layer-editor.header">
        <h2 class="mut-layer-editor__title">{{ t("Layer") }}: {{ formatLayerId(layer.id) }}</h2>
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
            <FieldBlock :label="t('ID')" :field-spec="styleSpec.layer?.id ?? {}" :error="layerErrors['id']?.message">
              <input
                class="mut-input mut-input--mono"
                type="text"
                :value="layer.id"
                :aria-label="t('ID')"
                data-wd-key="layer-id"
                @change="onIdChange"
              />
            </FieldBlock>

            <FieldBlock :label="t('Type')" :field-spec="styleSpec.layer?.type ?? {}" :error="layerErrors['type']?.message">
              <select
                class="mut-select"
                :value="layer.type"
                :aria-label="t('Type')"
                data-wd-key="layer-type"
                @change="onTypeChange"
              >
                <option v-for="type in layerTypes" :key="type" :value="type">{{ formatLayerType(type) }}</option>
              </select>
            </FieldBlock>

            <FieldBlock
              v-if="layer.type !== 'background'"
              :label="t('Source')"
              :field-spec="styleSpec.layer?.source ?? {}"
              :error="layerErrors['source']?.message"
            >
              <AutocompleteInput
                :model-value="(layer as any).source"
                :options="sourceIds"
                :aria-label="t('Source')"
                data-wd-key="layer-source"
                @update:model-value="onSourceChange"
              />
            </FieldBlock>

            <FieldBlock
              v-if="!NON_SOURCE_LAYERS.includes(layer.type)"
              :label="t('Source Layer')"
              :field-spec="styleSpec.layer?.['source-layer'] ?? {}"
              :error="layerErrors['source-layer']?.message"
            >
              <AutocompleteInput
                :model-value="(layer as any)['source-layer']"
                :options="sourceLayerIds"
                :aria-label="t('Source Layer')"
                data-wd-key="layer-source-layer"
                @update:model-value="onSourceLayerChange"
              />
            </FieldBlock>

            <FieldBlock :label="t('Min Zoom')" :field-spec="minZoomSpec" :error="layerErrors['minzoom']?.message" data-wd-key="min-zoom">
              <div class="mut-number-container" data-wd-key="min-zoom.input">
                <input
                  class="mut-input-range"
                  type="range"
                  min="0"
                  max="24"
                  step="any"
                  :value="(layer as any).minzoom ?? 0"
                  :aria-label="`${t('Min Zoom')} range`"
                  data-wd-key="min-zoom.input-range"
                  @input="onMinzoomRange"
                />
                <NumberInput
                  :model-value="typeof (layer as any).minzoom === 'number' ? (layer as any).minzoom : undefined"
                  :default-value="Number(minZoomSpec.default ?? 0)"
                  :min="0"
                  :max="24"
                  :aria-label="t('Min Zoom')"
                  data-wd-key="min-zoom.input-text"
                  @update:model-value="onMinzoomChange"
                />
              </div>
            </FieldBlock>

            <FieldBlock :label="t('Max Zoom')" :field-spec="maxZoomSpec" :error="layerErrors['maxzoom']?.message" data-wd-key="max-zoom">
              <div class="mut-number-container" data-wd-key="max-zoom.input">
                <input
                  class="mut-input-range"
                  type="range"
                  min="0"
                  max="24"
                  step="any"
                  :value="(layer as any).maxzoom ?? 24"
                  :aria-label="`${t('Max Zoom')} range`"
                  data-wd-key="max-zoom.input-range"
                  @input="onMaxzoomRange"
                />
                <NumberInput
                  :model-value="typeof (layer as any).maxzoom === 'number' ? (layer as any).maxzoom : undefined"
                  :default-value="Number(maxZoomSpec.default ?? 24)"
                  :min="0"
                  :max="24"
                  :aria-label="t('Max Zoom')"
                  data-wd-key="max-zoom.input-text"
                  @update:model-value="onMaxzoomChange"
                />
              </div>
            </FieldBlock>

            <FieldBlock
              :label="t('Comments')"
              :field-spec="{ doc: t('Comments for the current layer. This is non-standard and not in the spec.') }"
              :error="layerErrors['comment']?.message"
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