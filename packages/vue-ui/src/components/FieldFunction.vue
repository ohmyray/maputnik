<script setup lang="ts">
import { computed, ref } from "vue";
import {
  canUndoExpression,
  deleteExpression,
  getDataType,
  isDeepEqual,
  isGetExpression,
  isLiteralExpression,
  labelFromFieldName,
  makeDataFunction,
  makeElevationFunction,
  makeExpression,
  makeZoomFunction,
  undoExpression,
} from "@maputnik/core";
import type { FieldSpec, MappedLayerErrors } from "@maputnik/core";
import FieldBlock from "./FieldBlock.vue";
import FunctionButtons from "./FunctionButtons.vue";
import SpecValueInput from "./SpecValueInput.vue";
import ExpressionProperty from "./ExpressionProperty.vue";
import ZoomFunctionPanel from "./ZoomFunctionPanel.vue";
import DataFunctionPanel from "./DataFunctionPanel.vue";
import { t } from "../i18n";

/**
 * 单个样式属性的编辑入口（对应 React 版 FieldFunction.tsx）：
 * 根据当前值的形态分派到字面量输入 / zoom 函数面板 / 数据函数面板 / 表达式编辑器，
 * 并在它们之间提供“一键转换”能力（转换逻辑全部来自 @maputnik/core）。
 */
const props = defineProps<{
  fieldName: string;
  fieldType: string;
  fieldSpec: FieldSpec;
  modelValue: unknown;
  errors?: MappedLayerErrors;
  highlightQuery?: string;
  /** 当前图层 source 的属性名候选，透传给数据函数面板做自动补全 */
  propertyOptions?: string[];
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
}>();

// 表达式编辑器保持挂载（不在输入过程中切走），其它形态按当前值实时判断
const isEditing = ref(false);
const dataType = computed(() => (
  isEditing.value ? "expression" : getDataType(props.modelValue, props.fieldSpec)
));

const label = computed(() => t(labelFromFieldName(props.fieldName)));
const errorMessage = computed(() => props.errors?.[`${props.fieldType}.${props.fieldName}`]?.message);
const modified = computed(() => !isDeepEqual(props.modelValue, props.fieldSpec?.default));
const canUndo = computed(() => canUndoExpression(props.modelValue, props.fieldSpec));

function onChange(value: unknown) {
  emit("update:modelValue", value);
}

function makeZoom() {
  emit("update:modelValue", makeZoomFunction(props.modelValue, props.fieldSpec));
}

function makeData(targetType?: string) {
  emit(
    "update:modelValue",
    makeDataFunction(props.modelValue, props.fieldSpec, typeof targetType === "string" ? targetType : undefined),
  );
}

function makeExpr() {
  emit("update:modelValue", makeExpression(props.modelValue, props.fieldSpec));
}

function makeElevation() {
  emit("update:modelValue", makeElevationFunction());
}

function undoExpr() {
  // 与 React 版一致：只有字面量 / get 表达式可还原；还原结果本身可以是 undefined
  // （例如无默认值属性上的 ["literal", undefined]），不能用 undefined 作为失败哨兵丢弃事件。
  if (!isGetExpression(props.modelValue) && !isLiteralExpression(props.modelValue)) {
    return;
  }
  isEditing.value = false;
  emit("update:modelValue", undoExpression(props.modelValue));
}

function deleteExpr() {
  isEditing.value = false;
  emit("update:modelValue", deleteExpression(props.fieldSpec));
}

function onFocus() {
  isEditing.value = true;
}

function onBlur() {
  isEditing.value = false;
}
</script>

<template>
  <div
    class="mut-field-function"
    :class="{ 'is-modified': modified }"
    :data-wd-key="`spec-field-container:${fieldName}`"
  >
    <ExpressionProperty
      v-if="dataType === 'expression'"
      :field-name="fieldName"
      :field-type="fieldType"
      :field-spec="fieldSpec"
      :model-value="modelValue"
      :errors="errors"
      :highlight-query="highlightQuery ?? ''"
      :can-undo="canUndo"
      undoable
      @update:model-value="onChange"
      @undo="undoExpr"
      @delete="deleteExpr"
      @focus="onFocus"
      @blur="onBlur"
    />

    <ZoomFunctionPanel
      v-else-if="dataType === 'zoom_function'"
      :field-name="fieldName"
      :field-type="fieldType"
      :field-spec="fieldSpec"
      :model-value="modelValue as any"
      :highlight-query="highlightQuery ?? ''"
      :error="errorMessage"
      @update:model-value="onChange"
      @convert-to-data="makeData"
      @convert-to-expression="makeExpr"
    />

    <DataFunctionPanel
      v-else-if="dataType === 'data_function'"
      :field-name="fieldName"
      :field-type="fieldType"
      :field-spec="fieldSpec"
      :model-value="modelValue as any"
      :highlight-query="highlightQuery ?? ''"
      :property-options="propertyOptions ?? []"
      :error="errorMessage"
      @update:model-value="onChange"
      @convert-to-expression="makeExpr"
    />

    <FieldBlock
      v-else
      :label="label"
      :field-spec="fieldSpec"
      :error="errorMessage"
      :highlight-query="highlightQuery ?? ''"
      :key-hint="highlightQuery ? fieldName : ''"
    >
      <template #actions>
        <FunctionButtons
          :field-spec="fieldSpec"
          @zoom="makeZoom"
          @data="makeData"
          @expression="makeExpr"
          @elevation="makeElevation"
        />
      </template>
      <SpecValueInput
        :model-value="modelValue"
        :field-spec="fieldSpec"
        :field-name="fieldName"
        @update:model-value="onChange"
      />
    </FieldBlock>
  </div>
</template>