<script setup lang="ts">
import { computed, ref, watch } from "vue";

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
}>(), {
  type: "string",
});

const emit = defineEmits<{
  (e: "update:modelValue", value: Array<string | number> | undefined): void;
}>();

type DraftValue = string | number | undefined;

const draft = ref<DraftValue[]>(normalize(props.modelValue));
let lastEmitted: string | undefined;

function normalize(value: unknown): DraftValue[] {
  const values = Array.isArray(value) ? value : [];
  return Array.from({ length: props.length }, (_, index) => values[index] as DraftValue);
}

watch(() => props.modelValue, (value) => {
  // 父组件接受了不完整状态（undefined）时不要清空用户正在填写的草稿
  if (lastEmitted !== undefined && JSON.stringify(value) === lastEmitted) return;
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

function onInput(index: number, event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  const next = draft.value.slice();
  next[index] = props.type === "number"
    ? (raw === "" ? undefined : Number(raw))
    : raw;
  draft.value = next;
  const output = isComplete(next) ? next as Array<string | number> : undefined;
  lastEmitted = JSON.stringify(output);
  emit("update:modelValue", output);
}
</script>

<template>
  <div class="mut-array-input">
    <input
      v-for="(_, index) in length"
      :key="index"
      class="mut-input"
      :class="{ 'mut-input--number': type === 'number' }"
      :type="type === 'number' ? 'number' : 'text'"
      :value="draft[index] ?? ''"
      :placeholder="placeholder(index)"
      :aria-label="`${ariaLabel ?? 'value'} ${index + 1}`"
      :data-wd-key="`array-input:${index}`"
      @change="onInput(index, $event)"
    />
  </div>
</template>