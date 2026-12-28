<script setup lang="ts">
import { computed } from "vue";
import {
  addStop,
  changeFunctionBase,
  deleteStop,
  getZoomFunctionTypes,
  labelFromFieldName,
  setZoomStop,
  styleSpec,
} from "@maputnik/core";
import type { FieldSpec, ZoomFunctionValue } from "@maputnik/core";
import SpecValueInput from "./SpecValueInput.vue";
import { t } from "../i18n";

/**
 * zoom 函数面板（对应 React 版 ZoomProperty.tsx）：
 * 选择函数类型、编辑 base、增删改 zoom 停靠点、转换为表达式。
 */
const props = defineProps<{
  fieldName: string;
  fieldType?: string;
  fieldSpec: FieldSpec;
  modelValue: ZoomFunctionValue;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
  (e: "convert-to-data", type: string): void;
  (e: "convert-to-expression"): void;
}>();

const baseSpec = styleSpec["function"].base as FieldSpec;
const functionTypes = computed(() => getZoomFunctionTypes(props.fieldSpec));
const label = computed(() => t(labelFromFieldName(props.fieldName)));
const stops = computed(() => props.modelValue?.stops ?? []);

function onTypeChange(event: Event) {
  const type = (event.target as HTMLSelectElement).value;
  if (type !== "interpolate") {
    emit("convert-to-data", type);
  }
}

function onBaseChange(value: unknown) {
  emit("update:modelValue", changeFunctionBase(props.modelValue, value === undefined ? undefined : Number(value)));
}

function onZoomChange(idx: number, event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  const zoom = raw === "" ? undefined : Number(raw);
  emit("update:modelValue", setZoomStop(props.modelValue, idx, zoom, stops.value[idx][1]));
}

function onOutputChange(idx: number, value: unknown) {
  emit("update:modelValue", setZoomStop(props.modelValue, idx, stops.value[idx][0], value));
}

function onDeleteStop(idx: number) {
  emit("update:modelValue", deleteStop(props.modelValue, idx));
}

function onAddStop() {
  emit("update:modelValue", addStop(props.modelValue));
}
</script>

<template>
  <fieldset class="mut-function">
    <legend>{{ label }}</legend>

    <div class="mut-function__row">
      <label class="mut-function__label">{{ t("Function") }}</label>
      <select
        class="mut-select"
        :value="'interpolate'"
        :aria-label="t('Function')"
        data-wd-key="function-type"
        @change="onTypeChange"
      >
        <option v-for="type in functionTypes" :key="type" :value="type">{{ type }}</option>
      </select>
    </div>

    <div class="mut-function__row">
      <label class="mut-function__label">{{ t("Base") }}</label>
      <SpecValueInput
        :model-value="modelValue.base"
        :field-spec="baseSpec"
        field-name="base"
        :aria-label="t('Base')"
        data-wd-key="function-base"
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
          <tr v-for="(stop, idx) in stops" :key="idx">
            <td>
              <input
                class="mut-input mut-input--number"
                type="number"
                min="0"
                max="22"
                :value="stop[0] ?? ''"
                :aria-label="`${label} ${t('Zoom')} ${idx + 1}`"
                @change="onZoomChange(idx, $event)"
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
              >✕</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mut-function__toolbox">
      <button type="button" class="mut-btn" @click="onAddStop">＋ {{ t("Add stop") }}</button>
      <button
        type="button"
        class="mut-btn"
        data-wd-key="convert-to-expression"
        @click="emit('convert-to-expression')"
      >ƒ(x) {{ t("Convert to expression") }}</button>
    </div>
  </fieldset>
</template>