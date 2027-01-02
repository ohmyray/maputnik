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

function isValidValue(value: unknown): boolean {
  if (props.type === "number") return typeof value === "number" && Number.isFinite(value);
  if (props.type === "enum") {
    return typeof value === "string"
      && (enumOptions.value.length === 0 || enumOptions.value.some(option => option.value === value));
  }
  return typeof value === "string";
}

function emitClean(valuesToEmit: unknown[]) {
  emit("update:modelValue", valuesToEmit.length > 0 ? valuesToEmit : undefined);
}

/** 编辑某一行时过滤其它畸形项并按槽位类型规范化，避免把对象/NaN/无效枚举继续写回样式。 */
function replaceValue(index: number, value: unknown) {
  const next: unknown[] = [];
  values.value.forEach((item, itemIndex) => {
    if (itemIndex === index) {
      if (isValidValue(value)) next.push(value);
    } else if (isValidValue(item)) {
      next.push(item);
    }
  });
  emitClean(next);
}

function onNumberChange(index: number, value: number | undefined) {
  // 清空输入过程中 NumberInput 会派发 undefined；忽略它，让输入框失焦时恢复原值。
  if (value === undefined) return;
  replaceValue(index, value);
}

function onTextChange(index: number, value: string | undefined) {
  replaceValue(index, value ?? "");
}

function onEnumChange(index: number, value: string) {
  replaceValue(index, value);
}

function onColorChange(index: number, value: string | undefined) {
  replaceValue(index, value ?? "");
}

function addValue() {
  const next = values.value.filter(isValidValue);
  if (props.type === "number") next.push(0);
  else if (props.type === "color") next.push("#000000");
  else if (props.type === "enum") next.push(enumOptions.value[0]?.value ?? "");
  else next.push("");
  emit("update:modelValue", next);
}

function deleteValue(index: number) {
  const next = values.value.filter((item, itemIndex) => itemIndex !== index && isValidValue(item));
  emitClean(next);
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
          :model-value="typeof value === 'string' ? value : undefined"
          :options="enumOptions"
          allow-empty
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