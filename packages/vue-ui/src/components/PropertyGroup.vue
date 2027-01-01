<script setup lang="ts">
import { computed } from "vue";
import { getFieldSpec, getPropertyValue } from "@maputnik/core";
import type { MappedLayerErrors, StyleLayer } from "@maputnik/core";
import FieldFunction from "./FieldFunction.vue";
import { useCordis } from "../context";
import { useSpecState } from "../composables/useSpecState";

/**
 * 一个属性分组（例如 fill 的 paint 属性）的字段列表（对应 React 版 PropertyGroup.tsx）。
 * 字段定义来自 SpecService（ctx.spec），值来自当前图层。
 */
const props = defineProps<{
  layer: StyleLayer;
  groupFields: string[];
  errors?: MappedLayerErrors;
  highlightQuery?: string;
  propertyOptions?: string[];
}>();

const emit = defineEmits<{
  (e: "change", group: "paint" | "layout", property: string, value: unknown): void;
}>();

const ctx = useCordis();
const { spec } = useSpecState(ctx);

const fields = computed(() => props.groupFields.map((fieldName) => {
  const { value, group } = getPropertyValue(props.layer as any, fieldName);
  return {
    fieldName,
    fieldType: group,
    value,
    fieldSpec: getFieldSpec(spec.value, props.layer.type, fieldName),
  };
}));
</script>

<template>
  <div class="mut-property-group">
    <FieldFunction
      v-for="field in fields"
      :key="field.fieldName"
      :field-name="field.fieldName"
      :field-type="field.fieldType"
      :field-spec="field.fieldSpec"
      :model-value="field.value"
      :errors="errors"
      :highlight-query="highlightQuery ?? ''"
      :property-options="propertyOptions ?? []"
      @update:model-value="(value) => emit('change', field.fieldType, field.fieldName, value)"
    />
  </div>
</template>