<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import Icon from "../Icon.vue";
import { t } from "../../i18n";

/**
 * 通用弹窗外壳（对应 React 版 Modal.tsx）：
 * 遮罩 + 居中对话框 + 标题栏关闭按钮，支持 ESC 关闭与点击遮罩关闭；
 * 打开时把焦点移入对话框、Tab/Shift+Tab 在弹窗内循环，关闭后归还焦点。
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

/** 弹窗标题与 React 版一样通过 t() 本地化（调用方传入英文 key）。 */
const displayTitle = computed(() => t(props.title));
const closeButtonWdKey = computed(() => (props.dataWdKey ? `${props.dataWdKey}.close-modal` : undefined));
const dialogRef = ref<HTMLElement | null>(null);
let previousFocus: HTMLElement | null = null;

function focusableElements(): HTMLElement[] {
  const root = dialogRef.value;
  if (!root) return [];
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",");
  return Array.from(root.querySelectorAll<HTMLElement>(selector))
    .filter((el) => !el.hasAttribute("hidden") && el.getAttribute("aria-hidden") !== "true");
}

function onKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented) return;
  if (event.key === "Escape") {
    emit("close");
    return;
  }
  if (event.key !== "Tab" || typeof document === "undefined") return;

  const root = dialogRef.value;
  if (!root) return;

  // 多个弹窗叠加时只有最上层弹窗负责焦点循环
  const dialogs = document.querySelectorAll<HTMLElement>(".mut-modal-overlay .mut-modal");
  if (dialogs.length > 0 && dialogs[dialogs.length - 1] !== root) return;

  const items = focusableElements();
  if (items.length === 0) {
    event.preventDefault();
    root.focus();
    return;
  }

  const active = document.activeElement as HTMLElement | null;
  if (!active || !root.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? items[items.length - 1] : items[0]).focus();
    return;
  }

  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && (active === first || active === root)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

onMounted(() => {
  previousFocus = typeof document !== "undefined" ? document.activeElement as HTMLElement | null : null;
  window.addEventListener("keydown", onKeydown);
  void nextTick(() => {
    try {
      dialogRef.value?.focus({ preventScroll: true });
    } catch {
      dialogRef.value?.focus();
    }
  });
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeydown);
  if (previousFocus && typeof previousFocus.focus === "function" && previousFocus.isConnected) {
    try {
      previousFocus.focus({ preventScroll: true });
    } catch {
      previousFocus.focus();
    }
  }
});

function onBackdrop() {
  if (props.closeOnBackdrop) emit("close");
}
</script>

<template>
  <div class="mut-modal-overlay" @click.self="onBackdrop">
    <section
      ref="dialogRef"
      class="mut-modal"
      :class="`mut-modal--${size}`"
      role="dialog"
      aria-modal="true"
      :aria-label="displayTitle"
      :data-wd-key="dataWdKey"
      tabindex="-1"
    >
      <header class="mut-modal__header">
        <h2 class="mut-modal__title">{{ displayTitle }}</h2>
        <button
          type="button"
          class="mut-icon-btn mut-modal__close"
          :aria-label="t('Close modal')"
          :title="t('Close modal')"
          :data-wd-key="closeButtonWdKey"
          @click="emit('close')"
        >
          <Icon name="x" :size="16" />
        </button>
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
