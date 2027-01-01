<script setup lang="ts">
import { computed } from "vue";
import Icon from "./Icon.vue";
import { t } from "../i18n";

const props = defineProps<{
  index?: number;
}>();

defineEmits<{
  (e: "delete"): void;
}>();

const deleteLabel = computed(() => (
  props.index !== undefined ? `${t("Delete filter block")} ${props.index + 1}` : t("Delete filter block")
));
</script>

<template>
  <div class="mut-filter-block">
    <div class="mut-filter-block__content">
      <slot />
    </div>
    <button
      type="button"
      class="mut-icon-btn mut-icon-btn--danger"
      :title="deleteLabel"
      :aria-label="deleteLabel"
      @click="$emit('delete')"
    ><Icon name="x" :size="14" /></button>
  </div>
</template>
