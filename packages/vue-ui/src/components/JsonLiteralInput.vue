<script setup lang="ts">
import { ref, watch } from "vue";
import { formatJsonForEditor } from "@maputnik/core";
import { t } from "../i18n";

/**
 * 复杂字面量（数组 / padding / colorArray 等）的 JSON 文本输入框：
 * 只有能成功解析为 JSON 时才向外提交，解析失败时在本地显示错误并保留草稿。
 */
const props = defineProps<{
  modelValue: unknown;
  hasValue?: boolean;
  ariaLabel?: string;
  dataWdKey?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
}>();

function toText(value: unknown): string {
  if (value === undefined) return "";
  return formatJsonForEditor(value);
}

const draft = ref(toText(props.modelValue));
const invalid = ref(false);
const focused = ref(false);

watch(() => props.modelValue, (value) => {
  if (focused.value) return;
  draft.value = toText(value);
  invalid.value = false;
});

function onFocus() {
  focused.value = true;
}

function onBlur() {
  focused.value = false;
}

function sameJsonValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === undefined || b === undefined) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function commit() {
  const text = draft.value.trim();
  if (text === "") {
    invalid.value = false;
    if (props.modelValue !== undefined) emit("update:modelValue", undefined);
    return;
  }
  try {
    const parsed = JSON.parse(text);
    invalid.value = false;
    // Enter 提交后父组件回传同一值，失焦触发的 change 不再重复提交，避免产生多余撤销历史。
    if (sameJsonValue(parsed, props.modelValue)) return;
    emit("update:modelValue", parsed);
  } catch {
    invalid.value = true;
  }
}
</script>

<template>
  <div class="mut-json-literal" :class="{ 'is-invalid': invalid }">
    <input
      v-model="draft"
      type="text"
      class="mut-input mut-input--mono"
      :aria-label="ariaLabel"
      :data-wd-key="dataWdKey"
      :placeholder="t('No value')"
      spellcheck="false"
      @focus="onFocus"
      @blur="onBlur"
      @change="commit"
      @keydown.enter.prevent="commit"
    />
    <div v-if="invalid" class="mut-json-literal__error">{{ t("Invalid JSON value") }}</div>
  </div>
</template>