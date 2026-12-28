<script setup lang="ts">
import { computed } from "vue";

/** 颜色输入（对应 React InputColor 的色块 + 文本输入形态）。 */
const props = defineProps<{
  modelValue?: unknown;
  defaultValue?: unknown;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
}>();

const textValue = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));

const hexValue = computed(() => {
  const value = textValue.value;
  if (/^#[0-9a-fA-F]{3,8}$/.test(value)) {
    if (value.length === 4 || value.length === 5) {
      let out = "#";
      for (const char of value.slice(1, 4).split("")) out += char + char;
      return out;
    }
    return value.slice(0, 7);
  }
  return "#000000";
});

function onColorPick(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}

function onTextChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  emit("update:modelValue", raw === "" ? undefined : raw);
}
</script>

<template>
  <div class="mut-color-input">
    <input
      class="mut-color-input__swatch"
      type="color"
      :value="hexValue"
      :aria-label="ariaLabel"
      @change="onColorPick"
    />
    <input
      class="mut-input mut-input--mono"
      type="text"
      :value="textValue"
      :placeholder="defaultValue !== undefined ? String(defaultValue) : ''"
      :aria-label="ariaLabel"
      spellcheck="false"
      @change="onTextChange"
    />
  </div>
</template>