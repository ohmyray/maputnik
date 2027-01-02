<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  addStop,
  changeFunctionBase,
  deleteStop,
  getZoomFunctionTypes,
  labelFromFieldName,
  setZoomStop,
  sortNumerically,
  styleSpec,
} from "@maputnik/core";
import type { FieldSpec, ZoomFunctionValue } from "@maputnik/core";
import SpecValueInput from "./SpecValueInput.vue";
import Icon from "./Icon.vue";
import NumberInput from "./NumberInput.vue";
import HighlightText from "./HighlightText.vue";
import { enumOptionLabel } from "../labels";
import { t } from "../i18n";
import { formatStyleErrorMessage } from "../style-error";

/**
 * zoom 函数面板（对应 React 版 ZoomProperty.tsx）：
 * 选择函数类型、编辑 base、增删改 zoom 停靠点、转换为表达式。
 */
const props = defineProps<{
  fieldName: string;
  fieldType?: string;
  fieldSpec: FieldSpec;
  modelValue: ZoomFunctionValue;
  highlightQuery?: string;
  /** 当前字段的校验错误（保留嵌套子路径），面板内直接展示 */
  error?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
  (e: "convert-to-data", type: string): void;
  (e: "convert-to-expression"): void;
}>();

const baseSpec = styleSpec["function"].base as FieldSpec;
const functionTypes = computed(() => getZoomFunctionTypes(props.fieldSpec));
const label = computed(() => t(labelFromFieldName(props.fieldName)));
const displayError = computed(() => (props.error ? formatStyleErrorMessage(props.error) : ""));
const stops = computed(() => props.modelValue?.stops ?? []);

// 与 React 版 ZoomProperty 的 stop refs 一致：每行持有稳定 key，停靠点按 zoom
// 重排时 key 跟随停靠点移动，使聚焦中的输入框随行移动且显示值不会串行。
let stopKeySeed = 0;
const nextStopKey = () => `stop-${++stopKeySeed}`;
const rowKeys = ref<string[]>([]);

function syncRowKeys(length: number) {
  if (rowKeys.value.length < length) {
    rowKeys.value.push(...Array.from({ length: length - rowKeys.value.length }, nextStopKey));
  } else if (rowKeys.value.length > length) {
    rowKeys.value.splice(length);
  }
}

watch(() => stops.value.length, syncRowKeys, { immediate: true });

function onTypeChange(event: Event) {
  const type = (event.target as HTMLSelectElement).value;
  if (type !== "interpolate") {
    emit("convert-to-data", type);
  }
}

function onBaseChange(value: unknown) {
  emit("update:modelValue", changeFunctionBase(props.modelValue, value === undefined ? undefined : Number(value)));
}

function onZoomChange(idx: number, zoom: number | undefined) {
  // 清空输入框过程中 NumberInput 会派发 undefined；zoom 是必填数字，忽略它让输入框
  // 在失焦时恢复原值，避免生成 [undefined, output] 后被误判成表达式而切走编辑器。
  if (zoom === undefined) return;
  const current = stops.value;
  const entries = current.map((stop, index) => ({
    zoom: index === idx ? zoom : stop[0],
    key: rowKeys.value[index],
    index,
  }));
  entries.sort((a, b) => sortNumerically(a.zoom as number, b.zoom as number) || a.index - b.index);
  rowKeys.value = entries.map(entry => entry.key);
  emit("update:modelValue", setZoomStop(props.modelValue, idx, zoom, current[idx][1]));
}

function onOutputChange(idx: number, value: unknown) {
  emit("update:modelValue", setZoomStop(props.modelValue, idx, stops.value[idx][0], value));
}

function onDeleteStop(idx: number) {
  rowKeys.value.splice(idx, 1);
  emit("update:modelValue", deleteStop(props.modelValue, idx));
}

function onAddStop() {
  rowKeys.value.push(nextStopKey());
  emit("update:modelValue", addStop(props.modelValue));
}
</script>

<template>
  <fieldset class="mut-function">
    <legend><HighlightText :text="label" :query="highlightQuery ?? ''" /><code v-if="highlightQuery" class="mut-function__key">{{ fieldName }}</code></legend>
    <div v-if="displayError" class="mut-field__error mut-function__error" role="alert">{{ displayError }}</div>

    <div class="mut-function__row" data-wd-key="function-type">
      <label class="mut-function__label">{{ t("Function") }}</label>
      <select
        class="mut-select"
        :value="'interpolate'"
        :title="t('Select a type of data scale (default is \'categorical\').')"
        :aria-label="t('Function')"
        @change="onTypeChange"
      >
        <option v-for="type in functionTypes" :key="type" :value="type">{{ enumOptionLabel(type) }}</option>
      </select>
    </div>

    <div class="mut-function__row" data-wd-key="function-base">
      <label class="mut-function__label">{{ t("Base") }}</label>
      <SpecValueInput
        :model-value="modelValue.base"
        :field-spec="baseSpec"
        field-name="base"
        :aria-label="t('Base')"
        @update:model-value="onBaseChange"
      />
    </div>

    <div class="mut-function__stops">
      <table class="mut-stops-table">
        <caption>{{ t("Stops") }}</caption>
        <thead>
          <tr>
            <th>{{ t("Zoom") }}</th>
            <th>{{ t("Output value") }}</th>
            <th aria-hidden="true"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(stop, idx) in stops" :key="rowKeys[idx] ?? idx">
            <td>
              <NumberInput
                :model-value="typeof stop[0] === 'number' ? stop[0] : undefined"
                :min="0"
                :max="22"
                :aria-label="`${label} ${t('Zoom')} ${idx + 1}`"
                @update:model-value="(value) => onZoomChange(idx, value)"
              />
            </td>
            <td>
              <SpecValueInput
                :model-value="stop[1]"
                :field-spec="fieldSpec"
                :field-name="fieldName"
                :aria-label="`${label} ${t('Output value')} ${idx + 1}`"
                @update:model-value="(value) => onOutputChange(idx, value)"
              />
            </td>
            <td>
              <button
                type="button"
                class="mut-icon-btn mut-icon-btn--danger"
                :title="t('Delete stop')"
                :aria-label="`${t('Delete stop')} ${idx + 1}`"
                @click="onDeleteStop(idx)"
              ><Icon name="x" :size="14" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mut-function__toolbox">
      <button type="button" class="mut-btn" @click="onAddStop"><Icon name="plus" :size="14" /> {{ t("Add stop") }}</button>
      <button
        type="button"
        class="mut-btn"
        data-wd-key="convert-to-expression"
        @click="emit('convert-to-expression')"
      >ƒ(x) {{ t("Convert to expression") }}</button>
    </div>
  </fieldset>
</template>