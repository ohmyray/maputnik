<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "./Icon.vue";
import { t } from "../i18n";

/**
 * 图层编辑器头部选项菜单（对应 React LayerEditorMenu/downshift useSelect）：
 * 按钮打开/关闭 listbox 菜单，方向键/Home/End 在可用项间循环高亮，
 * Enter/空格执行高亮项，Escape/Tab/外部点击关闭；禁用项不可选中。
 */
export type LayerEditorMenuItem = {
  text: string;
  handler: () => void;
  disabled?: boolean;
  wdKey: string;
};

const props = defineProps<{
  items: LayerEditorMenuItem[];
}>();

const open = ref(false);
const highlighted = ref(-1);
const rootEl = ref<HTMLElement | null>(null);
let menuInstance = 0;
const menuId = `layer-editor-options-menu-${++menuInstance}`;

const enabledIndexes = computed(() => props.items
  .map((item, index) => item.disabled ? -1 : index)
  .filter(index => index >= 0));

function openMenu(highlightFirst = false) {
  open.value = true;
  highlighted.value = highlightFirst ? (enabledIndexes.value[0] ?? -1) : -1;
}

function closeMenu() {
  open.value = false;
  highlighted.value = -1;
}

function toggleMenu() {
  if (open.value) closeMenu();
  else openMenu(false);
}

function moveHighlight(delta: 1 | -1) {
  if (!open.value) {
    const enabled = enabledIndexes.value;
    open.value = true;
    highlighted.value = enabled.length === 0
      ? -1
      : delta > 0 ? enabled[0] : enabled[enabled.length - 1];
    return;
  }
  const enabled = enabledIndexes.value;
  if (enabled.length === 0) {
    highlighted.value = -1;
    return;
  }
  const current = enabled.indexOf(highlighted.value);
  let next: number;
  if (current === -1) next = delta > 0 ? 0 : enabled.length - 1;
  else next = (current + delta + enabled.length) % enabled.length;
  highlighted.value = enabled[next];
}

function moveToEdge(edge: "first" | "last") {
  if (!open.value) return;
  const enabled = enabledIndexes.value;
  highlighted.value = edge === "first" ? (enabled[0] ?? -1) : (enabled[enabled.length - 1] ?? -1);
}

function chooseAt(index: number) {
  const item = props.items[index];
  if (!item || item.disabled) return;
  closeMenu();
  item.handler();
}

function onToggleKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      moveHighlight(1);
      break;
    case "ArrowUp":
      event.preventDefault();
      moveHighlight(-1);
      break;
    case "Home":
      event.preventDefault();
      moveToEdge("first");
      break;
    case "End":
      event.preventDefault();
      moveToEdge("last");
      break;
    case "Enter":
    case " ":
      event.preventDefault();
      if (!open.value) openMenu(true);
      else if (highlighted.value >= 0) chooseAt(highlighted.value);
      break;
    case "Escape":
      if (open.value) {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
      }
      break;
    case "Tab":
      closeMenu();
      break;
  }
}

function onDocumentMousedown(event: MouseEvent) {
  if (!open.value) return;
  if (rootEl.value && event.target instanceof Node && rootEl.value.contains(event.target)) return;
  closeMenu();
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && open.value) closeMenu();
}

onMounted(() => {
  document.addEventListener("mousedown", onDocumentMousedown);
  document.addEventListener("keydown", onDocumentKeydown);
});

onBeforeUnmount(() => {
  document.removeEventListener("mousedown", onDocumentMousedown);
  document.removeEventListener("keydown", onDocumentKeydown);
});

watch(() => props.items, () => {
  if (!open.value) return;
  if (highlighted.value >= props.items.length || props.items[highlighted.value]?.disabled) {
    highlighted.value = enabledIndexes.value[0] ?? -1;
  }
});
</script>

<template>
  <div ref="rootEl" class="mut-more-menu">
    <button
      type="button"
      id="skip-target-layer-editor"
      class="mut-more-menu__button"
      :aria-label="t('Layer options')"
      :title="t('Layer options')"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="menuId"
      :aria-activedescendant="open && highlighted >= 0 ? `${menuId}-option-${highlighted}` : undefined"
      data-wd-key="skip-target-layer-editor"
      @click="toggleMenu"
      @keydown="onToggleKeydown"
    >
      <Icon name="more-vertical" :size="16" />
    </button>
    <ul
      v-if="open"
      :id="menuId"
      class="mut-more-menu__menu"
      role="listbox"
      :aria-label="t('Layer options')"
    >
      <li
        v-for="(item, index) in items"
        :id="`${menuId}-option-${index}`"
        :key="item.wdKey"
        class="mut-more-menu__menu__item"
        :class="{ 'mut-more-menu__menu__item--highlighted': highlighted === index }"
        role="option"
        :aria-selected="highlighted === index"
        :aria-disabled="item.disabled ? 'true' : undefined"
        :data-wd-key="item.wdKey"
        @mousedown.prevent
        @mousemove="!item.disabled && (highlighted = index)"
        @click="chooseAt(index)"
      >{{ item.text }}</li>
    </ul>
  </div>
</template>
