<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { drawSprite, type SpriteInfo } from "@maputnik/core";
import { t } from "../i18n";

/**
 * 精灵（图标）选择器（对应 React 版 InputSprite.tsx / downshift useCombobox）：
 * 支持输入筛选、方向键高亮、Enter 选择、Escape 关闭，菜单根据视口空间
 * 向上/向下翻转并限制高度；图集按 DPR 绘制到 36px 预览 canvas。
 */
const props = withDefaults(defineProps<{
  modelValue?: string;
  sprites?: SpriteInfo[];
  suggestions?: string[];
  ariaLabel?: string;
  dataWdKey?: string;
}>(), {
  modelValue: undefined,
  sprites: () => [],
  suggestions: () => [],
  ariaLabel: "icon-image",
  dataWdKey: undefined,
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
}>();

const input = ref(props.modelValue ?? "");
const open = ref(false);
const highlightedIndex = ref(-1);
const atlases = ref<Record<string, HTMLImageElement>>({});
const wrapperRef = ref<HTMLDivElement | null>(null);
const menuStyle = ref<{ maxHeight: number; top: string; bottom: string }>({
  maxHeight: 240,
  top: "100%",
  bottom: "auto",
});
const canvases = new Map<string, HTMLCanvasElement>();
const optionEls = new Map<string, HTMLElement>();
const MAX_VISIBLE_SPRITES = 80;
let closeTimer: ReturnType<typeof setTimeout> | undefined;

const filteredItems = computed(() => {
  const query = input.value.toLowerCase();
  return props.sprites.filter(sprite => sprite.id.toLowerCase().includes(query));
});
const items = computed(() => filteredItems.value.slice(0, MAX_VISIBLE_SPRITES));
const hiddenCount = computed(() => Math.max(0, filteredItems.value.length - items.value.length));

const inputWdKey = computed(() => props.dataWdKey ?? "sprite-input");
const listId = computed(() => `mut-sprite-options-${props.ariaLabel}`);

watch(() => props.modelValue, value => {
  input.value = value ?? "";
});

watch(() => props.sprites, (sprites, _previous, onCleanup) => {
  if (typeof Image === "undefined") return;
  let cancelled = false;
  atlases.value = {};
  const images = [...new Set(sprites.map(sprite => sprite.imageUrl))].map(url => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (cancelled) return;
      atlases.value = { ...atlases.value, [url]: image };
    };
    image.src = url;
    return image;
  });
  onCleanup(() => {
    cancelled = true;
    for (const image of images) image.onload = null;
  });
}, { immediate: true, deep: true });

watch([atlases, open, items], async () => {
  await nextTick();
  drawPreviews();
}, { deep: true });

function setCanvas(id: string, element: unknown) {
  if (element instanceof HTMLCanvasElement) {
    canvases.set(id, element);
  } else {
    canvases.delete(id);
  }
}

function setOptionEl(id: string, element: unknown) {
  if (element instanceof HTMLElement) {
    optionEls.set(id, element);
  } else {
    optionEls.delete(id);
  }
}

function drawPreviews() {
  for (const [id, canvas] of canvases) {
    const sprite = props.sprites.find(item => item.id === id);
    const atlas = sprite ? atlases.value[sprite.imageUrl] : undefined;
    if (!sprite || !atlas) continue;
    try {
      drawSprite(canvas, atlas, sprite);
    } catch {
      // A failed/tainted image must not prevent choosing the sprite by name.
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

function commit(value: string) {
  input.value = value;
  highlightedIndex.value = -1;
  emit("update:modelValue", value === "" ? undefined : value);
}

function choose(sprite: SpriteInfo | undefined) {
  if (!sprite) return;
  input.value = sprite.id;
  emit("update:modelValue", sprite.id);
  open.value = false;
  highlightedIndex.value = -1;
}

function onFocus() {
  if (closeTimer !== undefined) {
    clearTimeout(closeTimer);
    closeTimer = undefined;
  }
  open.value = true;
}

function onInput(event: Event) {
  commit((event.target as HTMLInputElement).value);
  open.value = true;
}

function closeSoon() {
  if (closeTimer !== undefined) clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    closeTimer = undefined;
    open.value = false;
    highlightedIndex.value = -1;
  }, 120);
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "ArrowDown") {
    if (!items.value.length) return;
    event.preventDefault();
    open.value = true;
    highlightedIndex.value = highlightedIndex.value < items.value.length - 1
      ? highlightedIndex.value + 1
      : 0;
  } else if (event.key === "ArrowUp") {
    if (!items.value.length) return;
    event.preventDefault();
    open.value = true;
    highlightedIndex.value = highlightedIndex.value <= 0
      ? items.value.length - 1
      : highlightedIndex.value - 1;
  } else if (event.key === "Enter") {
    if (open.value && highlightedIndex.value >= 0) {
      event.preventDefault();
      choose(items.value[highlightedIndex.value]);
    }
  } else if (event.key === "Escape") {
    if (open.value) {
      event.preventDefault();
      event.stopPropagation();
      open.value = false;
      highlightedIndex.value = -1;
    }
  } else if (event.key === "Tab") {
    open.value = false;
    highlightedIndex.value = -1;
  }
}

function updateMenuPosition() {
  const bounds = wrapperRef.value?.getBoundingClientRect();
  if (!bounds || typeof window === "undefined") return;
  const below = window.innerHeight - bounds.bottom - 10;
  const above = bounds.top - 40; // keep the toolbar clear
  const estimatedHeight = Math.min(240, Math.max(1, items.value.length) * 42 + 4);
  const upwards = below < estimatedHeight && above > below;
  menuStyle.value = {
    maxHeight: Math.max(36, Math.min(240, upwards ? above : below)),
    top: upwards ? "auto" : "100%",
    bottom: upwards ? "100%" : "auto",
  };
}

watch([open, () => items.value.length], ([isOpen, length], _previous, onCleanup) => {
  if (highlightedIndex.value >= length) highlightedIndex.value = -1;
  if (!isOpen) return;
  updateMenuPosition();
  if (typeof window === "undefined") return;
  const onResize = () => updateMenuPosition();
  window.addEventListener("resize", onResize);
  window.addEventListener("scroll", onResize, true);
  onCleanup(() => {
    window.removeEventListener("resize", onResize);
    window.removeEventListener("scroll", onResize, true);
  });
}, { flush: "post" });

watch([highlightedIndex, open], async ([index, isOpen]) => {
  if (!isOpen || index < 0) return;
  await nextTick();
  const sprite = items.value[index];
  const element = sprite ? optionEls.get(sprite.id) : undefined;
  if (element && typeof element.scrollIntoView === "function") {
    element.scrollIntoView({ block: "nearest" });
  }
});

onBeforeUnmount(() => {
  if (closeTimer !== undefined) clearTimeout(closeTimer);
  canvases.clear();
  optionEls.clear();
});
</script>

<template>
  <div ref="wrapperRef" class="mut-sprite-picker maputnik-autocomplete maputnik-sprite-autocomplete">
    <input
      class="mut-input maputnik-string"
      type="text"
      role="combobox"
      :value="input"
      :list="suggestions.length && !sprites.length ? listId : undefined"
      :placeholder="t('No value')"
      :aria-label="ariaLabel"
      aria-autocomplete="list"
      :aria-expanded="open"
      :aria-controls="sprites.length ? listId : undefined"
      :aria-activedescendant="open && highlightedIndex >= 0 && items[highlightedIndex] ? `${listId}-${highlightedIndex}` : undefined"
      spellcheck="false"
      :data-wd-key="inputWdKey"
      @focus="onFocus"
      @input="onInput"
      @keydown="onKeydown"
      @blur="closeSoon"
    />
    <datalist v-if="suggestions.length && !sprites.length" :id="listId">
      <option v-for="suggestion in suggestions" :key="suggestion" :value="suggestion"></option>
    </datalist>
    <div
      v-if="open && sprites.length"
      class="mut-sprite-picker__menu maputnik-autocomplete-menu"
      role="listbox"
      :style="menuStyle"
    >
      <template v-if="items.length">
        <div
          v-for="(sprite, index) in items"
          :id="`${listId}-${index}`"
          :key="sprite.id"
          :ref="element => setOptionEl(sprite.id, element)"
          class="mut-sprite-picker__option maputnik-autocomplete-menu-item maputnik-sprite-option"
          :class="{ 'maputnik-autocomplete-menu-item-selected': highlightedIndex === index }"
          role="option"
          :aria-selected="highlightedIndex === index"
          :data-wd-key="`sprite-option:${sprite.id}`"
          @mousedown.prevent
          @click="choose(sprite)"
        >
          <span class="mut-sprite-picker__preview maputnik-sprite-preview" aria-hidden="true">
            <canvas
              v-if="atlases[sprite.imageUrl]"
              :ref="element => setCanvas(sprite.id, element)"
              :data-sprite-id="sprite.id"
              :data-wd-key="`sprite-preview:${sprite.id}`"
              :style="{ width: '36px', height: '36px' }"
            ></canvas>
          </span>
          <span class="mut-sprite-picker__name maputnik-sprite-name">{{ sprite.id }}</span>
        </div>
        <p v-if="hiddenCount > 0" class="mut-sprite-picker__more" role="status">
          {{ t("More options available — keep typing to narrow the list") }} ({{ hiddenCount }})
        </p>
      </template>
      <p v-else class="mut-sprite-picker__empty" role="status">{{ t("No matches") }}</p>
    </div>
  </div>
</template>
