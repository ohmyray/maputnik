<script setup lang="ts">
import { computed } from "vue";
import EnumInput from "./EnumInput.vue";
import { t } from "../i18n";
import { enumOptionLabel } from "../labels";
import NumberInput from "./NumberInput.vue";
import Icon from "./Icon.vue";

/**
 * variableAnchorOffsetCollection 输入（对应 React InputVariableAnchorOffsetCollection）：
 * 值结构为 `[anchor, [x, y], anchor, [x, y], ...]`，按行编辑锚点与二维偏移。
 */
const props = defineProps<{
  modelValue?: unknown;
  ariaLabel?: string;
  dataWdKey?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown[] | undefined): void;
}>();

const anchorOptions = computed(() => [
  "center", "left", "right", "top", "bottom",
  "top-left", "top-right", "bottom-left", "bottom-right",
].map(value => ({ value, label: enumOptionLabel(value) })));

const values = computed<any[]>(() => (Array.isArray(props.modelValue) ? props.modelValue : []));
const ariaLabelBase = computed(() => props.ariaLabel || t("Value"));

const rows = computed(() => {
  const list: Array<{ anchor: string; x: number; y: number }> = [];
  for (let index = 0; index < Math.floor(values.value.length / 2); index++) {
    const anchor = String(values.value[index * 2] ?? anchorOptions.value[0].value);
    const offset = Array.isArray(values.value[index * 2 + 1]) ? values.value[index * 2 + 1] : [0, 0];
    list.push({ anchor, x: Number(offset[0] ?? 0), y: Number(offset[1] ?? 0) });
  }
  return list;
});

function changeAnchor(rowIndex: number, anchor: string) {
  const next = values.value.slice();
  next[rowIndex * 2] = anchor;
  emit("update:modelValue", next);
}

function changeOffset(rowIndex: number, axis: 0 | 1, value: number | undefined) {
  const next = values.value.slice();
  const current = Array.isArray(next[rowIndex * 2 + 1]) ? next[rowIndex * 2 + 1].slice() : [0, 0];
  current[axis] = value ?? 0;
  next[rowIndex * 2 + 1] = current;
  emit("update:modelValue", next);
}

function addValue() {
  emit("update:modelValue", [...values.value, anchorOptions.value[0].value, [0, 0]]);
}

function deleteValue(rowIndex: number) {
  const next = values.value.slice();
  next.splice(rowIndex * 2, 2);
  emit("update:modelValue", next.length > 0 ? next : undefined);
}
</script>

<template>
  <div class="mut-anchor-offset" :data-wd-key="dataWdKey">
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="mut-anchor-offset__row"
      :data-wd-key="`anchor-offset-row:${index}`"
    >
      <EnumInput
        :model-value="row.anchor"
        :options="anchorOptions"
        :aria-label="t('{{label}} row {{row}} anchor', { label: ariaLabelBase, row: index + 1 })"
        @update:model-value="changeAnchor(index, $event)"
      />
      <NumberInput
        :model-value="row.x"
        :aria-label="t('{{label}} row {{row}} X offset', { label: ariaLabelBase, row: index + 1 })"
        @update:model-value="changeOffset(index, 0, $event)"
      />
      <NumberInput
        :model-value="row.y"
        :aria-label="t('{{label}} row {{row}} Y offset', { label: ariaLabelBase, row: index + 1 })"
        @update:model-value="changeOffset(index, 1, $event)"
      />
      <button
        type="button"
        class="mut-icon-btn mut-icon-btn--danger"
        :title="`${t('Remove array item')} ${index + 1}`"
        :aria-label="`${t('Remove array item')} ${index + 1}`"
        :data-wd-key="`anchor-offset-remove:${index}`"
        @click="deleteValue(index)"
      ><Icon name="x" :size="14" /></button>
    </div>
    <button type="button" class="mut-btn" data-wd-key="anchor-offset-add" @click="addValue">
      <Icon name="plus" :size="14" /> {{ t("Add value") }}
    </button>
  </div>
</template>