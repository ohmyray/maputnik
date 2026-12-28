<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { t } from "../../i18n";

/**
 * 通用弹窗外壳（对应 React 版 Modal.tsx）：
 * 遮罩 + 居中对话框 + 标题栏关闭按钮，支持 ESC 关闭与点击遮罩关闭。
 */
const props = withDefaults(defineProps<{
  title: string;
  size?: "sm" | "md" | "lg";
  dataWdKey?: string;
  closeOnBackdrop?: boolean;
}>(), {
  size: "md",
  closeOnBackdrop: true,
});

const emit = defineEmits<{
  (e: "close"): void;
}>();

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close");
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));

function onBackdrop() {
  if (props.closeOnBackdrop) emit("close");
}
</script>

<template>
  <div class="mut-modal-overlay" @click.self="onBackdrop">
    <section
      class="mut-modal"
      :class="`mut-modal--${size}`"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      :data-wd-key="dataWdKey"
    >
      <header class="mut-modal__header">
        <h2 class="mut-modal__title">{{ title }}</h2>
        <button
          type="button"
          class="mut-icon-btn mut-modal__close"
          :aria-label="t('Close')"
          :title="t('Close')"
          @click="emit('close')"
        >×</button>
      </header>
      <div class="mut-modal__body">
        <slot />
      </div>
      <footer v-if="$slots.footer" class="mut-modal__footer">
        <slot name="footer" />
      </footer>
    </section>
  </div>
</template>