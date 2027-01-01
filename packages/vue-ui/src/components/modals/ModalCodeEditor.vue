<script setup lang="ts">
import { computed, ref } from "vue";
import type { StyleSpecificationWithId } from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import JsonCodeEditor from "../JsonCodeEditor.vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";

/**
 * 完整样式 JSON 代码编辑器弹窗（对应 React 版 ModalCodeEditor.tsx）：
 * 直接编辑整个样式对象；只接受带 version / layers / sources 的合法 JSON。
 * 编辑器使用 `lint-type="style"`，由 CodeMirror 通过 lintStyle 标出 style-spec 语义错误位置。
 */
const emit = defineEmits<{ (e: "close"): void }>();

const ctx = useCordis();
const state = useStyleState(ctx);
const style = computed(() => state.style.value);
const error = ref("");

function onUpdate(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    error.value = t("Style must be a JSON object");
    return;
  }
  const candidate = value as any;
  if (!Array.isArray(candidate.layers) || !candidate.sources || typeof candidate.sources !== "object" || Array.isArray(candidate.sources)) {
    error.value = t("Style is missing a layers array or sources object");
    return;
  }
  if (!candidate.layers.every((layer: unknown) => layer && typeof layer === "object" && !Array.isArray(layer)
    && typeof (layer as any).id === "string" && typeof (layer as any).type === "string")) {
    error.value = t("Every layer must be an object with string id and type");
    return;
  }
  if (!Object.values(candidate.sources).every(source => source && typeof source === "object" && !Array.isArray(source))) {
    error.value = t("Every source must be a JSON object");
    return;
  }
  error.value = "";
  ctx.style.updateStyle({
    ...candidate,
    version: 8,
    id: candidate.id ?? ctx.style.style.id,
  } as StyleSpecificationWithId);
}
</script>

<template>
  <ModalShell title="Code Editor" data-wd-key="modal:code-editor" size="lg" @close="emit('close')">
    <p class="mut-modal-hint">{{ t("Edit the complete style JSON. Changes are applied as soon as the JSON is valid.") }}</p>
    <p v-if="error" class="mut-modal-error maputnik-modal-error" role="alert">{{ error }}</p>
    <JsonCodeEditor :model-value="style" lint-type="style" :aria-label="t('Style JSON')" @update:model-value="onUpdate" />
  </ModalShell>
</template>