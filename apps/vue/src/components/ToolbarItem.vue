<script setup lang="ts">
import { computed } from "vue";
import { locale, supportedLanguages, t } from "@maputnik/vue-ui";
import { MAP_VIEW_OPTIONS, type MapViewMode } from "../map-view";
import type { ToolbarItem } from "../toolbar";

/**
 * 渲染单个工具栏条目：动作按钮、外链、视图选择器、语言选择器。
 * `measure` 模式用于隐藏的宽度测量副本（不写 data-wd-key、不可聚焦）。
 */
const props = withDefaults(defineProps<{
  item: ToolbarItem;
  mapView?: MapViewMode;
  renderer?: string;
  measure?: boolean;
}>(), {
  mapView: "map",
  renderer: "mlgljs",
  measure: false,
});

const emit = defineEmits<{
  (e: "trigger", item: ToolbarItem): void;
  (e: "update:mapView", view: MapViewMode): void;
  (e: "update:language", language: string): void;
}>();

const generalViews = computed(() => MAP_VIEW_OPTIONS.filter(option => option.group === "general"));
const accessibilityViews = computed(() => MAP_VIEW_OPTIONS.filter(option => option.group === "color-accessibility"));
const wdKey = computed(() => (props.measure ? undefined : props.item.wdKey));

function onViewChange(event: Event) {
  emit("update:mapView", (event.target as HTMLSelectElement).value as MapViewMode);
}

function onLanguageChange(event: Event) {
  emit("update:language", (event.target as HTMLSelectElement).value);
}
</script>

<template>
  <template v-if="item.kind === 'action'">
    <span v-if="measure" class="mut-toolbar__action mut-toolbar__measure-item">{{ item.label }}</span>
    <button
      v-else
      type="button"
      class="mut-toolbar__action"
      :data-wd-key="wdKey"
      :title="item.title"
      @click="emit('trigger', item)"
    >{{ item.label }}</button>
  </template>

  <template v-else-if="item.kind === 'link'">
    <span v-if="measure" class="mut-toolbar__action mut-toolbar__measure-item">{{ item.label }}</span>
    <a
      v-else
      class="mut-toolbar__action mut-toolbar__link"
      :href="item.href"
      target="_blank"
      rel="noopener noreferrer"
      :data-wd-key="wdKey"
      :title="item.title"
      @click="emit('trigger', item)"
    >{{ item.label }}</a>
  </template>

  <label
    v-else-if="item.kind === 'view'"
    class="mut-toolbar__select-label"
    :class="{ 'mut-toolbar__measure-item': measure }"
    :data-wd-key="wdKey"
    :aria-hidden="measure ? 'true' : undefined"
  >
    <span>{{ t("View") }}</span>
    <select
      class="mut-input mut-toolbar__select"
      :value="props.mapView"
      :tabindex="measure ? -1 : undefined"
      :aria-label="t('View')"
      :data-wd-key="measure ? undefined : 'maputnik-select'"
      @change="onViewChange"
    >
      <option
        v-for="option in generalViews"
        :key="option.id"
        :value="option.id"
        :disabled="props.renderer === 'ol' && option.id === 'inspect'"
        :data-wd-key="measure ? undefined : option.id"
      >{{ t(option.labelKey) }}</option>
      <optgroup :label="t('Color accessibility')">
        <option v-for="option in accessibilityViews" :key="option.id" :value="option.id">
          {{ t(option.labelKey) }}
        </option>
      </optgroup>
    </select>
  </label>

  <label
    v-else-if="item.kind === 'language'"
    class="mut-toolbar__select-label"
    :class="{ 'mut-toolbar__measure-item': measure }"
    :data-wd-key="wdKey"
    :aria-hidden="measure ? 'true' : undefined"
  >
    <span>{{ t("Language") }}</span>
    <select
      class="mut-input mut-toolbar__select"
      :value="locale"
      :tabindex="measure ? -1 : undefined"
      :aria-label="t('Language')"
      :data-wd-key="measure ? undefined : 'maputnik-lang-select'"
      @change="onLanguageChange"
    >
      <option v-for="(name, code) in supportedLanguages" :key="code" :value="code">{{ name }}</option>
    </select>
  </label>
</template>