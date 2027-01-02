<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { FieldSpec } from "@maputnik/core";
import SpecDoc from "./SpecDoc.vue";
import HighlightText from "./HighlightText.vue";
import { t } from "../i18n";
import { formatStyleErrorMessage } from "../style-error";

const props = withDefaults(defineProps<{
  label?: string;
  fieldSpec?: FieldSpec;
  error?: string;
  wide?: boolean;
  highlightQuery?: string;
  keyHint?: string;
}>(), {
  wide: false,
  highlightQuery: "",
  keyHint: "",
});

const showDoc = ref(false);
const displayError = computed(() => props.error ? formatStyleErrorMessage(props.error) : "");
const docButtonLabel = computed(() => {
  const base = showDoc.value ? t("Close property documentation") : t("Open property documentation");
  return props.label ? `${base}：${props.label}` : base;
});
const instance = getCurrentInstance();
const labelId = `mut-field-label-${instance?.uid ?? 0}`;
const rootEl = ref<HTMLElement | null>(null);

/**
 * 为字段主体中没有显式无障碍标签的 input/select/textarea 自动关联可见标签
 * （aria-labelledby）。已有 aria-label / aria-labelledby、或已被外层 <label>
 * 包裹（如复选框）的控件保持原样；动态插入的控件也由 MutationObserver 补齐。
 */
function bindFieldLabels() {
  const root = rootEl.value;
  if (!root || !props.label) return;
  const labelEl = root.querySelector<HTMLElement>(".mut-field__label-text");
  if (!labelEl) return;
  if (!labelEl.id) labelEl.id = labelId;
  const body = root.querySelector<HTMLElement>(".mut-field__body");
  if (!body) return;
  const controls = body.querySelectorAll<HTMLElement>("input, select, textarea");
  for (const control of Array.from(controls)) {
    if (control.getAttribute("type") === "hidden") continue;
    if (control.hasAttribute("aria-label") || control.hasAttribute("aria-labelledby")) continue;
    if (control.closest("label")) continue;
    control.setAttribute("aria-labelledby", labelEl.id);
  }
}

let labelObserver: MutationObserver | null = null;

onMounted(() => {
  bindFieldLabels();
  if (typeof MutationObserver !== "undefined" && rootEl.value) {
    labelObserver = new MutationObserver(() => bindFieldLabels());
    labelObserver.observe(rootEl.value, { childList: true, subtree: true });
  }
});

onBeforeUnmount(() => {
  labelObserver?.disconnect();
  labelObserver = null;
});

watch(() => props.label, () => bindFieldLabels());
</script>

<template>
  <div ref="rootEl" class="mut-field" :class="{ 'mut-field--error': !!error, 'mut-field--wide': wide }">
    <div v-if="label || $slots.actions" class="mut-field__head">
      <div class="mut-field__label">
        <span :id="props.label ? labelId : undefined" class="mut-field__label-text"><HighlightText :text="label" :query="highlightQuery" /></span>
        <code v-if="keyHint" class="mut-field__key"><HighlightText :text="keyHint" :query="highlightQuery" /></code>
        <button
          v-if="fieldSpec?.doc"
          type="button"
          class="mut-field__doc-btn"
          :class="{ 'is-active': showDoc }"
          :title="docButtonLabel"
          :aria-label="docButtonLabel"
          :aria-expanded="showDoc"
          :data-wd-key="`field-doc-button-${label}`"
          @click="showDoc = !showDoc"
        >?</button>
      </div>
      <div v-if="$slots.actions" class="mut-field__actions">
        <slot name="actions" />
      </div>
    </div>
    <div class="mut-field__body">
      <slot />
    </div>
    <div v-if="displayError" class="mut-field__error" role="alert">{{ displayError }}</div>
    <div v-if="showDoc && fieldSpec?.doc" class="mut-field__doc">
      <SpecDoc :field-spec="fieldSpec" />
    </div>
  </div>
</template>