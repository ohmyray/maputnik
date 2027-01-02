<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  addStop,
  changeDataFunctionType,
  changeDataProperty,
  changeFunctionBase,
  deleteStop,
  getDataFunctionTypes,
  getFieldFunctionType,
  labelFromFieldName,
  makeZoomFunction,
  setDataStop,
  sortNumerically,
  styleSpec,
} from "@maputnik/core";
import type { DataFunctionValue, FieldSpec } from "@maputnik/core";
import SpecValueInput from "./SpecValueInput.vue";
import NumberInput from "./NumberInput.vue";
import Icon from "./Icon.vue";
import HighlightText from "./HighlightText.vue";
import { enumOptionLabel } from "../labels";
import { t } from "../i18n";
import { formatStyleErrorMessage } from "../style-error";
import AutocompleteInput from "./AutocompleteInput.vue";

/**
 * 数据驱动函数面板（对应 React 版 DataProperty.tsx）：
 * 函数类型（categorical/interval/exponential/identity/interpolate）、base、数据属性、默认值、
 * 停靠点表格（zoom / 输入值 / 输出值）以及转换为表达式。
 */
const props = defineProps<{
  fieldName: string;
  fieldType?: string;
  fieldSpec: FieldSpec;
  modelValue: DataFunctionValue;
  highlightQuery?: string;
  /** 当前字段的校验错误（保留嵌套子路径），面板内直接展示 */
  error?: string;
  /** 当前图层 source 的属性名候选，用于 property 输入自动补全 */
  propertyOptions?: string[];
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
  (e: "convert-to-expression"): void;
}>();

const baseSpec = styleSpec["function"].base as FieldSpec;
const label = computed(() => t(labelFromFieldName(props.fieldName)));
const displayError = computed(() => (props.error ? formatStyleErrorMessage(props.error) : ""));
const currentType = computed(() => props.modelValue?.type ?? getFieldFunctionType(props.fieldSpec));
const functionTypes = computed(() => getDataFunctionTypes(props.fieldSpec));
// 只有真正的数组才渲染停靠点表格：identity 数据函数携带畸形 stops（字符串/对象）时不能按字符或键展开。
const stops = computed(() => (Array.isArray(props.modelValue?.stops) ? props.modelValue.stops : undefined));

// 与 React 版 DataProperty 的 refs 一致：每行持有稳定 key，停靠点按 zoom 重排时
// key 跟随停靠点移动，保持聚焦输入框与显示值绑定到正确的停靠点。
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

watch(() => stops.value?.length ?? 0, syncRowKeys, { immediate: true });

function onTypeChange(event: Event) {
  const nextType = (event.target as HTMLSelectElement).value;
  if (nextType === "interpolate") {
    emit("update:modelValue", makeZoomFunction(props.modelValue, props.fieldSpec));
  } else {
    emit("update:modelValue", changeDataFunctionType(props.modelValue, nextType, props.fieldSpec));
  }
}

function onBaseChange(value: unknown) {
  emit("update:modelValue", changeFunctionBase(props.modelValue, value === undefined ? undefined : Number(value)));
}

function onPropertyChange(event: Event) {
  emit("update:modelValue", changeDataProperty(props.modelValue, "property", (event.target as HTMLInputElement).value));
}

function onDefaultChange(value: unknown) {
  emit("update:modelValue", changeDataProperty(props.modelValue, "default", value));
}

function stopZoom(stop: any): number | undefined {
  const zoom = typeof stop[0] === "object" && stop[0] !== null ? stop[0].zoom : undefined;
  return typeof zoom === "number" ? zoom : undefined;
}

function stopLevel(stop: any): unknown {
  return typeof stop[0] === "object" && stop[0] !== null ? stop[0].value : stop[0];
}

function stopText(stop: any): string {
  const value = stopLevel(stop);
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? String(value)
    : "";
}

function onZoomChange(idx: number, zoom: number | undefined) {
  // 清空输入框过程中 NumberInput 会派发 undefined；忽略它让输入框失焦时恢复原值，
  // 避免静默把停靠点 zoom 改成 0 并触发整表重排。
  if (zoom === undefined) return;
  const stop = stops.value![idx];
  const current = stops.value!;
  const entries = current.map((item, index) => {
    const itemZoom = typeof item[0] === "object" && item[0] !== null ? item[0].zoom : item[0];
    return {
      zoom: index === idx ? (zoom === undefined ? 0 : zoom) : itemZoom,
      key: rowKeys.value[index],
      index,
    };
  });
  entries.sort((a, b) => sortNumerically(a.zoom, b.zoom) || a.index - b.index);
  rowKeys.value = entries.map(entry => entry.key);
  emit(
    "update:modelValue",
    setDataStop(props.modelValue, props.fieldSpec, idx, { zoom, value: stopLevel(stop) }, stop[1]),
  );
}

function onDataValueChange(idx: number, value: string | number | undefined) {
  const stop = stops.value![idx];
  emit(
    "update:modelValue",
    setDataStop(props.modelValue, props.fieldSpec, idx, { zoom: stopZoom(stop), value }, stop[1]),
  );
}

function onPropertyAutocomplete(value: string | undefined) {
  emit("update:modelValue", changeDataProperty(props.modelValue, "property", value ?? ""));
}

function onCategoricalValueChange(idx: number, event: Event) {
  onDataValueChange(idx, (event.target as HTMLInputElement).value);
}

function onOutputChange(idx: number, value: unknown) {
  const stop = stops.value![idx];
  emit(
    "update:modelValue",
    setDataStop(props.modelValue, props.fieldSpec, idx, { zoom: stopZoom(stop), value: stopLevel(stop) }, value),
  );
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
        :value="currentType"
        :title="t('Select a type of data scale (default is \'categorical\').')"
        :aria-label="t('Function')"
        @change="onTypeChange"
      >
        <option v-for="type in functionTypes" :key="type" :value="type">{{ enumOptionLabel(type) }}</option>
      </select>
    </div>

    <div v-if="currentType !== 'identity'" class="mut-function__row" data-wd-key="function-base">
      <label class="mut-function__label">{{ t("Base") }}</label>
      <SpecValueInput
        :model-value="modelValue.base"
        :field-spec="baseSpec"
        field-name="base"
        :aria-label="t('Base')"
        @update:model-value="onBaseChange"
      />
    </div>

    <div class="mut-function__row" data-wd-key="function-property">
      <label class="mut-function__label">{{ t("Property") }}</label>
      <AutocompleteInput
        v-if="propertyOptions?.length"
        :model-value="typeof modelValue.property === 'string' ? modelValue.property : ''"
        :options="propertyOptions"
        :aria-label="t('Property')"
        :placeholder="t('Property')"
        @update:model-value="onPropertyAutocomplete"
      />
      <input
        v-else
        class="mut-input"
        type="text"
        :value="typeof modelValue.property === 'string' ? modelValue.property : ''"
        :title="t('Input a data property to base styles off of.')"
        :aria-label="t('Property')"
        @change="onPropertyChange"
      />
    </div>

    <div v-if="stops" class="mut-function__row" data-wd-key="function-default">
      <label class="mut-function__label">{{ t("Default") }}</label>
      <SpecValueInput
        :model-value="modelValue.default"
        :field-spec="fieldSpec"
        :field-name="fieldName"
        :aria-label="t('Default')"
        @update:model-value="onDefaultChange"
      />
    </div>

    <div v-if="stops" class="mut-function__stops">
      <table class="mut-stops-table">
        <caption>{{ t("Stops") }}</caption>
        <thead>
          <tr>
            <th>{{ t("Zoom") }}</th>
            <th>{{ t("Input value") }}</th>
            <th>{{ t("Output value") }}</th>
            <th aria-hidden="true"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(stop, idx) in stops" :key="rowKeys[idx] ?? idx">
            <td>
              <NumberInput
                :model-value="stopZoom(stop)"
                :min="0"
                :max="22"
                :aria-label="`${label} ${t('Zoom')} ${idx + 1}`"
                @update:model-value="(value) => onZoomChange(idx, value)"
              />
            </td>
            <td>
              <input
                v-if="currentType === 'categorical'"
                class="mut-input"
                type="text"
                :value="stopText(stop)"
                :aria-label="`${label} ${t('Input value')} ${idx + 1}`"
                @change="onCategoricalValueChange(idx, $event)"
              />
              <NumberInput
                v-else
                :model-value="typeof stopLevel(stop) === 'number' ? stopLevel(stop) as number : undefined"
                :aria-label="`${label} ${t('Input value')} ${idx + 1}`"
                @update:model-value="(value) => onDataValueChange(idx, value)"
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
      <button v-if="stops" type="button" class="mut-btn" @click="onAddStop"><Icon name="plus" :size="14" /> {{ t("Add stop") }}</button>
      <button
        type="button"
        class="mut-btn"
        data-wd-key="convert-to-expression"
        @click="emit('convert-to-expression')"
      >ƒ(x) {{ t("Convert to expression") }}</button>
    </div>
  </fieldset>
</template>