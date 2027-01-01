<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, reactive, ref, watch, type CSSProperties } from "vue";
import Color from "color";
import { t } from "../i18n";

/**
 * 颜色输入（对应 React InputColor + react-color ChromePicker）：
 * 色块与文本框可打开取色弹层，支持饱和度/明度面板、色相/透明度滑条、
 * RGBA/HEX 通道编辑，并按 alpha 是否为 1 输出 hex 或 rgba。
 * 弹层使用 fixed 定位并随窗口尺寸/滚动更新，支持 RTL 与视口边界收缩。
 */
const props = defineProps<{
  modelValue?: unknown;
  defaultValue?: unknown;
  ariaLabel?: string;
  dataWdKey?: string;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string | undefined): void;
}>();

const viewportMargin = 8;
const pickerOpened = ref(false);
const pickerPosition = ref<{ end: number; top: number; rtl: boolean } | undefined>();
const colorInput = ref<HTMLInputElement | null>(null);
const pickerPanel = ref<HTMLDivElement | null>(null);
const svPanel = ref<HTMLDivElement | null>(null);
const instance = getCurrentInstance();
const pickerId = `mut-color-picker-${instance?.uid ?? 0}`;
const pickerLabel = computed(() => (
  props.ariaLabel ? `${props.ariaLabel} ${t("Color picker")}` : t("Color picker")
));
const editingField = ref<string | null>(null);

const textValue = computed(() => (typeof props.modelValue === "string" ? props.modelValue : ""));

const currentColor = computed(() => {
  try {
    return Color(textValue.value || undefined).rgb();
  } catch {
    return Color("rgb(255,255,255)").rgb();
  }
});

const rgba = computed(() => ({
  r: currentColor.value.red(),
  g: currentColor.value.green(),
  b: currentColor.value.blue(),
  a: currentColor.value.alpha(),
}));

const fields = reactive({ r: "", g: "", b: "", a: "", hex: "" });

function displayAlpha(alpha: number): string {
  return String(Number(alpha.toFixed(3)));
}

function syncFields() {
  const value = rgba.value;
  if (editingField.value !== "r") fields.r = String(Math.round(value.r));
  if (editingField.value !== "g") fields.g = String(Math.round(value.g));
  if (editingField.value !== "b") fields.b = String(Math.round(value.b));
  if (editingField.value !== "a") fields.a = displayAlpha(value.a);
  if (editingField.value !== "hex") fields.hex = currentColor.value.hex().toLowerCase();
}

watch(rgba, syncFields, { immediate: true, deep: true });

type RGBAColor = ReturnType<typeof Color.rgb>;

function formatColor(color: RGBAColor): string {
  const rgb = color.rgb();
  if (rgb.alpha() === 1) return rgb.hex().toLowerCase();
  return `rgba(${Math.round(rgb.red())}, ${Math.round(rgb.green())}, ${Math.round(rgb.blue())}, ${rgb.alpha()})`;
}

function emitColor(color: RGBAColor) {
  emit("update:modelValue", formatColor(color));
}

function onTextInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  emit("update:modelValue", raw === "" ? undefined : raw);
}

function closePicker(options: { restoreFocus?: boolean } = {}) {
  pickerOpened.value = false;
  pickerPosition.value = undefined;
  if (options.restoreFocus) nextTick(() => colorInput.value?.focus());
}

function isFocusInsidePicker(): boolean {
  return Boolean(
    pickerPanel.value
    && typeof document !== "undefined"
    && document.activeElement
    && pickerPanel.value.contains(document.activeElement),
  );
}

function togglePicker() {
  if (pickerOpened.value) {
    closePicker({ restoreFocus: isFocusInsidePicker() });
  } else {
    pickerOpened.value = true;
  }
}

function openPickerFromKeyboard() {
  if (!pickerOpened.value) pickerOpened.value = true;
  nextTick(() => {
    positionPicker();
    // 等待 fixed 定位与 visible 样式写入 DOM 后再聚焦，浏览器才会把焦点落在面板内。
    nextTick(() => {
      if (pickerOpened.value) svPanel.value?.focus();
    });
  });
}

function onTextKeydown(event: KeyboardEvent) {
  if (event.isComposing) return;
  if (event.key === "Enter" || (event.key === "ArrowDown" && !event.shiftKey)) {
    event.preventDefault();
    event.stopPropagation();
    openPickerFromKeyboard();
  }
}

function onTextKeyup(event: KeyboardEvent) {
  if (event.key !== "Escape" || !pickerOpened.value) return;
  event.preventDefault();
  event.stopPropagation();
  closePicker();
}

function onPickerKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
    event.preventDefault();
    event.stopPropagation();
    closePicker({ restoreFocus: true });
  }
}

function onPickerKeyup(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  closePicker({ restoreFocus: true });
}

function removePositionListeners() {
  if (typeof window === "undefined") return;
  window.removeEventListener("resize", positionPicker);
  window.removeEventListener("scroll", positionPicker, true);
}

function positionPicker() {
  const input = colorInput.value;
  const panel = pickerPanel.value;
  if (!input || !panel || typeof window === "undefined") return;
  const anchor = input.getBoundingClientRect();
  const { width, height } = panel.getBoundingClientRect();
  const viewport = document.documentElement;
  const isRtl = getComputedStyle(panel).direction === "rtl";
  const anchorEnd = isRtl ? anchor.left : viewport.clientWidth - anchor.right;
  const maxEnd = viewport.clientWidth - width - viewportMargin;
  const maxTop = viewport.clientHeight - height - viewportMargin;
  const preferredEnd = anchorEnd - width - viewportMargin;
  const alternativeEnd = anchorEnd + anchor.width + viewportMargin;
  const fitsBetterAtStart = preferredEnd < viewportMargin && alternativeEnd <= maxEnd;
  const end = Math.max(viewportMargin, Math.min(maxEnd, fitsBetterAtStart ? alternativeEnd : preferredEnd));
  const top = Math.max(viewportMargin, Math.min(maxTop, anchor.top));
  pickerPosition.value = { end, top, rtl: isRtl };
}

watch(pickerOpened, opened => {
  removePositionListeners();
  if (!opened) return;
  nextTick(() => {
    positionPicker();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", positionPicker);
      window.addEventListener("scroll", positionPicker, true);
    }
  });
});

onBeforeUnmount(() => {
  stopDragging();
  removePositionListeners();
});

function updateRgb(next: { r?: number; g?: number; b?: number; a?: number }) {
  const value = rgba.value;
  emitColor(Color.rgb(
    next.r ?? value.r,
    next.g ?? value.g,
    next.b ?? value.b,
    next.a ?? value.a,
  ));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function onChannelInput(channel: "r" | "g" | "b" | "a", event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  fields[channel] = raw;
  const parsed = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(parsed)) return;
  if (channel === "a") {
    if (parsed < 0 || parsed > 1) return;
    updateRgb({ a: parsed });
  } else {
    if (parsed < 0 || parsed > 255) return;
    updateRgb({ [channel]: parsed });
  }
}

function onHexInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value.trim();
  fields.hex = raw;
  if (!/^#?[0-9a-fA-F]{3,8}$/.test(raw)) return;
  const normalized = raw.startsWith("#") ? raw : `#${raw}`;
  if (![4, 5, 7, 9].includes(normalized.length)) return;
  try {
    emitColor(Color(normalized));
  } catch {
    // Ignore incomplete/invalid hex while typing.
  }
}

function onFieldFocus(field: "r" | "g" | "b" | "a" | "hex") {
  editingField.value = field;
}

function onFieldBlur() {
  editingField.value = null;
  syncFields();
}

let dragMove: ((event: PointerEvent) => void) | null = null;
let dragUp: (() => void) | null = null;

function stopDragging() {
  if (typeof window === "undefined") return;
  if (dragMove) window.removeEventListener("pointermove", dragMove);
  if (dragUp) window.removeEventListener("pointerup", dragUp);
  dragMove = null;
  dragUp = null;
}

function startDragging(update: (event: PointerEvent) => void) {
  stopDragging();
  if (typeof window === "undefined") return;
  dragMove = event => update(event);
  dragUp = () => stopDragging();
  window.addEventListener("pointermove", dragMove);
  window.addEventListener("pointerup", dragUp);
}

function onSaturationValueDown(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement;
  const update = (pointer: PointerEvent) => {
    const bounds = target.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    const saturation = clamp((pointer.clientX - bounds.left) / bounds.width, 0, 1) * 100;
    const value = (1 - clamp((pointer.clientY - bounds.top) / bounds.height, 0, 1)) * 100;
    const base = currentColor.value;
    emitColor(Color.hsv(base.hue(), saturation, value).alpha(base.alpha()));
  };
  update(event);
  startDragging(update);
}

function onHueDown(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement;
  const update = (pointer: PointerEvent) => {
    const bounds = target.getBoundingClientRect();
    if (bounds.width <= 0) return;
    const hue = clamp((pointer.clientX - bounds.left) / bounds.width, 0, 1) * 360;
    const base = currentColor.value;
    emitColor(Color.hsv(hue, base.saturationv(), base.value()).alpha(base.alpha()));
  };
  update(event);
  startDragging(update);
}

function onAlphaDown(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement;
  const update = (pointer: PointerEvent) => {
    const bounds = target.getBoundingClientRect();
    if (bounds.width <= 0) return;
    const alpha = clamp((pointer.clientX - bounds.left) / bounds.width, 0, 1);
    updateRgb({ a: alpha });
  };
  update(event);
  startDragging(update);
}

function onSvKeydown(event: KeyboardEvent) {
  const base = currentColor.value.hsv();
  const step = event.shiftKey ? 10 : 1;
  let saturation = base.saturationv();
  let value = base.value();
  if (event.key === "ArrowLeft") saturation = clamp(saturation - step, 0, 100);
  else if (event.key === "ArrowRight") saturation = clamp(saturation + step, 0, 100);
  else if (event.key === "ArrowDown") value = clamp(value - step, 0, 100);
  else if (event.key === "ArrowUp") value = clamp(value + step, 0, 100);
  else return;
  event.preventDefault();
  event.stopPropagation();
  emitColor(Color.hsv(base.hue(), saturation, value).alpha(base.alpha()));
}

function setHue(next: number) {
  const normalized = ((next % 360) + 360) % 360;
  const base = currentColor.value;
  emitColor(Color.hsv(normalized, base.saturationv(), base.value()).alpha(base.alpha()));
}

function onHueKeydown(event: KeyboardEvent) {
  const step = event.shiftKey ? 10 : 1;
  const current = hue.value;
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") setHue(current - step);
  else if (event.key === "ArrowRight" || event.key === "ArrowUp") setHue(current + step);
  else if (event.key === "Home") setHue(0);
  else if (event.key === "End") setHue(359);
  else return;
  event.preventDefault();
  event.stopPropagation();
}

function onAlphaKeydown(event: KeyboardEvent) {
  const step = event.shiftKey ? 0.1 : 0.01;
  const current = rgba.value.a;
  let next: number;
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = current - step;
  else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = current + step;
  else if (event.key === "PageDown") next = current - 0.1;
  else if (event.key === "PageUp") next = current + 0.1;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = 1;
  else return;
  event.preventDefault();
  event.stopPropagation();
  updateRgb({ a: clamp(Number(next.toFixed(3)), 0, 1) });
}

const pickerStyle = computed<CSSProperties>(() => {
  const position = pickerPosition.value;
  if (!position) {
    return {
      position: "fixed",
      zIndex: 1,
      top: "0px",
      visibility: "hidden",
    };
  }
  return {
    position: "fixed",
    zIndex: 1,
    top: `${position.top}px`,
    ...(position.rtl
      ? { left: `${position.end}px` }
      : { right: `${position.end}px` }),
    visibility: "visible",
  };
});

const panelStyle = {
  width: "225px",
  maxWidth: `calc(100vw - ${viewportMargin * 2}px)`,
  maxHeight: `calc(100vh - ${viewportMargin * 2}px)`,
  overflow: "auto",
};

const hue = computed(() => currentColor.value.hue());
const svStyle = computed(() => ({
  backgroundColor: `hsl(${hue.value}, 100%, 50%)`,
  backgroundImage: "linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
}));
const satPercent = computed(() => `${currentColor.value.saturationv()}%`);
const valPercent = computed(() => `${100 - currentColor.value.value()}%`);
const huePercent = computed(() => `${(hue.value / 360) * 100}%`);
const alphaPercent = computed(() => `${rgba.value.a * 100}%`);
const alphaTrackStyle = computed(() => {
  const value = rgba.value;
  return {
    backgroundImage: `linear-gradient(to right, rgba(${Math.round(value.r)}, ${Math.round(value.g)}, ${Math.round(value.b)}, 0), rgb(${Math.round(value.r)}, ${Math.round(value.g)}, ${Math.round(value.b)}))`,
  };
});
</script>

<template>
  <div class="mut-color-input maputnik-color-wrapper">
    <div v-if="pickerOpened" class="maputnik-color-picker-offset" :style="pickerStyle">
      <div
        :id="pickerId"
        ref="pickerPanel"
        class="maputnik-color-picker-panel"
        role="dialog"
        :aria-label="pickerLabel"
        :style="panelStyle"
        @keydown="onPickerKeydown"
        @keyup="onPickerKeyup"
      >
        <div class="chrome-picker mut-color-picker">
          <div
            ref="svPanel"
            class="mut-color-picker__sv"
            role="group"
            tabindex="0"
            :aria-label="t('Saturation and brightness')"
            :aria-description="t('Use arrow keys to adjust')"
            :style="svStyle"
            @pointerdown="onSaturationValueDown"
            @keydown="onSvKeydown"
          >
            <span
              class="mut-color-picker__sv-knob"
              :style="{ left: satPercent, top: valPercent }"
            ></span>
          </div>
          <div class="mut-color-picker__controls">
            <div class="mut-color-picker__sliders">
              <div
                class="mut-color-picker__slider mut-color-picker__hue"
                role="slider"
                tabindex="0"
                :aria-label="t('Hue')"
                aria-valuemin="0"
                aria-valuemax="360"
                :aria-valuenow="Math.round(hue)"
                :aria-valuetext="`${Math.round(hue)}°`"
                @pointerdown="onHueDown"
                @keydown="onHueKeydown"
              >
                <span class="mut-color-picker__slider-thumb" :style="{ left: huePercent }"></span>
              </div>
              <div
                class="mut-color-picker__slider mut-color-picker__alpha"
                role="slider"
                tabindex="0"
                :aria-label="t('Alpha')"
                aria-valuemin="0"
                aria-valuemax="1"
                :aria-valuenow="Number(rgba.a.toFixed(2))"
                :aria-valuetext="`${Math.round(rgba.a * 100)}%`"
                :style="alphaTrackStyle"
                @pointerdown="onAlphaDown"
                @keydown="onAlphaKeydown"
              >
                <span class="mut-color-picker__slider-thumb" :style="{ left: alphaPercent }"></span>
              </div>
            </div>
            <div class="mut-color-picker__fields">
              <label class="mut-color-picker__field mut-color-picker__field--hex">
                <span>HEX</span>
                <input
                  class="mut-color-picker__input"
                  type="text"
                  aria-label="hex"
                  spellcheck="false"
                  autocomplete="off"
                  :value="fields.hex"
                  @focus="onFieldFocus('hex')"
                  @input="onHexInput"
                  @blur="onFieldBlur"
                />
              </label>
              <label class="mut-color-picker__field">
                <span>R</span>
                <input
                  class="mut-color-picker__input"
                  type="text"
                  inputmode="numeric"
                  aria-label="r"
                  spellcheck="false"
                  autocomplete="off"
                  :value="fields.r"
                  @focus="onFieldFocus('r')"
                  @input="onChannelInput('r', $event)"
                  @blur="onFieldBlur"
                />
              </label>
              <label class="mut-color-picker__field">
                <span>G</span>
                <input
                  class="mut-color-picker__input"
                  type="text"
                  inputmode="numeric"
                  aria-label="g"
                  spellcheck="false"
                  autocomplete="off"
                  :value="fields.g"
                  @focus="onFieldFocus('g')"
                  @input="onChannelInput('g', $event)"
                  @blur="onFieldBlur"
                />
              </label>
              <label class="mut-color-picker__field">
                <span>B</span>
                <input
                  class="mut-color-picker__input"
                  type="text"
                  inputmode="numeric"
                  aria-label="b"
                  spellcheck="false"
                  autocomplete="off"
                  :value="fields.b"
                  @focus="onFieldFocus('b')"
                  @input="onChannelInput('b', $event)"
                  @blur="onFieldBlur"
                />
              </label>
              <label class="mut-color-picker__field">
                <span>A</span>
                <input
                  class="mut-color-picker__input"
                  type="text"
                  inputmode="decimal"
                  aria-label="a"
                  spellcheck="false"
                  autocomplete="off"
                  :value="fields.a"
                  @focus="onFieldFocus('a')"
                  @input="onChannelInput('a', $event)"
                  @blur="onFieldBlur"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
      <div class="maputnik-color-picker-backdrop" @click="togglePicker"></div>
    </div>
    <div
      class="maputnik-color-swatch mut-color-input__swatch"
      :style="{ backgroundColor: textValue }"
      aria-hidden="true"
      @click="togglePicker"
    ></div>
    <input
      ref="colorInput"
      class="maputnik-color mut-color-input__text mut-input mut-input--mono"
      type="text"
      :aria-label="ariaLabel"
      aria-haspopup="dialog"
      :aria-expanded="pickerOpened ? 'true' : 'false'"
      :aria-controls="pickerOpened ? pickerId : undefined"
      spellcheck="false"
      autocomplete="off"
      :placeholder="defaultValue !== undefined ? String(defaultValue) : ''"
      :value="textValue"
      :data-wd-key="dataWdKey"
      @click="togglePicker"
      @keydown="onTextKeydown"
      @keyup="onTextKeyup"
      @input="onTextInput"
    />
  </div>
</template>
