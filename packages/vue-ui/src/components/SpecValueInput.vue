<script setup lang="ts">
import { computed, inject, onScopeDispose, shallowRef } from "vue";
import { capitalize, ICON_PROPERTIES, type FieldSpec, type SpriteInfo } from "@maputnik/core";
import FontListInput from "./FontListInput.vue";
import SpritePicker from "./SpritePicker.vue";
import JsonLiteralInput from "./JsonLiteralInput.vue";
import { cordisContextKey } from "../context";
import { t } from "../i18n";

/**
 * 按样式规范里的属性类型渲染对应的字面量输入控件：
 * number / boolean / color / enum / string（可选带枚举建议） / text-font 字体栈 / 图标属性（带精灵预览） / 复杂 JSON 字面量。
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
const ariaLabel = computed(() => props.ariaLabel ?? props.fieldName ?? "value");
const isIconProperty = computed(() => !!props.fieldName && ICON_PROPERTIES.includes(props.fieldName));
const isFontProperty = computed(() => props.fieldName === "text-font");

const enumOptions = computed(() => {
  const values = props.fieldSpec?.values;
  if (!values) return [];
  if (Array.isArray(values)) {
    return values.map(value => ({ value: String(value), label: String(value) }));
  }
  return Object.keys(values).map(key => ({ value: key, label: capitalize(key) }));
});

const stringSuggestions = computed<string[]>(() => (
  Array.isArray(props.fieldSpec?.values)
    ? props.fieldSpec.values.map((value: unknown) => String(value))
    : []
));
const listId = `mut-datalist-${Math.random().toString(36).slice(2, 9)}`;

const hexValue = computed(() => {
  if (typeof props.modelValue === "string" && /^#[0-9a-fA-F]{3,8}$/.test(props.modelValue)) {
    return props.modelValue.length === 4 || props.modelValue.length === 5
      ? expandShortHex(props.modelValue)
      : props.modelValue.slice(0, 7);
  }
  return "#000000";
});

function expandShortHex(hex: string): string {
  const chars = hex.slice(1).split("");
  let out = "#";
  for (const char of chars.slice(0, 3)) out += char + char;
  return out;
}

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement).value;
}

function onNumberChange(event: Event) {
  const raw = inputValue(event);
  if (raw === "") {
    emit("update:modelValue", undefined);
    return;
  }
  const num = Number(raw);
  emit("update:modelValue", Number.isNaN(num) ? undefined : num);
}

function onTextChange(event: Event) {
  const raw = inputValue(event);
  emit("update:modelValue", raw === "" ? undefined : raw);
}

function onColorTextChange(event: Event) {
  const raw = inputValue(event);
  emit("update:modelValue", raw === "" ? undefined : raw);
}

function onColorPick(event: Event) {
  emit("update:modelValue", inputValue(event));
}

function onCheckboxChange(event: Event) {
  emit("update:modelValue", (event.target as HTMLInputElement).checked);
}

function onSelectChange(event: Event) {
  const raw = inputValue(event);
  emit("update:modelValue", raw === "" ? undefined : raw);
}

function onLiteralChange(value: unknown) {
  emit("update:modelValue", value);
}
</script>

<template>
  <FontListInput
    v-if="isFontProperty"
    :model-value="Array.isArray(modelValue) ? modelValue.map(String) : []"
    :fonts="stringSuggestions"
    :aria-label="ariaLabel"
    @update:model-value="onLiteralChange"
  />

  <SpritePicker
    v-else-if="isIconProperty"
    :model-value="typeof modelValue === 'string' ? modelValue : undefined"
    :sprites="spriteCatalog"
    :suggestions="stringSuggestions"
    :aria-label="ariaLabel"
    @update:model-value="onLiteralChange"
  />

  <template v-else-if="type === 'number'">
    <input
      class="mut-input mut-input--number"
      type="number"
      :value="modelValue ?? ''"
      :min="fieldSpec.minimum"
      :max="fieldSpec.maximum"
      :placeholder="fieldSpec.default !== undefined ? String(fieldSpec.default) : ''"
      :aria-label="ariaLabel"
      @change="onNumberChange"
    />
  </template>

  <template v-else-if="type === 'boolean'">
    <label class="mut-checkbox">
      <input
        type="checkbox"
        :checked="!!modelValue"
        :aria-label="ariaLabel"
        @change="onCheckboxChange"
      />
      <span>{{ modelValue ? "true" : "false" }}</span>
    </label>
  </template>

  <template v-else-if="type === 'enum'">
    <select
      class="mut-select"
      :value="modelValue ?? ''"
      :aria-label="ariaLabel"
      @change="onSelectChange"
    >
      <option value="">{{ t("No value") }}</option>
      <option v-for="option in enumOptions" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
  </template>

  <template v-else-if="type === 'color'">
    <div class="mut-color-input">
      <input
        class="mut-color-input__swatch"
        type="color"
        :value="hexValue"
        :aria-label="ariaLabel"
        @change="onColorPick"
      />
      <input
        class="mut-input mut-input--mono"
        type="text"
        :value="modelValue ?? ''"
        :placeholder="fieldSpec.default !== undefined ? String(fieldSpec.default) : ''"
        :aria-label="ariaLabel"
        spellcheck="false"
        @change="onColorTextChange"
      />
    </div>
  </template>

  <template v-else-if="type === 'string' || type === 'resolvedImage' || type === 'formatted'">
    <input
      class="mut-input"
      type="text"
      :value="modelValue ?? ''"
      :list="stringSuggestions.length ? listId : undefined"
      :placeholder="fieldSpec.default !== undefined ? String(fieldSpec.default) : t('No value')"
      :aria-label="ariaLabel"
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
</template>