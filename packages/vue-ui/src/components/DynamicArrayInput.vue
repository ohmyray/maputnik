<script setup lang="ts">
import { computed } from "vue";
import type { FieldSpec } from "@maputnik/core";
import EnumInput from "./EnumInput.vue";
import ColorInput from "./ColorInput.vue";
import UrlInput from "./UrlInput.vue";
import NumberInput from "./NumberInput.vue";
import Icon from "./Icon.vue";
import { t } from "../i18n";
import { enumOptionLabel } from "../labels";

/**
 * 动态数组输入（对应 React InputDynamicArray）：
 * 支持 number / string / url / enum / color 行类型，可逐项增删，padding 最多 4 项。
 */
const props = withDefaults(defineProps<{
  modelValue?: unknown;
  type?: "url" | "number" | "enum" | "string" | "color";
  fieldSpec?: FieldSpec;
  defaultValue?: unknown[];
  maxLength?: number;
  ariaLabel?: string;
  itemDataWdKey?: string;
  addDataWdKey?: string;
  dataWdKey?: string;
}>(), {
  type: "string",
});

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown[] | undefined): void;
}>();

const values = computed<any[]>(() => {
  if (Array.isArray(props.modelValue)) return props.modelValue;
  if (props.modelValue === undefined && Array.isArray(props.defaultValue)) return props.defaultValue;
  return [];
});

const enumOptions = computed(() => {
  const specValues = props.fieldSpec?.values as Record<string, unknown> | unknown[] | undefined;
  if (!specValues) return [];
  if (Array.isArray(specValues)) {
    return specValues.map(value => ({ value: String(value), label: enumOptionLabel(String(value)) }));
  }
  return Object.keys(specValues).map(key => ({ value: key, label: enumOptionLabel(key) }));
});

function changeValue(index: number, value: unknown) {
  const next = values.value.slice();
  next[index] = value;
  emit("update:modelValue", next);
}

function onNumberChange(index: number, value: number | undefined) {
  changeValue(index, value);
}

function onTextChange(index: number, value: string | undefined) {
  changeValue(index, value);
}

function onEnumChange(index: number, value: string) {
  changeValue(index, value);
}

function onColorChange(index: number, value: string | undefined) {
  changeValue(index, value);
}

function addValue() {
  const next = values.value.slice();
  if (props.type === "number") next.push(0);
  else if (props.type === "color") next.push("#000000");
  else if (props.type === "enum") next.push(enumOptions.value[0]?.value ?? "");
  else next.push("");
  emit("update:modelValue", next);
}

function deleteValue(index: number) {
  const next = values.value.slice();
  next.splice(index, 1);
  emit("update:modelValue", next.length > 0 ? next : undefined);
}
</script>

<template>
  <div class="mut-dynamic-array" :data-wd-key="dataWdKey">
    <div
      v-for="(value, index) in values"
      :key="index"
      class="mut-dynamic-array__row"
      :data-wd-key="`dynamic-array-item:${index}`"
    >
      <div class="mut-dynamic-array__content">
        <NumberInput
          v-if="type === 'number'"
          :model-value="typeof value === 'number' ? value : undefined"
          :aria-label="`${ariaLabel || t('Value')} ${index + 1}`"
          :data-wd-key="itemDataWdKey ?? `dynamic-array-number:${index}`"
          @update:model-value="onNumberChange(index, $event)"
        />
        <EnumInput
          v-else-if="type === 'enum'"
          :model-value="String(value ?? '')"
          :options="enumOptions"
          :aria-label="`${ariaLabel || t('Value')} ${index + 1}`"
          @update:model-value="onEnumChange(index, $event)"
        />
        <ColorInput
          v-else-if="type === 'color'"
          :model-value="value"
          :aria-label="`${ariaLabel || t('Value')} ${index + 1}`"
          :data-wd-key="itemDataWdKey"
          @update:model-value="onColorChange(index, $event)"
        />
        <UrlInput
          v-else-if="type === 'url'"
          :model-value="value"
          :aria-label="`${ariaLabel || t('Value')} ${index + 1}`"
          :data-wd-key="itemDataWdKey"
          @update:model-value="onTextChange(index, $event)"
        />
        <input
          v-else
          class="mut-input mut-input--mono"
          type="text"
          :value="typeof value === 'string' ? value : ''"
          :aria-label="`${ariaLabel || t('Value')} ${index + 1}`"
          :data-wd-key="itemDataWdKey"
          spellcheck="false"
          @change="onTextChange(index, ($event.target as HTMLInputElement).value)"
        />
      </div>
      <button
        type="button"
        class="mut-icon-btn mut-icon-btn--danger mut-dynamic-array__remove"
        :title="`${t('Remove array item')} ${index + 1}`"
        :aria-label="`${t('Remove array item')} ${index + 1}`"
        :data-wd-key="`dynamic-array-remove:${index}`"
        @click="deleteValue(index)"
      ><Icon name="x" :size="14" /></button>
    </div>
    <button
      v-if="maxLength === undefined || values.length < maxLength"
      type="button"
      class="mut-btn mut-dynamic-array__add"
      :data-wd-key="addDataWdKey ?? 'dynamic-array-add'"
      @click="addValue"
    ><Icon name="plus" :size="14" /> {{ t("Add value") }}</button>
  </div>
</template>