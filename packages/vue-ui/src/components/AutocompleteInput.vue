<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { t } from "../i18n";

/**
 * 可自由输入的组合框（对应 React 版 InputAutocomplete / downshift useCombobox）：
 * 聚焦、点击或输入时打开候选菜单，按输入内容不区分大小写过滤；
 * 支持方向键高亮、Enter 选择、Escape/Tab 与点击外部关闭，输入内容实时向上提交。
 */
type AutocompleteOption = string | readonly [string, unknown];

const props = withDefaults(defineProps<{
  modelValue?: unknown;
  options?: AutocompleteOption[];
  ariaLabel?: string;
  dataWdKey?: string;
  mono?: boolean;
  placeholder?: string;
  inputClass?: string;
}>(), {
  options: () => [],
  mono: true,
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
}>();

const MAX_MENU_HEIGHT = 140;
const MAX_RENDERED_OPTIONS = 200;

const rootEl = ref<HTMLElement | null>(null);
const inputEl = ref<HTMLInputElement | null>(null);
const localText = ref(typeof props.modelValue === "string" ? props.modelValue : "");
const isOpen = ref(false);
const highlightedIndex = ref(-1);
const menuStyle = ref<Record<string, string>>({});
const listId = `mut-autocomplete-${Math.random().toString(36).slice(2, 9)}`;
const optionEls = new Map<number, HTMLElement>();
let suppressEscapeKeyup = false;

const normalizedOptions = computed(() => props.options.map(option => {
  if (Array.isArray(option)) {
    const [value, label] = option as readonly [string, unknown];
    return { value: String(value), label: label === undefined ? String(value) : String(label) };
  }
  return { value: String(option), label: String(option) };
}));

const filteredOptions = computed(() => {
  const query = localText.value.toLowerCase();
  return normalizedOptions.value.filter(option => option.value.toLowerCase().includes(query));
});
const visibleOptions = computed(() => filteredOptions.value.slice(0, MAX_RENDERED_OPTIONS));
const hiddenCount = computed(() => Math.max(0, filteredOptions.value.length - visibleOptions.value.length));

watch(() => props.modelValue, value => {
  const next = typeof value === "string" ? value : "";
  if (next !== localText.value) localText.value = next;
});

function updateMenuPosition() {
  if (typeof window === "undefined" || !inputEl.value) return;
  const rect = inputEl.value.getBoundingClientRect();
  const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 8);
  const spaceAbove = Math.max(0, rect.top - 8);
  const belowOk = spaceBelow >= 100 || spaceBelow >= spaceAbove;
  const maxHeight = Math.max(60, Math.min(MAX_MENU_HEIGHT, belowOk ? spaceBelow : spaceAbove));
  const style: Record<string, string> = {
    position: "fixed",
    left: `${rect.left}px`,
    width: `${rect.width}px`,
    maxHeight: `${maxHeight}px`,
    zIndex: "998",
  };
  if (belowOk) {
    style.top = `${rect.bottom + 2}px`;
  } else {
    style.bottom = `${Math.max(4, window.innerHeight - rect.top + 2)}px`;
  }
  menuStyle.value = style;
}

function openMenu() {
  if (!isOpen.value) {
    isOpen.value = true;
    highlightedIndex.value = -1;
  }
  nextTick(updateMenuPosition);
}

function closeMenu() {
  if (isOpen.value) {
    isOpen.value = false;
    highlightedIndex.value = -1;
  }
}

function onInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  localText.value = raw;
  highlightedIndex.value = -1;
  emit("update:modelValue", raw === "" ? undefined : raw);
  openMenu();
}

function chooseOption(option: { value: string; label: string }) {
  localText.value = option.value;
  emit("update:modelValue", option.value);
  closeMenu();
  inputEl.value?.focus();
}

function setOptionEl(index: number, element: unknown) {
  if (element instanceof HTMLElement) {
    optionEls.set(index, element);
  } else {
    optionEls.delete(index);
  }
}

function moveHighlight(delta: 1 | -1) {
  if (!isOpen.value) openMenu();
  const count = visibleOptions.value.length;
  if (count === 0) {
    highlightedIndex.value = -1;
    return;
  }
  if (highlightedIndex.value < 0) {
    highlightedIndex.value = delta > 0 ? 0 : count - 1;
  } else {
    highlightedIndex.value = Math.min(count - 1, Math.max(0, highlightedIndex.value + delta));
  }
}

function onKeydown(event: KeyboardEvent) {
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      moveHighlight(1);
      break;
    case "ArrowUp":
      event.preventDefault();
      moveHighlight(-1);
      break;
    case "Enter":
      if (isOpen.value && highlightedIndex.value >= 0 && visibleOptions.value[highlightedIndex.value]) {
        event.preventDefault();
        chooseOption(visibleOptions.value[highlightedIndex.value]);
      }
      break;
    case "Escape":
      if (isOpen.value) {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
        suppressEscapeKeyup = true;
      } else {
        suppressEscapeKeyup = false;
      }
      break;
    case "Tab":
      closeMenu();
      break;
  }
}

function onKeyup(event: KeyboardEvent) {
  if (event.key === "Escape" && suppressEscapeKeyup) {
    suppressEscapeKeyup = false;
    event.preventDefault();
    event.stopPropagation();
  }
}

function onBlur() {
  suppressEscapeKeyup = false;
  closeMenu();
}

function onDocumentMouseDown(event: MouseEvent) {
  if (!isOpen.value) return;
  const target = event.target as Node | null;
  if (target && rootEl.value?.contains(target)) return;
  closeMenu();
}

function addWindowListeners() {
  if (typeof window === "undefined") return;
  window.addEventListener("resize", updateMenuPosition);
  window.addEventListener("scroll", updateMenuPosition, true);
}

function removeWindowListeners() {
  if (typeof window === "undefined") return;
  window.removeEventListener("resize", updateMenuPosition);
  window.removeEventListener("scroll", updateMenuPosition, true);
}

onMounted(() => {
  document.addEventListener("mousedown", onDocumentMouseDown);
});

onBeforeUnmount(() => {
  document.removeEventListener("mousedown", onDocumentMouseDown);
  removeWindowListeners();
});

watch(isOpen, open => {
  if (open) {
    addWindowListeners();
    nextTick(updateMenuPosition);
  } else {
    removeWindowListeners();
    optionEls.clear();
  }
});

watch([highlightedIndex, isOpen], async ([index, open]) => {
  if (!open || index < 0) return;
  await nextTick();
  const element = optionEls.get(index);
  if (element && typeof element.scrollIntoView === "function") {
    element.scrollIntoView({ block: "nearest" });
  }
});
</script>

<template>
  <div ref="rootEl" class="mut-autocomplete-input maputnik-autocomplete">
    <input
      ref="inputEl"
      class="mut-input maputnik-string"
      :class="[{ 'mut-input--mono': mono }, inputClass]"
      type="text"
      role="combobox"
      aria-autocomplete="list"
      :aria-expanded="isOpen"
      :aria-controls="listId"
      :aria-activedescendant="highlightedIndex >= 0 ? `${listId}-${highlightedIndex}` : undefined"
      :value="localText"
      :aria-label="ariaLabel"
      :data-wd-key="dataWdKey"
      :placeholder="placeholder"
      autocomplete="off"
      spellcheck="false"
      @input="onInput"
      @focus="openMenu"
      @click="openMenu"
      @keydown="onKeydown"
      @keyup="onKeyup"
      @blur="onBlur"
    />
    <div
      v-show="isOpen"
      :id="listId"
      class="maputnik-autocomplete-menu"
      role="listbox"
      :style="menuStyle"
    >
      <template v-if="isOpen">
        <div
          v-for="(option, index) in visibleOptions"
          :id="`${listId}-${index}`"
          :key="option.value"
          :ref="element => setOptionEl(index, element)"
          role="option"
          :aria-selected="highlightedIndex === index"
          class="maputnik-autocomplete-menu-item"
          :class="{ 'maputnik-autocomplete-menu-item-selected': highlightedIndex === index }"
          @mousedown.prevent="chooseOption(option)"
          @click="chooseOption(option)"
        >{{ option.label }}</div>
        <p v-if="isOpen && visibleOptions.length === 0" class="maputnik-autocomplete-menu-empty" role="status">
          {{ t("No matches") }}
        </p>
        <p v-else-if="hiddenCount > 0" class="maputnik-autocomplete-menu-more" role="status">
          {{ t("More options available — keep typing to narrow the list") }} ({{ hiddenCount }})
        </p>
      </template>
    </div>
  </div>
</template>