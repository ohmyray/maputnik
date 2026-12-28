<script setup lang="ts">
import { computed } from "vue";

/** 输入框 + datalist 自动补全（对应 React InputAutocomplete 的可自由输入建议形态）。 */
const props = withDefaults(defineProps<{
  modelValue?: unknown;
  options?: unknown[];
  ariaLabel?: string;
  dataWdKey?: string;
  mono?: boolean;
  placeholder?: string;
}>(), {
  options: () => [],
  mono: true,
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
}>();

const listId = `mut-autocomplete-${Math.random().toString(36).slice(2, 9)}`;
const text = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));
const optionValues = computed(() => props.options.map(option => String(option)));

function onChange(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  emit("update:modelValue", raw === "" ? undefined : raw);
}
</script>

<template>
  <div class="mut-autocomplete-input">
    <input
      class="mut-input"
      :class="{ 'mut-input--mono': mono }"
      type="text"
      :value="text"
      :list="optionValues.length ? listId : undefined"
      :aria-label="ariaLabel"
      :data-wd-key="dataWdKey"
      :placeholder="placeholder"
      spellcheck="false"
      @change="onChange"
    />
    <datalist v-if="optionValues.length" :id="listId">
      <option v-for="option in optionValues" :key="option" :value="option"></option>
    </datalist>
  </div>
</template>