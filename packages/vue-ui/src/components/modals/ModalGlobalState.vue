<script setup lang="ts">
import { computed } from "vue";
import {
  formatGlobalStateValue,
  getGlobalStateVariables,
  parseGlobalStateValue,
  type GlobalStateVariable,
} from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";

/**
 * 全局状态变量弹窗（对应 React 版 ModalGlobalState.tsx）：
 * 增删改样式顶层 `state` 对象（`{ key: { default: value } }`）。
 */
const emit = defineEmits<{ (e: "close"): void }>();

const ctx = useCordis();
const state = useStyleState(ctx);
const variables = computed<GlobalStateVariable[]>(() => getGlobalStateVariables(state.style.value));

function commit(next: GlobalStateVariable[]) {
  ctx.style.setGlobalStateVariables(next);
}

function addVariable() {
  const base = "variable";
  let key = base;
  let index = 1;
  const existing = new Set(variables.value.map(item => item.key));
  while (existing.has(key)) key = `${base}-${++index}`;
  commit([...variables.value, { key, value: "" }]);
}

function rename(index: number, event: Event) {
  const next = variables.value.map(item => ({ ...item }));
  next[index].key = (event.target as HTMLInputElement).value;
  commit(next);
}

function setValue(index: number, event: Event) {
  const next = variables.value.map(item => ({ ...item }));
  next[index].value = parseGlobalStateValue((event.target as HTMLInputElement).value);
  commit(next);
}

function remove(index: number) {
  const next = variables.value.filter((_, i) => i !== index);
  commit(next);
}
</script>

<template>
  <ModalShell title="Global State Variables" data-wd-key="modal:global-state" size="md" @close="emit('close')">
    <p v-if="variables.length === 0" class="mut-empty">{{ t("No global state variables") }}</p>
    <div v-for="(variable, index) in variables" :key="index" class="mut-state-row" :data-wd-key="`global-state-row:${index}`">
      <input
        class="mut-input mut-input--mono"
        type="text"
        :value="variable.key"
        :aria-label="`${t('Key')} ${index + 1}`"
        data-wd-key="global-state-key"
        @change="rename(index, $event)"
      />
      <input
        class="mut-input mut-input--mono"
        type="text"
        :value="formatGlobalStateValue(variable.value)"
        :aria-label="`${t('Value')} ${index + 1}`"
        data-wd-key="global-state-value"
        @change="setValue(index, $event)"
      />
      <button type="button" class="mut-icon-btn mut-icon-btn--danger" :aria-label="t('Remove')" data-wd-key="global-state-remove" @click="remove(index)">×</button>
    </div>
    <div class="mut-modal-actions">
      <button type="button" class="mut-btn mut-btn--primary" data-wd-key="global-state-add" @click="addVariable">
        + {{ t("Add variable") }}
      </button>
    </div>
  </ModalShell>
</template>