<script setup lang="ts">
import { computed, ref } from "vue";
import { createExportHtml, exportBaseName, serializeExportStyle } from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import { downloadText } from "../../download";
import FieldBlock from "../FieldBlock.vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";

/**
 * 导出样式弹窗（对应 React 版 ModalExport.tsx）：
 * 维护 access token，支持下载样式 JSON、另存为（File System Access API）与生成独立 HTML。
 */
const props = defineProps<{ maplibreVersion?: string; fileHandle?: FileSystemFileHandle | null }>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "set-file-handle", handle: FileSystemFileHandle | null): void;
}>();

const ctx = useCordis();
const state = useStyleState(ctx);
const style = computed(() => state.style.value);
const metadata = computed<Record<string, any>>(() => (style.value.metadata as Record<string, any>) ?? {});
const status = ref("");
const statusError = ref(false);

function reportSaveError(err: unknown) {
  if ((err as any)?.name === "AbortError") return;
  statusError.value = true;
  status.value = `${t("Save failed")}: ${err instanceof Error ? err.message : String(err)}`;
}

const tokens = [
  { key: "maputnik:openmaptiles_access_token", label: "OpenMapTiles / MapTiler access token" },
  { key: "maputnik:thunderforest_access_token", label: "Thunderforest access token" },
  { key: "maputnik:stadia_access_token", label: "Stadia access token" },
  { key: "maputnik:locationiq_access_token", label: "LocationIQ access token" },
];

function setToken(key: string, value: string) {
  ctx.style.setStyleMetadataProperty(key, value === "" ? undefined : value);
}

async function writeHandle(handle: FileSystemFileHandle, text: string, name: string) {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
  statusError.value = false;
  status.value = `${t("Saved")} ${name}`;
  emit("close");
}

async function pickHandle(name: string): Promise<FileSystemFileHandle | null> {
  const picker = typeof window !== "undefined" ? (window as any).showSaveFilePicker : undefined;
  if (typeof picker !== "function") return null;
  try {
    const handle = await picker({
      suggestedName: name,
      types: [{ description: "JSON", accept: { "application/json": [".json"] } }],
    }) as FileSystemFileHandle;
    emit("set-file-handle", handle);
    return handle;
  } catch (err: any) {
    if (err?.name === "AbortError") return null;
    throw err;
  }
}

async function exportJSON() {
  status.value = "";
  statusError.value = false;
  try {
    const name = `${exportBaseName(style.value)}.json`;
    const text = serializeExportStyle(style.value);
    const picker = typeof window !== "undefined" ? (window as any).showSaveFilePicker : undefined;
    if (typeof picker !== "function") {
      downloadText(name, text, "application/json");
      status.value = `${t("Saved")} ${name}`;
      return;
    }
    const handle = props.fileHandle ?? await pickHandle(name);
    if (handle) await writeHandle(handle, text, name);
  } catch (err) {
    reportSaveError(err);
  }
}

async function saveAs() {
  status.value = "";
  statusError.value = false;
  try {
    const text = serializeExportStyle(style.value);
    const name = `${exportBaseName(style.value)}.json`;
    const picker = typeof window !== "undefined" ? (window as any).showSaveFilePicker : undefined;
    if (typeof picker !== "function") {
      downloadText(name, text, "application/json");
      status.value = `${t("Saved")} ${name}`;
      return;
    }
    const handle = await pickHandle(name);
    if (handle) await writeHandle(handle, text, name);
  } catch (err) {
    reportSaveError(err);
  }
}

function exportHTML() {
  statusError.value = false;
  const name = `${exportBaseName(style.value)}.html`;
  const html = createExportHtml(style.value, { maplibreVersion: props.maplibreVersion });
  downloadText(name, html, "text/html");
  status.value = `${t("Saved")} ${name}`;
}
</script>

<template>
  <ModalShell title="Save Style" data-wd-key="modal:export" size="md" @close="emit('close')">
    <section class="mut-modal-section">
      <h3>{{ t("Save Style") }}</h3>
      <p class="mut-modal-hint">{{ t("Save the JSON style to your computer.") }}</p>
      <h4 class="mut-modal-subtitle">{{ t("Access tokens") }}</h4>
      <div class="mut-form-grid">
        <FieldBlock
          v-for="token in tokens"
          :key="token.key"
          :label="t(token.label)"
          :field-spec="{ doc: t('Access token stored in style metadata for URL templates containing {key}.') }"
        >
          <input
            class="mut-input mut-input--mono"
            type="text"
            :value="metadata[token.key] ?? ''"
            :aria-label="t(token.label)"
            :data-wd-key="`modal:export.${token.key}`"
            @change="setToken(token.key, ($event.target as HTMLInputElement).value)"
          />
        </FieldBlock>
      </div>
    </section>

    <div class="mut-modal-actions">
      <button type="button" class="mut-btn" data-wd-key="modal:export.save" @click="exportJSON">{{ t("Save") }}</button>
      <button type="button" class="mut-btn" data-wd-key="modal:export.save-as" @click="saveAs">{{ t("Save as") }}</button>
      <button type="button" class="mut-btn mut-btn--primary" data-wd-key="modal:export.html" @click="exportHTML">{{ t("Create HTML") }}</button>
    </div>
    <p
      v-if="status"
      class="mut-modal-status"
      :class="{ 'mut-modal-status--error': statusError }"
      :role="statusError ? 'alert' : 'status'"
      data-wd-key="modal:export.status"
    >{{ status }}</p>
  </ModalShell>
</template>