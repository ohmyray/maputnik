<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { drawSprite, type SpriteInfo } from "@maputnik/core";
import { t } from "../i18n";

/**
 * 精灵（图标）选择器（对应 React 版 InputSprite.tsx）：
 * 可输入筛选，也可从 `ctx.spec.spriteCatalog` 的候选中选择并显示预览。
 */
const props = withDefaults(defineProps<{
  modelValue?: string;
  sprites?: SpriteInfo[];
  suggestions?: string[];
  ariaLabel?: string;
}>(), {
  modelValue: undefined,
  sprites: () => [],
  suggestions: () => [],
  ariaLabel: "icon-image",
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
}>();

const input = ref(props.modelValue ?? "");
const open = ref(false);
const atlases = ref<Record<string, HTMLImageElement>>({});

watch(() => props.modelValue, value => {
  input.value = value ?? "";
});

const items = computed(() => {
  const query = input.value.toLowerCase();
  return props.sprites.filter(sprite => sprite.id.toLowerCase().includes(query));
});

function loadAtlases() {
  if (typeof Image === "undefined") return;
  const urls = [...new Set(props.sprites.map(sprite => sprite.imageUrl))];
  for (const url of urls) {
    if (atlases.value[url]) continue;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      atlases.value = { ...atlases.value, [url]: image };
      drawPreviews();
    };
    image.src = url;
  }
}

watch(() => props.sprites, loadAtlases, { immediate: true, deep: true });

function drawPreviews() {
  // 预览由模板中的 canvas ref 在下一帧绘制
  queueMicrotask(() => {
    if (typeof document === "undefined") return;
    for (const canvas of document.querySelectorAll<HTMLCanvasElement>("canvas[data-sprite-id]")) {
      const id = canvas.getAttribute("data-sprite-id") ?? "";
      const sprite = props.sprites.find(item => item.id === id);
      const atlas = sprite ? atlases.value[sprite.imageUrl] : undefined;
      if (!sprite || !atlas) continue;
      try {
        drawSprite(canvas, atlas, sprite);
      } catch {
        canvas.width = 0;
      }
    }
  });
}

function commit(value: string) {
  input.value = value;
  emit("update:modelValue", value === "" ? undefined : value);
}

function choose(sprite: SpriteInfo) {
  commit(sprite.id);
  open.value = false;
}

function closeSoon() {
  setTimeout(() => {
    open.value = false;
  }, 120);
}
</script>

<template>
  <div class="mut-sprite-picker">
    <input
      class="mut-input"
      type="text"
      :value="input"
      :list="suggestions.length && !sprites.length ? `mut-sprite-options-${ariaLabel}` : undefined"
      :placeholder="t('No value')"
      :aria-label="ariaLabel"
      spellcheck="false"
      data-wd-key="sprite-input"
      @focus="open = true"
      @input="commit(($event.target as HTMLInputElement).value); open = true"
      @change="commit(($event.target as HTMLInputElement).value)"
      @blur="closeSoon"
    />
    <datalist v-if="suggestions.length && !sprites.length" :id="`mut-sprite-options-${ariaLabel}`">
      <option v-for="suggestion in suggestions" :key="suggestion" :value="suggestion"></option>
    </datalist>
    <ul v-if="open && items.length" class="mut-sprite-picker__menu" role="listbox">
      <li v-for="sprite in items" :key="sprite.id">
        <button
          type="button"
          class="mut-sprite-picker__option"
          role="option"
          :data-wd-key="`sprite-option:${sprite.id}`"
          @mousedown.prevent="choose(sprite)"
        >
          <span class="mut-sprite-picker__preview" aria-hidden="true">
            <canvas
              v-if="atlases[sprite.imageUrl]"
              :data-sprite-id="sprite.id"
              :data-wd-key="`sprite-preview:${sprite.id}`"
              width="36"
              height="36"
            ></canvas>
          </span>
          <span class="mut-sprite-picker__name">{{ sprite.id }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>