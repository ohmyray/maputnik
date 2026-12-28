<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import { useCordis, useStyleState } from "@maputnik/vue-ui";
import type { MappedError } from "@maputnik/core";
import AppToolbar from "./components/AppToolbar.vue";

/**
 * 应用外壳：只负责布局与底部校验错误栏。
 * 左 / 中 / 右三个区域全部由 `ctx.ui.panelsIn(area)` 动态决定，
 * 面板组件本身通过 Cordis 插件注册（见 packages/vue-ui/src/plugins 与 apps/vue/src/plugins）。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

const leftPanels = computed(() => ctx.ui.panelsIn("left"));
const centerPanels = computed(() => ctx.ui.panelsIn("center"));
const rightPanels = computed(() => ctx.ui.panelsIn("right"));

const errors = computed(() => state.errors.value);
const visibleErrors = computed(() => errors.value.slice(0, 50));

function errorLabel(error: MappedError): string {
  if (error.parsed?.type === "layer") {
    const layer = state.layers.value[error.parsed.data.index];
    const id = layer ? layer.id : `#${error.parsed.data.index}`;
    return `[${id}] ${error.parsed.data.message ?? error.message}`;
  }
  return error.message;
}

function focusError(error: MappedError) {
  if (error.parsed?.type === "layer") {
    ctx.style.selectLayer(error.parsed.data.index);
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.closest(".cm-editor")) return true;
  return false;
}

function onKeydown(event: KeyboardEvent) {
  const mod = event.metaKey || event.ctrlKey;
  if (!mod) return;
  const key = event.key.toLowerCase();
  if (key === "z" && !event.shiftKey) {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
    ctx.style.undo();
  } else if ((key === "z" && event.shiftKey) || (key === "y" && event.ctrlKey)) {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
    ctx.style.redo();
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div class="mut-app">
    <AppToolbar />

    <div class="mut-app__body">
      <aside class="mut-app__pane mut-app__pane--left">
        <div
          v-for="panel in leftPanels"
          :key="panel.id"
          class="mut-app__panel"
          role="region"
          :aria-label="panel.title"
          :data-panel-id="panel.id"
        >
          <component :is="panel.component" v-bind="panel.props" />
        </div>
      </aside>

      <section class="mut-app__pane mut-app__pane--center">
        <div
          v-for="panel in centerPanels"
          :key="panel.id"
          class="mut-app__panel"
          role="region"
          :aria-label="panel.title"
          :data-panel-id="panel.id"
        >
          <component :is="panel.component" v-bind="panel.props" />
        </div>
      </section>

      <main class="mut-app__pane mut-app__pane--right">
        <div
          v-for="panel in rightPanels"
          :key="panel.id"
          class="mut-app__panel"
          role="region"
          :aria-label="panel.title"
          :data-panel-id="panel.id"
        >
          <component :is="panel.component" v-bind="panel.props" />
        </div>
      </main>
    </div>

    <footer
      class="mut-app__status"
      :class="{ 'has-errors': errors.length > 0 }"
      data-wd-key="validation-status"
    >
      <template v-if="errors.length > 0">
        <span class="mut-app__status-count">⚠ {{ errors.length }} 个校验错误</span>
        <ul class="mut-app__error-list">
          <li v-for="(error, idx) in visibleErrors" :key="idx">
            <button
              type="button"
              class="mut-app__error-item"
              :title="error.message"
              @click="focusError(error)"
            >{{ errorLabel(error) }}</button>
          </li>
        </ul>
      </template>
      <span v-else class="mut-app__status-ok">✓ 样式校验通过，没有发现错误</span>
    </footer>
  </div>
</template>