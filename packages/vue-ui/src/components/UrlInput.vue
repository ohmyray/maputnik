<script setup lang="ts">
import { ref, watch } from "vue";
import { UrlErrorType, validateUrl } from "@maputnik/core";
import { t } from "../i18n";

/**
 * URL 输入（对应 React InputUrl）：保留字符串输入行为，并对协议/CORS 风险给出内联提示。
 */
const props = defineProps<{
  modelValue?: unknown;
  ariaLabel?: string;
  placeholder?: string;
  dataWdKey?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
}>();

const error = ref<UrlErrorType>(validateUrl(typeof props.modelValue === "string" ? props.modelValue : undefined));

watch(() => props.modelValue, (value) => {
  error.value = validateUrl(typeof value === "string" ? value : undefined);
});

function onChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  error.value = validateUrl(raw);
  emit("update:modelValue", raw === "" ? undefined : raw);
}
</script>

<template>
  <div class="mut-url-input">
    <input
      class="mut-input mut-input--mono"
      type="text"
      :value="typeof modelValue === 'string' ? modelValue : ''"
      :placeholder="placeholder ?? t('No value')"
      :aria-label="ariaLabel"
      :data-wd-key="dataWdKey"
      spellcheck="false"
      @change="onChange"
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