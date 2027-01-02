<script setup lang="ts">
import { computed } from "vue";
import { buildSingleFilter, otherFilterOps } from "@maputnik/core";
import AutocompleteInput from "./AutocompleteInput.vue";
import { t } from "../i18n";

/**
 * 单条旧式过滤器编辑器（对应 React 版 SingleFilterEditor.tsx）：
 * 属性名（source-layer 字段组合框实时过滤）+ 运算符 + 参数。
 */
const props = defineProps<{
  filter: any[];
  properties?: Record<string, unknown>;
  index?: number;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", filter: any[]): void;
}>();

const filterOp = computed<string>(() => props.filter[0]);
const propertyName = computed<string | undefined>(() => props.filter[1]);
const filterArgs = computed<any[]>(() => props.filter.slice(2));
const propertyOptions = computed(() => Object.keys(props.properties ?? {}));
const ariaPrefix = computed(() => (props.index !== undefined ? `${t("Filter")} ${props.index + 1} ` : ""));

function change(op: string, prop: string, args: any[]) {
  emit("update:modelValue", buildSingleFilter(op, prop, args));
}

function onPropertyChange(value: string | undefined) {
  change(filterOp.value, value ?? "", filterArgs.value);
}

function onOperatorChange(event: Event) {
  change((event.target as HTMLSelectElement).value, propertyName.value ?? "", filterArgs.value);
}

function onArgsChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  change(filterOp.value, propertyName.value ?? "", raw.split(","));
}
</script>

<template>
  <div class="mut-single-filter">
    <AutocompleteInput
      :model-value="propertyName"
      :options="propertyOptions"
      :aria-label="`${ariaPrefix}${t('Property')}`"
      :placeholder="t('Property')"
      input-class="mut-single-filter__prop"
      @update:model-value="onPropertyChange"
    />

    <select
      class="mut-select mut-single-filter__op"
      :value="filterOp"
      :aria-label="`${ariaPrefix}${t('Operator')}`"
      @change="onOperatorChange"
    >
      <option v-for="op in otherFilterOps" :key="op" :value="op">{{ t(op) }}</option>
    </select>

    <input
      v-if="filterArgs.length > 0"
      class="mut-input mut-input--mono mut-single-filter__args"
      type="text"
      :value="filterArgs.join(',')"
      :aria-label="`${ariaPrefix}${t('Value')}`"
      spellcheck="false"
      @change="onArgsChange"
    />
  </div>
</template>