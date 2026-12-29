<script setup lang="ts">
import { ref, watch } from "vue";
import { t } from "../i18n";

/**
 * 字体栈输入（对应 React 版 InputFont.tsx）：始终保留尾部一个空输入框，
 * 每项给出 `ctx.spec.fonts`（通过 fieldSpec.values 传入）的候选列表。
 */
const props = withDefaults(defineProps<{
  modelValue?: string[];
  fonts?: string[];
  ariaLabel?: string;
  dataWdKey?: string;
}>(), {
  modelValue: () => [],
  fonts: () => [],
  ariaLabel: "text-font",
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string[]): void;
}>();

const rows = ref<string[]>([]);

function normalize(value: string[] | undefined): string[] {
  const list = Array.isArray(value) ? value.slice() : [];
  if (list.length === 0 || list[list.length - 1] !== "") list.push("");
  return list;
}

watch(() => props.modelValue, value => {
  rows.value = normalize(value);
}, { immediate: true, deep: true });

function updateAt(index: number, value: string) {
  const next = rows.value.slice();
  next[index] = value;
  if (index === next.length - 1 && value !== "") next.push("");
  const filtered = next.filter(item => item !== "");
  rows.value = [...filtered, ""];
  emit("update:modelValue", filtered);
}

function removeAt(index: number) {
  const next = rows.value.slice();
  next.splice(index, 1);
  const filtered = next.filter(item => item !== "");
  rows.value = [...filtered, ""];
  emit("update:modelValue", filtered);
}
</script>

<template>
  <ul class="mut-font-list" :data-wd-key="dataWdKey">
    <li v-for="(value, index) in rows" :key="index" class="mut-font-list__item">
      <input
        class="mut-input"
        type="text"
        :value="value"
        :list="fonts.length ? `mut-font-options-${ariaLabel}` : undefined"
        :placeholder="index === rows.length - 1 ? t('Add font') : t('No value')"
        :aria-label="`${ariaLabel} ${index + 1}`"
        data-wd-key="font-input"
        @change="updateAt(index, ($event.target as HTMLInputElement).value)"
      />
      <button
        v-if="index < rows.length - 1"
        type="button"
        class="mut-icon-btn mut-icon-btn--danger"
        :aria-label="t('Remove')"
        @click="removeAt(index)"
      >×</button>
    </li>
  </ul>
  <datalist v-if="fonts.length" :id="`mut-font-options-${ariaLabel}`">
    <option v-for="font in fonts" :key="font" :value="font"></option>
  </datalist>
</template>