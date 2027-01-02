<script setup lang="ts">
import { computed, inject, onScopeDispose, shallowRef } from "vue";
import { ICON_PROPERTIES, labelFromFieldName, type FieldSpec, type SpriteInfo } from "@maputnik/core";
import FontListInput from "./FontListInput.vue";
import SpritePicker from "./SpritePicker.vue";
import JsonLiteralInput from "./JsonLiteralInput.vue";
import EnumInput from "./EnumInput.vue";
import ColorInput from "./ColorInput.vue";
import ArrayInput from "./ArrayInput.vue";
import DynamicArrayInput from "./DynamicArrayInput.vue";
import VariableAnchorOffsetCollectionInput from "./VariableAnchorOffsetCollectionInput.vue";
import NumberInput from "./NumberInput.vue";
import { cordisContextKey } from "../context";
import { t } from "../i18n";
import { enumOptionLabel } from "../labels";

/**
 * 按样式规范里的属性类型渲染对应的字面量输入控件（对应 React InputSpec）：
 * number / boolean / color / enum / string（可选带枚举建议） / text-font 字体栈 /
 * 图标属性（带精灵预览）/ array（定长或动态数组）/ numberArray / padding / colorArray /
 * variableAnchorOffsetCollection，其余复杂值退化为 JSON 字面量输入。
 */
const props = defineProps<{
  modelValue: unknown;
  fieldSpec: FieldSpec;
  fieldName?: string;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
}>();

const ctx = inject(cordisContextKey, null);
const spriteCatalog = shallowRef<SpriteInfo[]>(ctx ? ctx.spec.spriteCatalog : []);
if (ctx) {
  const off = ctx.on("spec/changed", () => {
    spriteCatalog.value = ctx.spec.spriteCatalog;
  });
  onScopeDispose(off);
}

const type = computed(() => props.fieldSpec?.type ?? "string");
const ariaLabel = computed(() => {
  if (props.ariaLabel) return props.ariaLabel;
  if (props.fieldName) return t(labelFromFieldName(props.fieldName));
  return t("Value");
});
const dataWdKey = computed(() => props.fieldName ? `spec-field-input:${props.fieldName}` : undefined);
const fieldWdKey = computed(() => props.fieldName ? `spec-field:${props.fieldName}` : undefined);
const booleanValue = computed(() => (
  props.modelValue === undefined ? props.fieldSpec?.default === true : props.modelValue === true
));
const isIconProperty = computed(() => !!props.fieldName && ICON_PROPERTIES.includes(props.fieldName));
const isFontProperty = computed(() => props.fieldName === "text-font");

const enumOptions = computed(() => {
  const values = props.fieldSpec?.values;
  if (!values) return [];
  if (Array.isArray(values)) {
    return values.map(value => ({ value: String(value), label: enumOptionLabel(String(value)) }));
  }
  return Object.keys(values).map(key => {
    if (props.fieldName === "visibility") {
      if (key === "visible") return { value: key, label: t("Show") };
      if (key === "none") return { value: key, label: t("Hide") };
    }
    return { value: key, label: enumOptionLabel(key) };
  });
});

const stringSuggestions = computed<string[]>(() => (
  Array.isArray(props.fieldSpec?.values)
    ? props.fieldSpec.values.map((value: unknown) => String(value))
    : []
));
const listId = `mut-datalist-${Math.random().toString(36).slice(2, 9)}`;

const arrayItemType = computed<"number" | "string">(() => (props.fieldSpec?.value === "number" ? "number" : "string"));
const arrayLength = computed(() => (typeof props.fieldSpec?.length === "number" ? props.fieldSpec.length : 0));
const dynamicArrayType = computed<"url" | "number" | "enum" | "string" | "color">(() => {
  const value = props.fieldSpec?.value;
  if (value === "number" || value === "enum" || value === "color" || value === "url") return value;
  return "string";
});
const dynamicArrayValue = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []));
const scalarAsArray = computed(() => {
  if (Array.isArray(props.modelValue)) return props.modelValue;
  return props.modelValue === undefined ? [] : [props.modelValue];
});

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement).value;
}

function onTextChange(event: Event) {
  const raw = inputValue(event);
  emit("update:modelValue", raw === "" ? undefined : raw);
}

function onCheckboxChange(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).checked);
}

function onLiteralChange(value: unknown) {
  emit("update:modelValue", value);
}
</script>

<template>
  <div class="mut-spec-field" :data-wd-key="fieldWdKey">
    <FontListInput
      v-if="isFontProperty"
      :model-value="modelValue === undefined ? undefined : Array.isArray(modelValue) ? modelValue : []"
      :default-value="Array.isArray(fieldSpec.default) ? fieldSpec.default.filter((font: unknown): font is string => typeof font === 'string') : undefined"
      :fonts="stringSuggestions"
      :aria-label="ariaLabel"
      :data-wd-key="dataWdKey"
      @update:model-value="onLiteralChange"
    />

    <SpritePicker
      v-else-if="isIconProperty"
      :model-value="typeof modelValue === 'string' ? modelValue : undefined"
      :sprites="spriteCatalog"
      :suggestions="stringSuggestions"
      :aria-label="ariaLabel"
      :data-wd-key="dataWdKey"
      @update:model-value="onLiteralChange"
    />

    <template v-else-if="type === 'number'">
      <NumberInput
        :model-value="typeof modelValue === 'number' ? modelValue : undefined"
        :default-value="typeof fieldSpec.default === 'number' ? fieldSpec.default : undefined"
        :min="fieldSpec.minimum"
        :max="fieldSpec.maximum"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
    </template>

    <template v-else-if="type === 'boolean'">
      <label class="mut-checkbox">
        <input
          type="checkbox"
          :checked="booleanValue"
          :aria-label="ariaLabel"
          :data-wd-key="dataWdKey"
          @change="onCheckboxChange"
        />
        <span>{{ booleanValue ? t("Yes") : t("No") }}</span>
      </label>
    </template>

    <template v-else-if="type === 'enum'">
      <EnumInput
        :model-value="typeof modelValue === 'string' ? modelValue : undefined"
        :default-value="typeof fieldSpec.default === 'string' ? fieldSpec.default : undefined"
        :options="enumOptions"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
    </template>

    <template v-else-if="type === 'color'">
      <ColorInput
        :model-value="modelValue"
        :default-value="fieldSpec.default"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
    </template>

    <template v-else-if="type === 'array'">
      <ArrayInput
        v-if="arrayLength > 0"
        :model-value="modelValue"
        :length="arrayLength"
        :type="arrayItemType"
        :default-value="Array.isArray(fieldSpec.default) ? fieldSpec.default : undefined"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
      <DynamicArrayInput
        v-else
        :model-value="dynamicArrayValue"
        :type="dynamicArrayType"
        :field-spec="fieldSpec"
        :default-value="Array.isArray(fieldSpec.default) ? fieldSpec.default : undefined"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
    </template>

    <template v-else-if="type === 'numberArray' || type === 'padding'">
      <DynamicArrayInput
        :model-value="scalarAsArray"
        type="number"
        :field-spec="fieldSpec"
        :default-value="Array.isArray(fieldSpec.default) ? fieldSpec.default : undefined"
        :max-length="type === 'padding' ? 4 : undefined"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
    </template>

    <template v-else-if="type === 'colorArray'">
      <DynamicArrayInput
        :model-value="scalarAsArray"
        type="color"
        :field-spec="fieldSpec"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
    </template>

    <template v-else-if="type === 'variableAnchorOffsetCollection'">
      <VariableAnchorOffsetCollectionInput
        :model-value="modelValue"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @update:model-value="onLiteralChange"
      />
    </template>

    <template v-else-if="type === 'string' || type === 'resolvedImage' || type === 'formatted'">
      <input
        class="mut-input"
        type="text"
        :value="typeof modelValue === 'string' ? modelValue : ''"
        :list="stringSuggestions.length ? listId : undefined"
        :placeholder="fieldSpec.default !== undefined ? String(fieldSpec.default) : t('No value')"
        :aria-label="ariaLabel"
        :data-wd-key="dataWdKey"
        @change="onTextChange"
      />
      <datalist v-if="stringSuggestions.length" :id="listId">
        <option v-for="suggestion in stringSuggestions" :key="suggestion" :value="suggestion"></option>
      </datalist>
    </template>

    <template v-else>
      <JsonLiteralInput
        :model-value="modelValue"
        :aria-label="ariaLabel"
        @update:model-value="onLiteralChange"
      />
    </template>
  </div>
</template>
