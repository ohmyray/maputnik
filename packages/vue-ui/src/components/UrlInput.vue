<script setup lang="ts">
import { ref, watch } from "vue";
import { UrlErrorType, validateUrl } from "@maputnik/core";
import { t } from "../i18n";

/**
 * URL 输入（对应 React InputUrl / InputString）：
 * 保留字符串输入行为，输入过程中实时校验并派发 `input`（供需要即时响应的父组件使用），
 * 失焦（change）或按下 Enter 时才提交 `update:modelValue`，与 React InputString 的提交时机一致。
 */
const props = defineProps<{
  modelValue?: unknown;
  ariaLabel?: string;
  placeholder?: string;
  dataWdKey?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
  (e: "input", value: string | undefined): void;
}>();

const text = ref(typeof props.modelValue === "string" ? props.modelValue : "");
const error = ref<UrlErrorType>(validateUrl(typeof props.modelValue === "string" ? props.modelValue : undefined));

watch(() => props.modelValue, (value) => {
  const next = typeof value === "string" ? value : "";
  if (next !== text.value) text.value = next;
  error.value = validateUrl(typeof value === "string" ? value : undefined);
});

function commit(raw: string) {
  emit("update:modelValue", raw === "" ? undefined : raw);
}

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  text.value = raw;
  error.value = validateUrl(raw);
  emit("input", raw === "" ? undefined : raw);
}

function onChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  text.value = raw;
  error.value = validateUrl(raw);
  commit(raw);
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Enter") return;
  const raw = (event.target as HTMLInputElement).value;
  text.value = raw;
  error.value = validateUrl(raw);
  commit(raw);
}
</script>

<template>
  <div class="mut-url-input">
    <input
      class="mut-input mut-input--mono"
      type="text"
      :value="text"
      :placeholder="placeholder ?? t('No value')"
      :aria-label="ariaLabel"
      :data-wd-key="dataWdKey"
      spellcheck="false"
      @input="onInput"
      @change="onChange"
      @keydown="onKeydown"
    />
    <div v-if="error === UrlErrorType.EmptyHttpsProtocol" class="mut-url-input__error">
      {{ t("Must provide protocol: https://") }}
    </div>
    <div v-else-if="error === UrlErrorType.EmptyHttpOrHttpsProtocol" class="mut-url-input__error">
      {{ t("Must provide protocol: http:// or https://") }}
    </div>
    <div v-else-if="error === UrlErrorType.CorsError" class="mut-url-input__error">
      {{ t("CORS policy won't allow fetching resources served over http from https, use a https:// domain") }}
    </div>
  </div>
</template>
