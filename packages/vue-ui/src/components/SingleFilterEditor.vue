<script setup lang="ts">
import { computed } from "vue";
import { buildSingleFilter, generateUid, otherFilterOps } from "@maputnik/core";

/**
 * 单条旧式过滤器编辑器（对应 React 版 SingleFilterEditor.tsx）：
 * 属性名（可用 source-layer 字段补全）+ 运算符 + 参数。
 */
const props = defineProps<{
  filter: any[];
  properties?: Record<string, unknown>;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", filter: any[]): void;
}>();

const filterOp = computed<string>(() => props.filter[0]);
const propertyName = computed<string | undefined>(() => props.filter[1]);
const filterArgs = computed<any[]>(() => props.filter.slice(2));
const propertyOptions = computed(() => Object.keys(props.properties ?? {}));
const listId = `mut-filter-properties-${generateUid("filter")}`;

function change(op: string, prop: string, args: any[]) {
  emit("update:modelValue", buildSingleFilter(op, prop, args));
}

function onPropertyChange(event: Event) {
  change(filterOp.value, (event.target as HTMLInputElement).value, filterArgs.value);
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
    <input
      class="mut-input mut-input--mono mut-single-filter__prop"
      type="text"
      :value="propertyName ?? ''"
      :list="propertyOptions.length ? listId : undefined"
      aria-label="key"
      placeholder="property"
      spellcheck="false"
      @change="onPropertyChange"
    />
    <datalist v-if="propertyOptions.length" :id="listId">
      <option v-for="option in propertyOptions" :key="option" :value="option"></option>
    </datalist>

    <select
      class="mut-select mut-single-filter__op"
      :value="filterOp"
      aria-label="function"
      @change="onOperatorChange"
    >
      <option v-for="op in otherFilterOps" :key="op" :value="op">{{ op }}</option>
    </select>

    <input
      v-if="filterArgs.length > 0"
      class="mut-input mut-input--mono mut-single-filter__args"
      type="text"
      :value="filterArgs.join(',')"
      aria-label="value"
      spellcheck="false"
      @change="onArgsChange"
    />
  </div>
</template>