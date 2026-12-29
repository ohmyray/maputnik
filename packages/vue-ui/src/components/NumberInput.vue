<script setup lang="ts">
import { ref, watch } from "vue";

/**
 * 数字输入（对应 React InputNumber）：
 * 使用文本输入保留输入过程中的草稿（例如 "0."、"-"、超出范围的值），
 * 仅在数值合法且发生变化时提交；失焦时恢复为当前有效值或默认空值。
 */
const props = defineProps<{
  modelValue?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  required?: boolean;
  ariaLabel?: string;
  dataWdKey?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: number | undefined): void;
}>();

const editing = ref(false);
const draft = ref(props.modelValue === undefined ? "" : String(props.modelValue));

watch(() => props.modelValue, value => {
  if (!editing.value) draft.value = value === undefined ? "" : String(value);
});

function isValid(value: number | undefined): boolean {
  if (value === undefined) return true;
  if (!Number.isFinite(value)) return false;
  if (props.min !== undefined && value < props.min) return false;
  if (props.max !== undefined && value > props.max) return false;
  return true;
}

function parseDraft(raw: string): number | undefined {
  return raw === "" ? undefined : Number(raw);
}

function onFocus() {
  editing.value = true;
}

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  draft.value = raw;
  const value = parseDraft(raw);
  if (!isValid(value)) return;
  if (value !== props.modelValue) emit("update:modelValue", value);
}

function onBlur() {
  editing.value = false;
  if (draft.value === "") {
    if (props.modelValue !== undefined) draft.value = String(props.modelValue);
    return;
  }
  const value = parseDraft(draft.value);
  if (isValid(value)) {
    draft.value = value === undefined ? "" : String(value);
  } else {
    draft.value = props.modelValue === undefined ? "" : String(props.modelValue);
  }
}
</script>

<template>
  <input
    class="mut-input mut-input--number mut-number-input"
    type="text"
    inputmode="decimal"
    autocomplete="off"
    spellcheck="false"
    :value="draft"
    :placeholder="defaultValue !== undefined ? String(defaultValue) : ''"
    :aria-label="ariaLabel"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :data-wd-key="dataWdKey"
    :required="required"
    @focus="onFocus"
    @input="onInput"
    @blur="onBlur"
  />
</template>
