<script setup lang="ts">
import { computed, ref } from "vue";
import { locale, setLanguage, supportedLanguages, t, useCordis, useStyleState } from "@maputnik/vue-ui";
import { createBlankStyle, createDemoStyle } from "../demo-style";
import { MAP_VIEW_OPTIONS, type MapViewMode, type ModalName } from "../map-view";

/**
 * 顶部工具栏：撤销/重做、样式文件导入导出、全部弹窗入口与地图视图切换。
 * 它只是一个普通组件：所有命令直接调用 Cordis 服务 `ctx.style`，弹窗由应用外壳管理。
 */
const props = withDefaults(defineProps<{ mapView?: MapViewMode }>(), {
  mapView: "map",
});

const emit = defineEmits<{
  (e: "open-modal", modal: ModalName): void;
  (e: "update:mapView", view: MapViewMode): void;
}>();

const ctx = useCordis();
const state = useStyleState(ctx);

const fileInput = ref<HTMLInputElement | null>(null);
const toast = ref("");
const toastKind = ref<"info" | "error">("info");
let toastTimer: number | undefined;

const errorCount = computed(() => state.errors.value.length);
const styleName = computed(() => state.style.value.name || state.style.value.id || "未命名样式");
const renderer = computed(() => String((state.style.value.metadata as any)?.["maputnik:renderer"] || "mlgljs"));
const generalViews = MAP_VIEW_OPTIONS.filter(option => option.group === "general");
const accessibilityViews = MAP_VIEW_OPTIONS.filter(option => option.group === "color-accessibility");

function flash(text: string, kind: "info" | "error" = "info") {
  toast.value = text;
  toastKind.value = kind;
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (toast.value === text) toast.value = "";
  }, 3200);
}

function openModal(modal: ModalName) {
  emit("open-modal", modal);
}

function onLanguageChange(event: Event) {
  setLanguage((event.target as HTMLSelectElement).value);
}

function skipTo(target: "layer-list" | "layer-editor" | "map") {
  if (typeof document === "undefined") return;
  const selector = target === "map"
    ? "#skip-target-map, .maplibregl-canvas, .ol-viewport"
    : `#skip-target-${target}`;
  const element = document.querySelector(selector);
  if (element instanceof HTMLElement) element.focus();
}

function onViewChange(event: Event) {
  emit("update:mapView", (event.target as HTMLSelectElement).value as MapViewMode);
}

function loadDemo() {
  ctx.style.load(createDemoStyle());
  flash("已载入演示样式");
}

function newBlank() {
  ctx.style.load(createBlankStyle());
  flash("已新建空白样式");
}

function undo() {
  ctx.style.undo();
}

function redo() {
  ctx.style.redo();
}

function pickFile() {
  fileInput.value?.click();
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || parsed.version !== 8 || !Array.isArray(parsed.layers)) {
      throw new Error("不是有效的 MapLibre style（需要 version: 8 与 layers 数组）");
    }
    ctx.style.load(parsed);
    flash(`已导入 ${file.name}`);
  } catch (err) {
    flash(`导入失败：${err instanceof Error ? err.message : String(err)}`, "error");
  }
}

function exportStyle() {
  const data = JSON.stringify(state.style.value, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${state.style.value.id || "style"}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  flash("已导出 JSON");
}
</script>

<template>
  <header class="mut-toolbar" data-wd-key="app-toolbar">
    <div class="mut-toolbar__brand">
      <button type="button" class="mut-toolbar__skip" data-wd-key="root:skip:layer-list" @click="skipTo('layer-list')">
        {{ t("Layers list") }}
      </button>
      <button type="button" class="mut-toolbar__skip" data-wd-key="root:skip:layer-editor" @click="skipTo('layer-editor')">
        {{ t("Layer editor") }}
      </button>
      <button type="button" class="mut-toolbar__skip" data-wd-key="root:skip:map-view" @click="skipTo('map')">
        {{ t("Map view") }}
      </button>
      <span class="mut-toolbar__logo">M</span>
      <span class="mut-toolbar__name">Maputnik</span>
      <span class="mut-toolbar__tag">Vue · Cordis Workspace</span>
    </div>

    <span class="mut-toolbar__style" :title="styleName">{{ styleName }}</span>

    <div class="mut-toolbar__group">
      <button
        type="button"
        class="mut-btn mut-toolbar__btn"
        :disabled="!state.canUndo.value"
        title="撤销 (Ctrl/⌘+Z)"
        data-wd-key="toolbar-undo"
        @click="undo"
      >↶ 撤销</button>
      <button
        type="button"
        class="mut-btn mut-toolbar__btn"
        :disabled="!state.canRedo.value"
        title="重做 (Ctrl/⌘+Shift+Z)"
        data-wd-key="toolbar-redo"
        @click="redo"
      >↷ 重做</button>
    </div>

    <div class="mut-toolbar__group">
      <span class="mut-toolbar__item" data-wd-key="nav:open">
        <button type="button" class="mut-btn mut-toolbar__btn" title="打开样式 (o)" data-wd-key="toolbar-open" @click="openModal('open')">
          打开
        </button>
      </span>
      <span class="mut-toolbar__item" data-wd-key="nav:export">
        <button type="button" class="mut-btn mut-toolbar__btn" title="保存 / 导出 (e)" data-wd-key="toolbar-export" @click="openModal('export')">
          保存
        </button>
      </span>
      <span class="mut-toolbar__item" data-wd-key="nav:code-editor">
        <button type="button" class="mut-btn mut-toolbar__btn" title="代码编辑器" data-wd-key="toolbar-code-editor" @click="openModal('codeEditor')">
          代码
        </button>
      </span>
      <span class="mut-toolbar__item" data-wd-key="nav:sources">
        <button type="button" class="mut-btn mut-toolbar__btn" title="数据源 (d)" data-wd-key="toolbar-sources" @click="openModal('sources')">
          数据源
        </button>
      </span>
      <span class="mut-toolbar__item" data-wd-key="nav:settings">
        <button type="button" class="mut-btn mut-toolbar__btn" title="样式设置 (s)" data-wd-key="toolbar-settings" @click="openModal('settings')">
          样式设置
        </button>
      </span>
      <button type="button" class="mut-btn mut-toolbar__btn" title="添加图层" data-wd-key="toolbar-add-layer" @click="openModal('addLayer')">
        添加图层
      </button>
      <span class="mut-toolbar__item" data-wd-key="nav:global-state">
        <button type="button" class="mut-btn mut-toolbar__btn" title="全局状态变量 (g)" data-wd-key="toolbar-global-state" @click="openModal('globalState')">
          全局状态
        </button>
      </span>
    </div>

    <div class="mut-toolbar__group">
      <button type="button" class="mut-btn mut-toolbar__btn" title="快捷键 (?)" data-wd-key="toolbar-shortcuts" @click="openModal('shortcuts')">
        快捷键
      </button>
      <span class="mut-toolbar__item" data-wd-key="nav:maplibre-settings">
        <button type="button" class="mut-btn mut-toolbar__btn" title="地图调试 (!)" data-wd-key="toolbar-debug" @click="openModal('debug')">
          调试
        </button>
      </span>
      <a
        class="mut-btn mut-toolbar__btn mut-toolbar__link"
        href="https://github.com/maplibre/maputnik/wiki"
        target="_blank"
        rel="noopener noreferrer"
        data-wd-key="nav:help"
      >帮助</a>
    </div>

    <div class="mut-toolbar__group">
      <label class="mut-toolbar__select-label" data-wd-key="nav:language">
        <span>{{ t("Language") }}</span>
        <select
          class="mut-input mut-toolbar__select"
          :value="locale"
          aria-label="Language"
          data-wd-key="maputnik-lang-select"
          @change="onLanguageChange"
        >
          <option v-for="(name, code) in supportedLanguages" :key="code" :value="code">{{ name }}</option>
        </select>
      </label>
      <label class="mut-toolbar__select-label" data-wd-key="nav:inspect">
        <span>视图</span>
        <select
          class="mut-input mut-toolbar__select"
          :value="props.mapView"
          title="地图视图模式 (i 切换检查器)"
          data-wd-key="maputnik-select"
          @change="onViewChange"
        >
          <option
            v-for="option in generalViews"
            :key="option.id"
            :value="option.id"
            :disabled="renderer === 'ol' && option.id === 'inspect'"
          >
            {{ option.label }}
          </option>
          <optgroup label="色觉无障碍 (Color accessibility)">
            <option v-for="option in accessibilityViews" :key="option.id" :value="option.id">
              {{ option.label }}
            </option>
          </optgroup>
        </select>
      </label>
    </div>

    <div class="mut-toolbar__group">
      <button type="button" class="mut-btn mut-toolbar__btn" data-wd-key="toolbar-load-demo" @click="loadDemo">
        载入演示样式
      </button>
      <button type="button" class="mut-btn mut-toolbar__btn" data-wd-key="toolbar-new-blank" @click="newBlank">
        新建空白样式
      </button>
    </div>

    <div class="mut-toolbar__group">
      <input
        ref="fileInput"
        class="mut-toolbar__file"
        type="file"
        accept="application/json,.json"
        data-wd-key="toolbar-file-input"
        @change="onFileChange"
      />
      <button type="button" class="mut-btn mut-toolbar__btn" data-wd-key="toolbar-import" @click="pickFile">
        导入 JSON
      </button>
      <button type="button" class="mut-btn mut-toolbar__btn" data-wd-key="toolbar-download-json" @click="exportStyle">
        下载 JSON
      </button>
    </div>

    <span class="mut-toolbar__spacer"></span>

    <span
      class="mut-toolbar__status"
      :class="errorCount > 0 ? 'has-errors' : 'is-ok'"
      data-wd-key="toolbar-validation"
    >{{ errorCount > 0 ? `⚠ ${errorCount} 个校验错误` : "✓ 校验通过" }}</span>

    <div v-if="toast" class="mut-toolbar__toast" :class="`is-${toastKind}`" data-wd-key="toolbar-toast">
      {{ toast }}
    </div>
  </header>
</template>