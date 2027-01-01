<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { t } from "../i18n";

/**
 * 数字输入（对应 React InputNumber）：
 * - 文本输入保留输入过程中的草稿（例如 "0."、"-"、超出范围的值），
 *   仅在数值合法且发生变化时提交；失焦时恢复为当前有效值或默认空值。
 * - allowRange 时同时渲染范围和文本输入（对应 React allowRange/rangeStep）：
 *   拖动按 rangeStep 吸附，键盘方向键固定步进 ±rangeStep，并始终钳制在 min/max 内。
 */
const props = defineProps<{
  modelValue?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  required?: boolean;
  ariaLabel?: string;
  dataWdKey?: string;
  allowRange?: boolean;
  rangeStep?: number;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: number | undefined): void;
}>();

const editing = ref(false);
const keyboardEvent = ref(false);
const draft = ref(props.modelValue === undefined ? "" : String(props.modelValue));

watch(() => props.modelValue, value => {
  if (!editing.value) draft.value = value === undefined ? "" : String(value);
});

const hasRange = computed(() => Boolean(
  props.allowRange
  && props.min !== undefined
  && props.max !== undefined
));

const rangeValue = computed(() => {
  const clamp = (value: number) => Math.max(props.min!, Math.min(props.max!, value));
  const parsed = draft.value === "" ? Number.NaN : Number(draft.value);
  if (Number.isFinite(parsed)) return clamp(parsed);
  if (props.modelValue !== undefined) return clamp(props.modelValue);
  if (props.defaultValue !== undefined) return clamp(props.defaultValue);
  return props.min!;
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

function onRangeKeydown() {
  keyboardEvent.value = true;
}

function onRangePointerDown() {
  keyboardEvent.value = false;
  editing.value = true;
}

function onRangePointerUp() {
  editing.value = false;
}

function onRangeBlur() {
  editing.value = false;
}

function onRangeInput(event: Event) {
  let value = parseFloat((event.target as HTMLInputElement).value);
  if (!Number.isFinite(value)) value = props.min ?? 0;
  const step = props.rangeStep ?? 1;
  const base = props.modelValue ?? props.defaultValue ?? props.min ?? 0;

  if (step) {
    const snap = value % step;
    if (keyboardEvent.value) {
      const parsedDraft = draft.value === "" ? Number.NaN : Number(draft.value);
      const current = Number.isFinite(parsedDraft) ? parsedDraft : base;
      // 与 React InputNumber 一致：方向键始终在上一有效值上步进 ±step，
      // 避免高精度文本值导致方向键只走到小数刻度。
      value = value < current ? base - step : base + step;
    } else if (snap < step / 2) {
      value = value - snap;
    } else {
      value = value + (step - snap);
    }
  }
  keyboardEvent.value = false;

  value = Math.max(props.min!, Math.min(props.max!, value));
  const next = Object.is(value, -0) ? 0 : value;
  draft.value = String(next);
  if (next !== props.modelValue) emit("update:modelValue", next);
}
</script>

<template>
  <div v-if="hasRange" class="mut-number-container" :data-wd-key="dataWdKey">
    <input
      class="mut-input-range maputnik-number-range"
      type="range"
      :min="min"
      :max="max"
      step="any"
      :value="rangeValue"
      :aria-label="ariaLabel ? `${ariaLabel} ${t('range')}` : undefined"
      :data-wd-key="dataWdKey ? `${dataWdKey}-range` : undefined"
      @keydown="onRangeKeydown"
      @pointerdown="onRangePointerDown"
      @pointerup="onRangePointerUp"
      @blur="onRangeBlur"
      @input="onRangeInput"
    />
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
      :data-wd-key="dataWdKey ? `${dataWdKey}-text` : undefined"
      :required="required"
      @focus="onFocus"
      @input="onInput"
      @blur="onBlur"
    />
  </div>
  <input
    v-else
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