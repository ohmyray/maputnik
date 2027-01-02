<script setup lang="ts">
import { computed } from "vue";
import { t } from "../i18n";

/**
 * 枚举输入（对应 React InputEnum）：
 * 选项不超过 3 个且所有标签长度之和不超过 20 时渲染原生单选框组，否则渲染下拉框。
 */
const props = defineProps<{
  modelValue?: string;
  options: Array<{ value: string; label: string }>;
  defaultValue?: string;
  /** 允许空值：畸形或未知值不回退到默认/首个选项，而是显示为未选择。 */
  allowEmpty?: boolean;
  ariaLabel?: string;
  dataWdKey?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const labelLength = computed(() => props.options.reduce((sum, option) => sum + option.label.length, 0));
const useRadios = computed(() => props.options.length <= 3 && labelLength.value <= 20);
const selectedValue = computed(() => {
  if (props.allowEmpty) {
    const current = props.modelValue;
    return typeof current === "string" && props.options.some(option => option.value === current) ? current : "";
  }
  return props.modelValue || props.defaultValue || props.options[0]?.value || "";
});
const groupName = `mut-enum-${Math.random().toString(36).slice(2, 9)}`;

function onRadioChange(value: string) {
  emit("update:modelValue", value);
}

function onSelectChange(event: Event) {
  emit("update:modelValue", (event.target as HTMLSelectElement).value);
}
</script>

<template>
  <fieldset
    v-if="useRadios"
    class="mut-enum-radio"
    :aria-label="ariaLabel"
    :data-wd-key="dataWdKey"
  >
    <label
      v-for="option in options"
      :key="option.value"
      class="mut-enum-radio__option"
      :class="{ 'is-selected': option.value === selectedValue }"
    >
      <input
        type="radio"
        :name="groupName"
        :value="option.value"
        :checked="option.value === selectedValue"
        @change="onRadioChange(option.value)"
      />
      <span>{{ option.label }}</span>
    </label>
  </fieldset>

  <select
    v-else
    class="mut-select"
    :value="selectedValue"
    :aria-label="ariaLabel"
    :data-wd-key="dataWdKey"
    @change="onSelectChange"
  >
    <option v-if="allowEmpty && selectedValue === ''" value="" disabled>{{ t("No value") }}</option>
    <option v-for="option in options" :key="option.value" :value="option.value">
      {{ option.label }}
    </option>
  </select>
</template>