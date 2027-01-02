<script setup lang="ts">
import { computed, ref } from "vue";
import { createExportHtml, exportBaseName, isPlainObject, serializeExportStyle } from "@maputnik/core";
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
const metadata = computed<Record<string, any>>(() => (
  isPlainObject(style.value.metadata) ? style.value.metadata : {}
));
const status = ref("");
const statusError = ref(false);

function metadataText(key: string): string {
  const value = metadata.value[key];
  return typeof value === "string" ? value : "";
}

function reportSaveError(err: unknown) {
  if ((err as any)?.name === "AbortError") return;
  statusError.value = true;
  status.value = `${t("Save failed")}: ${err instanceof Error ? err.message : String(err)}`;
}

const tokens = computed(() => [
  {
    key: "maputnik:openmaptiles_access_token",
    fieldSpec: {
      label: t("MapTiler Access Token"),
      doc: t("Public access token for MapTiler Cloud."),
      docUrl: "https://docs.maptiler.com/cloud/api/authentication-key/",
      docUrlLinkText: t("Learn More"),
    },
  },
  {
    key: "maputnik:thunderforest_access_token",
    fieldSpec: {
      label: t("Thunderforest Access Token"),
      doc: t("Public access token for Thunderforest services."),
      docUrl: "https://www.thunderforest.com/docs/apikeys/",
      docUrlLinkText: t("Learn More"),
    },
  },
  {
    key: "maputnik:stadia_access_token",
    fieldSpec: {
      label: t("Stadia Maps API Key"),
      doc: t("API key for Stadia Maps."),
      docUrl: "https://docs.stadiamaps.com/authentication/",
      docUrlLinkText: t("Learn More"),
    },
  },
  {
    key: "maputnik:locationiq_access_token",
    fieldSpec: {
      label: t("LocationIQ Access Token"),
      doc: t("Public access token for LocationIQ services."),
      docUrl: "https://docs.locationiq.com/docs/maps",
      docUrlLinkText: t("Learn More"),
    },
  },
]);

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
  status.value = "";
  statusError.value = false;
  try {
    const name = `${exportBaseName(style.value)}.html`;
    const html = createExportHtml(style.value, { maplibreVersion: props.maplibreVersion });
    downloadText(name, html, "text/html");
    status.value = `${t("Saved")} ${name}`;
  } catch (err) {
    reportSaveError(err);
  }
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
          :label="token.fieldSpec.label"
          :field-spec="token.fieldSpec"
        >
          <input
            class="mut-input mut-input--mono"
            type="text"
            :value="metadataText(token.key)"
            :aria-label="token.fieldSpec.label"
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