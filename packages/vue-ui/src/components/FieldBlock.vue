<script setup lang="ts">
import { ref } from "vue";
import type { FieldSpec } from "@maputnik/core";
import SpecDoc from "./SpecDoc.vue";
import HighlightText from "./HighlightText.vue";
import { t } from "../i18n";

withDefaults(defineProps<{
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
</script>

<template>
  <div class="mut-field" :class="{ 'mut-field--error': !!error, 'mut-field--wide': wide }">
    <div v-if="label || $slots.actions" class="mut-field__head">
      <div class="mut-field__label">
        <span class="mut-field__label-text"><HighlightText :text="label" :query="highlightQuery" /></span>
        <code v-if="keyHint" class="mut-field__key"><HighlightText :text="keyHint" :query="highlightQuery" /></code>
        <button
          v-if="fieldSpec?.doc"
          type="button"
          class="mut-field__doc-btn"
          :class="{ 'is-active': showDoc }"
          :title="t('Show documentation')"
          :aria-label="showDoc ? 'close property documentation' : 'open property documentation'"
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
    <div v-if="error" class="mut-field__error" role="alert">{{ error }}</div>
    <div v-if="showDoc && fieldSpec?.doc" class="mut-field__doc">
      <SpecDoc :field-spec="fieldSpec" />
    </div>
  </div>
</template>