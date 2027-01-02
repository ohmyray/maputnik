<script setup lang="ts">
import { computed, ref } from "vue";
import {
  formatGlobalStateValue,
  getGlobalStateVariables,
  isPlainObject,
  parseGlobalStateValue,
  styleSpec,
  type GlobalStateVariable,
} from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import Icon from "../Icon.vue";
import SpecDoc from "../SpecDoc.vue";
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
const stateRootInvalid = computed(() => (
  state.style.value.state !== undefined && !isPlainObject(state.style.value.state)
));
const invalidStateKeys = computed<string[]>(() => {
  const raw = state.style.value.state;
  if (!isPlainObject(raw)) return [];
  return Object.entries(raw)
    .filter(([, value]) => !isPlainObject(value))
    .map(([key]) => key);
});
const stateSpec = styleSpec.$root?.state ?? {};
const keyError = ref("");

function commit(next: GlobalStateVariable[]) {
  ctx.style.setGlobalStateVariables(next);
}

function addVariable() {
  keyError.value = "";
  const existing = new Set(variables.value.map(item => item.key));
  let index = 1;
  let key = `key${index}`;
  while (existing.has(key)) key = `key${++index}`;
  commit([...variables.value, { key, value: "value" }]);
}

function rename(index: number, event: Event) {
  const input = event.target as HTMLInputElement;
  const key = input.value.trim();
  const current = variables.value[index]?.key ?? "";
  if (key === "") {
    keyError.value = t("Global state variable key cannot be empty");
    input.value = current;
    return;
  }
  if (variables.value.some((item, itemIndex) => itemIndex !== index && item.key === key)) {
    keyError.value = t("A global state variable with this key already exists");
    input.value = current;
    return;
  }
  keyError.value = "";
  if (key === current) {
    input.value = key;
    return;
  }
  const next = variables.value.map(item => ({ ...item }));
  next[index].key = key;
  commit(next);
}

function setValue(index: number, event: Event) {
  const next = variables.value.map(item => ({ ...item }));
  next[index].value = parseGlobalStateValue((event.target as HTMLInputElement).value);
  commit(next);
}

function remove(index: number) {
  keyError.value = "";
  const next = variables.value.filter((_, i) => i !== index);
  commit(next);
}
</script>

<template>
  <ModalShell title="Global State Variables" data-wd-key="modal:global-state" size="md" @close="emit('close')">
    <p
      v-if="stateRootInvalid"
      class="mut-modal-error maputnik-modal-error"
      role="alert"
      data-wd-key="modal:global-state.invalid-root"
    >{{ t("Style state structure is invalid (expected an object). Adding a variable rebuilds the state; you can also fix it in the code editor.") }}</p>
    <p
      v-if="invalidStateKeys.length > 0"
      class="mut-modal-error maputnik-modal-error"
      role="alert"
      data-wd-key="modal:global-state.invalid-entries"
    >{{ t("Some global state variables are invalid (expected an object): {keys}. Adding or editing a variable rebuilds the state and removes invalid entries; you can also fix them in the code editor.", { keys: invalidStateKeys.join(", ") }) }}</p>
    <div v-if="variables.length === 0" class="mut-state-empty">
      <p class="mut-empty">
        {{ t("No global state variables defined. Add variables to create reusable values in your style.") }}
      </p>
      <div class="mut-doc-inline">
        <SpecDoc
          :field-spec="stateSpec"
          :doc-override="t('An object used to define default values when using the global-state expression.')"
        />
      </div>
    </div>
    <p v-if="keyError" class="mut-modal-error maputnik-modal-error" role="alert" data-wd-key="global-state-error">{{ keyError }}</p>
    <div v-for="(variable, index) in variables" :key="index" class="mut-state-row" :data-wd-key="`global-state-row:${index}`">
      <input
        class="mut-input mut-input--mono"
        type="text"
        :value="variable.key"
        :aria-label="`${t('Key')} ${index + 1}`"
        :data-wd-key="`global-state-variable-key:${index}`"
        @change="rename(index, $event)"
      />
      <input
        class="mut-input mut-input--mono"
        type="text"
        :value="formatGlobalStateValue(variable.value)"
        :aria-label="`${t('Value')} ${index + 1}`"
        :data-wd-key="`global-state-variable-value:${index}`"
        @change="setValue(index, $event)"
      />
      <button
        type="button"
        class="mut-icon-btn mut-icon-btn--danger"
        :aria-label="`${t('Remove variable')} ${index + 1}`"
        :title="`${t('Remove variable')} ${index + 1}`"
        data-wd-key="global-state-remove-variable"
        @click="remove(index)"
      ><Icon name="x" :size="14" /></button>
    </div>
    <template #footer>
      <div class="mut-modal-footer-bar">
        <span class="mut-modal-footer-bar__summary" data-wd-key="global-state-count">
          {{ variables.length }} {{ t("variables") }}
        </span>
        <button type="button" class="mut-btn mut-btn--primary" data-wd-key="global-state-add-variable" @click="addVariable">
          <Icon name="plus" :size="14" />
          {{ t("Add Variable") }}
        </button>
      </div>
    </template>
  </ModalShell>
</template>