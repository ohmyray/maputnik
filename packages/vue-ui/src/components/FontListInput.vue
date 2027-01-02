<script setup lang="ts">
import { computed, ref, watch } from "vue";
import AutocompleteInput from "./AutocompleteInput.vue";
import Icon from "./Icon.vue";
import { t } from "../i18n";

/**
 * 字体栈输入（对应 React 版 InputFont.tsx）：始终保留尾部一个空输入框，
 * 每项使用组合框给出 `ctx.spec.fonts`（通过 fieldSpec.values 传入）的候选列表。
 */
const props = withDefaults(defineProps<{
  modelValue?: unknown[];
  defaultValue?: string[];
  fonts?: string[];
  ariaLabel?: string;
  dataWdKey?: string;
}>(), {
  modelValue: undefined,
  defaultValue: undefined,
  fonts: () => [],
  ariaLabel: "",
});

const fieldLabel = computed(() => props.ariaLabel || t("Font"));

const emit = defineEmits<{
  (e: "update:modelValue", value: string[]): void;
}>();

const rows = ref<string[]>([]);

function normalize(value: unknown[] | undefined): string[] {
  // 与 React InputFont 一致：未显式设置 text-font 时，以规范默认字体栈作为初始列表。
  // 数组里的非字符串项属于畸形数据，显示为空行，避免把 42 / true 伪装成字体名；
  // 任一次编辑都会过滤空行并写回干净的字符串数组。
  const source = Array.isArray(value)
    ? value
    : Array.isArray(props.defaultValue)
      ? props.defaultValue
      : [];
  const list = source.map(font => typeof font === "string" ? font : "");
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
      <AutocompleteInput
        :model-value="value"
        :options="fonts"
        :placeholder="index === rows.length - 1 ? t('Add font') : t('No value')"
        :aria-label="`${fieldLabel} ${index + 1}`"
        data-wd-key="font-input"
        @update:model-value="updateAt(index, $event ?? '')"
      />
      <button
        v-if="index < rows.length - 1"
        type="button"
        class="mut-icon-btn mut-icon-btn--danger"
        :aria-label="`${t('Remove font')} ${index + 1}`"
        :title="`${t('Remove font')} ${index + 1}`"
        @click="removeAt(index)"
      ><Icon name="x" :size="13" /></button>
    </li>
  </ul>
</template>