<script setup lang="ts">
import { ref, watch } from "vue";
import { PUBLIC_STYLES, ensureStyleValidity, type StyleSpecificationWithId } from "@maputnik/core";
import ModalShell from "./ModalShell.vue";
import UrlInput from "../UrlInput.vue";
import Icon from "../Icon.vue";
import { t } from "../../i18n";
import { formatJsonSyntaxError } from "../../style-error";

/**
 * 打开样式弹窗（对应 React 版 ModalOpen.tsx）：
 * 本地文件（点击或拖放）、远程 URL、公共样式画廊三种入口。
 */
const props = withDefaults(defineProps<{
  fileHandle?: FileSystemFileHandle | null;
  url?: string;
}>(), {
  fileHandle: null,
  url: "",
});
const emit = defineEmits<{
  (e: "close"): void;
  (e: "open", style: StyleSpecificationWithId, fileHandle?: FileSystemFileHandle | null): void;
  (e: "update:url", value: string): void;
}>();

const url = ref(props.url ?? "");
watch(() => props.url, value => {
  if (value !== undefined && value !== url.value) url.value = value ?? "";
});
watch(url, value => {
  emit("update:url", value);
}, { flush: "sync" });
const error = ref("");
const loading = ref(false);
const loadingLabel = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
const isDragOver = ref(false);
const brokenThumbs = ref<Record<string, boolean>>({});
let requestId = 0;

function markThumbBroken(id: string) {
  brokenThumbs.value = { ...brokenThumbs.value, [id]: true };
}

function galleryInitial(title: string): string {
  const trimmed = title.trim();
  return trimmed ? trimmed[0]!.toUpperCase() : "?";
}

function parseStyle(value: unknown): StyleSpecificationWithId {
  if (!value || typeof value !== "object") throw new Error(t("Style must be a JSON object"));
  const candidate = value as any;
  if (candidate.version !== 8) throw new Error(t("Unsupported style version (expected 8)"));
  if (!Array.isArray(candidate.layers)) throw new Error(t("Style is missing a layers array"));
  if (!candidate.sources || typeof candidate.sources !== "object" || Array.isArray(candidate.sources)) throw new Error(t("Style is missing a sources object"));
  if (!candidate.layers.every((layer: unknown) => layer && typeof layer === "object" && !Array.isArray(layer)
    && typeof (layer as any).id === "string" && typeof (layer as any).type === "string")) {
    throw new Error(t("Every layer must be an object with string id and type"));
  }
  if (!Object.values(candidate.sources).every(source => source && typeof source === "object" && !Array.isArray(source))) {
    throw new Error(t("Every source must be a JSON object"));
  }
  return ensureStyleValidity(candidate);
}

function finish(style: StyleSpecificationWithId, fileHandle?: FileSystemFileHandle | null) {
  error.value = "";
  loading.value = false;
  loadingLabel.value = "";
  emit("open", style, fileHandle ?? null);
}

async function openFileText(text: string, label: string, handle?: FileSystemFileHandle | null) {
  const id = ++requestId;
  error.value = "";
  loading.value = true;
  loadingLabel.value = label;
  try {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (err) {
      throw new Error(formatJsonSyntaxError(err instanceof Error ? err.message : String(err)));
    }
    const parsed = parseStyle(json);
    if (id !== requestId) return;
    url.value = "";
    finish(parsed, handle);
  } catch (err) {
    if (id !== requestId) return;
    loading.value = false;
    loadingLabel.value = "";
    error.value = err instanceof Error ? err.message : String(err);
  }
}

async function loadFromUrl(target?: string) {
  const raw = (target ?? url.value).trim();
  if (raw === "") {
    error.value = t("Please enter a style URL");
    return;
  }
  const id = ++requestId;
  error.value = "";
  loading.value = true;
  loadingLabel.value = raw;
  try {
    let response: Response;
    try {
      response = await fetch(raw, { mode: "cors", credentials: "same-origin" });
    } catch {
      throw new Error(t("Network request failed"));
    }
    if (!response.ok) throw new Error(`${t("Failed to load style")}（HTTP ${response.status}）`);
    let json: unknown;
    try {
      json = await response.json();
    } catch (err) {
      throw new Error(formatJsonSyntaxError(err instanceof Error ? err.message : String(err)));
    }
    if (id !== requestId) return;
    url.value = raw;
    finish(parseStyle(json));
  } catch (err) {
    if (id !== requestId) return;
    loading.value = false;
    loadingLabel.value = "";
    error.value = err instanceof Error ? err.message : String(err);
  }
}

function cancelLoading() {
  requestId++;
  loading.value = false;
  loadingLabel.value = "";
}

async function openFileInput() {
  const picker = typeof window !== "undefined" ? (window as any).showOpenFilePicker : undefined;
  if (typeof picker === "function") {
    try {
      const [handle] = await picker({
        types: [{ description: "json", accept: { "application/json": [".json"] } }],
        multiple: false,
      }) as FileSystemFileHandle[];
      const file = await handle.getFile();
      await openFile(file, handle);
      return;
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      error.value = err instanceof Error ? err.message : String(err);
      return;
    }
  }
  fileInput.value?.click();
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  await openFile(file);
  input.value = "";
}

async function openFile(file: File, handle?: FileSystemFileHandle | null) {
  try {
    const text = typeof file.text === "function" ? await file.text() : await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
    await openFileText(text, file.name, handle);
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}

function onDragOver(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = true;
}

function onDragLeave(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = false;
}

async function onDrop(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  isDragOver.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) await openFile(file);
}

function onDropzoneKeydown(event: KeyboardEvent) {
  if (event.target !== event.currentTarget) return;
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    void openFileInput();
  }
}
</script>

<template>
  <ModalShell title="Open Style" data-wd-key="modal:open" size="lg" @close="emit('close')">
    <div v-if="loading" class="mut-modal-loading" data-wd-key="modal:loading">
      <span>{{ t("Loading") }} {{ loadingLabel }}…</span>
      <button type="button" class="mut-btn" @click="cancelLoading">{{ t("Cancel") }}</button>
    </div>

    <div v-else class="mut-open-grid">
      <section class="mut-modal-section">
        <h3>{{ t("Open local style") }}</h3>
        <div
          class="mut-dropzone"
          :class="{ 'mut-dropzone--active': isDragOver }"
          data-wd-key="modal:open.dropzone"
          role="button"
          tabindex="0"
          @dragover="onDragOver"
          @dragleave="onDragLeave"
          @drop="onDrop"
          @click="openFileInput"
          @keydown="onDropzoneKeydown"
        >
          <p>{{ t("Drag and drop a style JSON file here, or") }}</p>
          <button type="button" class="mut-btn" data-wd-key="modal:open.file" @click.stop="openFileInput">
            {{ t("Open file") }}
          </button>
          <input
            ref="fileInput"
            class="mut-visually-hidden"
            type="file"
            accept=".json,application/json"
            :aria-label="t('Style file')"
            data-wd-key="modal:open.file.input"
            @click.stop
            @change="onFileChange"
          />
        </div>
      </section>

      <section class="mut-modal-section">
        <h3>{{ t("Open from URL") }}</h3>
        <div class="mut-list-editor__row mut-open-url-row">
          <UrlInput
            :model-value="url"
            placeholder="https://example.com/style.json"
            :aria-label="t('Style URL')"
            data-wd-key="modal:open.url.input"
            @input="url = $event ?? ''"
            @update:model-value="url = $event ?? ''"
            @keydown.enter="loadFromUrl()"
          />
          <button
            type="button"
            class="mut-btn mut-btn--primary"
            data-wd-key="modal:open.url.button"
            :disabled="url.length < 1"
            @click="loadFromUrl()"
          >
            {{ t("Load") }}
          </button>
        </div>
      </section>
    </div>

    <p v-if="error" class="mut-modal-error maputnik-modal-error" role="alert" data-wd-key="modal:open.error">
      {{ error }}
      <button type="button" class="mut-icon-btn mut-modal-error__close" :aria-label="t('Close error')" @click="error = ''"><Icon name="x" :size="14" /></button>
    </p>

    <section class="mut-modal-section">
      <h3>{{ t("Gallery") }}</h3>
      <div class="mut-gallery">
        <button
          v-for="item in PUBLIC_STYLES"
          :key="item.id"
          type="button"
          class="mut-gallery__item"
          :data-wd-key="`open:gallery:${item.id}`"
          :disabled="loading"
          @click="loadFromUrl(item.url)"
        >
          <span class="mut-gallery__thumbwrap" :class="{ 'is-fallback': brokenThumbs[item.id] }" aria-hidden="true">
            <span class="mut-gallery__thumb-mark">{{ galleryInitial(item.title) }}</span>
            <img
              v-if="!brokenThumbs[item.id]"
              class="mut-gallery__thumb"
              :src="item.thumbnail"
              alt=""
              loading="lazy"
              decoding="async"
              @error="markThumbBroken(item.id)"
            />
          </span>
          <span class="mut-gallery__title">{{ t(item.title) }}</span>
        </button>
      </div>
    </section>
  </ModalShell>
</template>