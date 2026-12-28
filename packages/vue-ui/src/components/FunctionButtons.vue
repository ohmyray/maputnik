<script setup lang="ts">
import { computed } from "vue";
import type { FieldSpec } from "@maputnik/core";
import { t } from "../i18n";

/**
 * 字面量属性右侧的“转换按钮组”：转换成表达式 / 数据函数 / zoom 函数 / 高程函数。
 * 逻辑与 React 版 FunctionButtons.tsx 保持一致（只读 fieldSpec 决定展示哪些按钮）。
 */
const props = defineProps<{
  fieldSpec: FieldSpec;
}>();

const emit = defineEmits<{
  (e: "zoom"): void;
  (e: "data"): void;
  (e: "expression"): void;
  (e: "elevation"): void;
}>();

const parameters = computed<string[]>(() => props.fieldSpec?.expression?.parameters ?? []);
const supportsZoom = computed(() => parameters.value.includes("zoom"));
const supportsElevation = computed(() => parameters.value.includes("elevation"));
const supportsData = computed(() => props.fieldSpec?.["property-type"] === "data-driven");
</script>

<template>
  <div v-if="supportsZoom" class="mut-fn-buttons">
    <button
      type="button"
      class="mut-icon-btn"
      :title="t('Convert to expression')"
      :aria-label="t('Convert to expression')"
      data-wd-key="convert-to-expression"
      @click="emit('expression')"
    >ƒ(x)</button>
    <button
      v-if="supportsData"
      type="button"
      class="mut-icon-btn"
      :title="t('Convert property to data function')"
      :aria-label="t('Convert property to data function')"
      data-wd-key="convert-to-data-function"
      @click="emit('data')"
    >∑</button>
    <button
      type="button"
      class="mut-icon-btn"
      :title="t('Convert property into a zoom function')"
      :aria-label="t('Convert property into a zoom function')"
      data-wd-key="convert-to-zoom-function"
      @click="emit('zoom')"
    >Z</button>
  </div>
  <div v-else-if="supportsElevation" class="mut-fn-buttons">
    <button
      type="button"
      class="mut-icon-btn"
      :title="t('Convert property into a elevation function')"
      :aria-label="t('Convert property into a elevation function')"
      data-wd-key="make-elevation-function"
      @click="emit('elevation')"
    >Z</button>
  </div>
</template>