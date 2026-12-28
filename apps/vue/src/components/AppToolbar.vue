<script setup lang="ts">
import { computed, ref } from "vue";
import { useCordis, useStyleState } from "@maputnik/vue-ui";
import { createBlankStyle, createDemoStyle } from "../demo-style";

/**
 * 顶部工具栏：撤销/重做、载入演示样式、新建空白样式、导入/导出 JSON、校验状态。
 * 它只是一个普通组件：所有命令直接调用 Cordis 服务 `ctx.style`。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

const fileInput = ref<HTMLInputElement | null>(null);
const toast = ref("");
const toastKind = ref<"info" | "error">("info");
let toastTimer: number | undefined;

const errorCount = computed(() => state.errors.value.length);
const styleName = computed(() => state.style.value.name || state.style.value.id || "未命名样式");

function flash(text: string, kind: "info" | "error" = "info") {
  toast.value = text;
  toastKind.value = kind;
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (toast.value === text) toast.value = "";
  }, 3200);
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
      <button type="button" class="mut-btn mut-toolbar__btn" data-wd-key="toolbar-export" @click="exportStyle">
        导出 JSON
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