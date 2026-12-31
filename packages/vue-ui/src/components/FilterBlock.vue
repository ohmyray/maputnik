<script setup lang="ts">
import Icon from "./Icon.vue";
import { t } from "../i18n";

defineEmits<{
  (e: "delete"): void;
}>();
</script>

<template>
  <div class="mut-filter-block">
    <div class="mut-filter-block__content">
      <slot />
    </div>
    <button
      type="button"
      class="mut-icon-btn mut-icon-btn--danger"
      :title="t('Delete filter block')"
      :aria-label="t('Delete filter block')"
      @click="$emit('delete')"
    ><Icon name="x" :size="14" /></button>
  </div>
</template>