<script setup lang="ts">
import { computed } from "vue";
import EnumInput from "./EnumInput.vue";
import { t } from "../i18n";

/**
 * variableAnchorOffsetCollection 输入（对应 React InputVariableAnchorOffsetCollection）：
 * 值结构为 `[anchor, [x, y], anchor, [x, y], ...]`，按行编辑锚点与二维偏移。
 */
const props = defineProps<{
  modelValue?: unknown;
  ariaLabel?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown[] | undefined): void;
}>();

const anchorOptions = [
  "center", "left", "right", "top", "bottom",
  "top-left", "top-right", "bottom-left", "bottom-right",
].map(value => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }));

const values = computed<any[]>(() => (Array.isArray(props.modelValue) ? props.modelValue : []));

const rows = computed(() => {
  const list: Array<{ anchor: string; x: number; y: number }> = [];
  for (let index = 0; index < Math.floor(values.value.length / 2); index++) {
    const anchor = String(values.value[index * 2] ?? anchorOptions[0].value);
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

function changeOffset(rowIndex: number, axis: 0 | 1, raw: string) {
  const next = values.value.slice();
  const current = Array.isArray(next[rowIndex * 2 + 1]) ? next[rowIndex * 2 + 1].slice() : [0, 0];
  current[axis] = raw === "" ? 0 : Number(raw);
  next[rowIndex * 2 + 1] = current;
  emit("update:modelValue", next);
}

function onOffsetInput(rowIndex: number, axis: 0 | 1, event: Event) {
  changeOffset(rowIndex, axis, (event.target as HTMLInputElement).value);
}

function addValue() {
  emit("update:modelValue", [...values.value, anchorOptions[0].value, [0, 0]]);
}

function deleteValue(rowIndex: number) {
  const next = values.value.slice();
  next.splice(rowIndex * 2, 2);
  emit("update:modelValue", next.length > 0 ? next : undefined);
}
</script>

<template>
  <div class="mut-anchor-offset">
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="mut-anchor-offset__row"
      :data-wd-key="`anchor-offset-row:${index}`"
    >
      <EnumInput
        :model-value="row.anchor"
        :options="anchorOptions"
        :aria-label="`${ariaLabel ?? 'value'} row ${index + 1} anchor`"
        @update:model-value="changeAnchor(index, $event)"
      />
      <input
        class="mut-input mut-input--number"
        type="number"
        :value="row.x"
        :aria-label="`${ariaLabel ?? 'value'} row ${index + 1} X offset`"
        @change="onOffsetInput(index, 0, $event)"
      />
      <input
        class="mut-input mut-input--number"
        type="number"
        :value="row.y"
        :aria-label="`${ariaLabel ?? 'value'} row ${index + 1} Y offset`"
        @change="onOffsetInput(index, 1, $event)"
      />
      <button
        type="button"
        class="mut-icon-btn mut-icon-btn--danger"
        :title="t('Remove array item')"
        :aria-label="t('Remove array item')"
        :data-wd-key="`anchor-offset-remove:${index}`"
        @click="deleteValue(index)"
      >×</button>
    </div>
    <button type="button" class="mut-btn" data-wd-key="anchor-offset-add" @click="addValue">
      + {{ t("Add value") }}
    </button>
  </div>
</template>