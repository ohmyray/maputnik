<script setup lang="ts">
import { computed, ref, watch } from "vue";
import NumberInput from "./NumberInput.vue";
import { t } from "../i18n";

/**
 * 固定长度数组输入（对应 React InputArray / FieldSpec length 场景）：
 * 所有槽位都填写完整时才向上提交数组，否则提交 undefined（与 React 版一致）。
 */
const props = withDefaults(defineProps<{
  modelValue?: unknown;
  length: number;
  type?: "number" | "string";
  defaultValue?: unknown[];
  ariaLabel?: string;
  itemAriaLabels?: string[];
  dataWdKey?: string;
}>(), {
  type: "string",
});

const emit = defineEmits<{
  (e: "update:modelValue", value: Array<string | number> | undefined): void;
}>();

type DraftValue = string | number | undefined;

const draft = ref<DraftValue[]>(normalize(props.modelValue));
let hasEmitted = false;
let lastEmitted: string | undefined;

function normalize(value: unknown): DraftValue[] {
  const values = Array.isArray(value) ? value : [];
  return Array.from({ length: props.length }, (_, index) => {
    const item = values[index];
    if (props.type === "number") return typeof item === "number" ? item : undefined;
    return typeof item === "string" ? item : undefined;
  });
}

watch(() => props.modelValue, (value) => {
  // 父组件接受了刚提交的值（包括不完整的 undefined）时不要清空用户正在填写的草稿
  if (hasEmitted && JSON.stringify(value) === lastEmitted) return;
  hasEmitted = false;
  draft.value = normalize(value);
}, { deep: true });

const hasAnyValue = computed(() => draft.value.some(value => value !== undefined && value !== ""));

function placeholder(index: number): string | undefined {
  if (hasAnyValue.value || !Array.isArray(props.defaultValue)) return undefined;
  const value = props.defaultValue[index];
  return value === undefined ? undefined : String(value);
}

function isComplete(values: DraftValue[]): boolean {
  return values.length === props.length && values.every(value => value !== undefined && value !== "");
}

function emitDraft(next: DraftValue[]) {
  draft.value = next;
  const output = isComplete(next) ? next as Array<string | number> : undefined;
  hasEmitted = true;
  lastEmitted = JSON.stringify(output);
  emit("update:modelValue", output);
}

function onNumberInput(index: number, value: number | undefined) {
  const next = draft.value.slice();
  next[index] = value;
  emitDraft(next);
}

function onInput(index: number, event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  const next = draft.value.slice();
  next[index] = raw;
  emitDraft(next);
}
</script>

<template>
  <div class="mut-array-input" :data-wd-key="dataWdKey">
    <template v-for="(_, index) in length" :key="index">
      <NumberInput
        v-if="type === 'number'"
        :model-value="typeof draft[index] === 'number' ? draft[index] as number : undefined"
        :default-value="!hasAnyValue && Array.isArray(defaultValue) && typeof defaultValue[index] === 'number' ? defaultValue[index] as number : undefined"
        :required="hasAnyValue"
        :aria-label="itemAriaLabels?.[index] ?? `${ariaLabel || t('Value')} ${index + 1}`"
        :data-wd-key="`array-input:${index}`"
        @update:model-value="onNumberInput(index, $event)"
      />
      <input
        v-else
        class="mut-input"
        type="text"
        :value="typeof draft[index] === 'string' ? draft[index] : ''"
        :placeholder="placeholder(index)"
        :required="hasAnyValue"
        :aria-label="itemAriaLabels?.[index] ?? `${ariaLabel || t('Value')} ${index + 1}`"
        :data-wd-key="`array-input:${index}`"
        @change="onInput(index, $event)"
      />
    </template>
  </div>
</template>
