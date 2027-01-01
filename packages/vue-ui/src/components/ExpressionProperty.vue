<script setup lang="ts">
import { computed } from "vue";
import { labelFromFieldName } from "@maputnik/core";
import type { FieldSpec, MappedLayerErrors } from "@maputnik/core";
import FieldBlock from "./FieldBlock.vue";
import JsonCodeEditor from "./JsonCodeEditor.vue";
import Icon from "./Icon.vue";
import { useCordis } from "../context";
import { t } from "../i18n";

/**
 * 表达式属性编辑器（对应 React 版 ExpressionProperty.tsx）：
 * 展示属性标签、撤销/删除按钮和带表达式校验的代码编辑器。
 * 另外会读取 `ctx.ui.expressionPresets`，把 Cordis 插件注册的表达式预设渲染为快捷按钮。
 */
const props = withDefaults(defineProps<{
  fieldName: string;
  fieldType?: string;
  fieldSpec: FieldSpec;
  modelValue: unknown;
  errors?: MappedLayerErrors;
  canUndo?: boolean;
  undoable?: boolean;
  highlightQuery?: string;
}>(), {
  errors: () => ({}),
  canUndo: false,
  undoable: false,
});

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
  (e: "undo"): void;
  (e: "delete"): void;
  (e: "focus"): void;
  (e: "blur"): void;
}>();

const ctx = useCordis();
const presets = computed(() => (
  ctx.ui.expressionPresets.filter(preset => !preset.supports || preset.supports(props.fieldSpec))
));

const label = computed(() => t(labelFromFieldName(props.fieldName)));
const errorMessage = computed(() => {
  const key = props.fieldType ? `${props.fieldType}.${props.fieldName}` : props.fieldName;
  return props.errors?.[key]?.message;
});

function applyPreset(build: (fieldSpec: FieldSpec) => unknown) {
  emit("update:modelValue", build(props.fieldSpec));
}
</script>

<template>
  <FieldBlock
    :label="label"
    :field-spec="fieldSpec"
    :error="errorMessage"
    :highlight-query="highlightQuery ?? ''"
    :key-hint="highlightQuery ? fieldName : ''"
    wide
  >
    <template #actions>
      <button
        v-if="undoable"
        type="button"
        class="mut-icon-btn"
        :disabled="!canUndo"
        :title="t('Revert from expression')"
        :aria-label="t('Revert from expression')"
        data-wd-key="undo-expression"
        @click="emit('undo')"
      ><Icon name="rotate-ccw" :size="14" /></button>
      <button
        type="button"
        class="mut-icon-btn"
        :title="t('Delete expression')"
        :aria-label="t('Delete expression')"
        data-wd-key="delete-expression"
        @click="emit('delete')"
      ><Icon name="x" :size="14" /></button>
    </template>

    <JsonCodeEditor
      class="mut-expression-editor"
      lint-type="expression"
      :aria-label="label"
      :field-spec="fieldSpec"
      :model-value="modelValue"
      @update:model-value="(value) => emit('update:modelValue', value)"
      @focus="emit('focus')"
      @blur="emit('blur')"
    />

    <div v-if="presets.length" class="mut-expression-presets">
      <span class="mut-expression-presets__label">{{ t("Expression presets") }}:</span>
      <button
        v-for="preset in presets"
        :key="preset.id"
        type="button"
        class="mut-chip"
        :title="preset.description ?? preset.title"
        @click="applyPreset(preset.build)"
      >{{ preset.title }}</button>
    </div>
  </FieldBlock>
</template>