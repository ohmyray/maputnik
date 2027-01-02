<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  PUBLIC_SOURCES,
  SOURCE_EDITOR_MODES,
  createDefaultSource,
  generateUid,
  isPlainObject,
  sourceEditorMode,
  type SourceEditorMode,
  type SourceSpecification,
} from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import FieldBlock from "../FieldBlock.vue";
import Icon from "../Icon.vue";
import HighlightText from "../HighlightText.vue";
import ModalShell from "./ModalShell.vue";
import SourceTypeEditor from "./SourceTypeEditor.vue";
import { t } from "../../i18n";

/**
 * 数据源管理弹窗（对应 React 版 ModalSources.tsx）：
 * 编辑已有 source、从公共数据源列表添加、或输入 id + 类型创建新的 source。
 */
const emit = defineEmits<{ (e: "close"): void }>();

const ctx = useCordis();
const state = useStyleState(ctx);

const styleSources = computed<Record<string, any>>(() => (
  isPlainObject(state.style.value.sources) ? state.style.value.sources as Record<string, any> : {}
));
const sourcesRootInvalid = computed(() => !isPlainObject(state.style.value.sources));
const sourceIds = computed(() => Object.keys(styleSources.value));
const sourceFilter = ref("");
const sourceFilterQuery = computed(() => sourceFilter.value.trim().toLowerCase());
const sourceFilterActive = computed(() => sourceFilterQuery.value.length > 0);
const filteredSourceIds = computed(() => {
  if (!sourceFilterActive.value) return sourceIds.value;
  const query = sourceFilterQuery.value;
  return sourceIds.value.filter(id => id.toLowerCase().includes(query));
});

function clearSourceFilter() {
  sourceFilter.value = "";
}

// 数据源较少时不需要筛选器；删除数据源后自动收起并清空筛选条件。
watch(() => sourceIds.value.length, length => {
  if (length <= 3) clearSourceFilter();
});

const protocol = typeof window !== "undefined" && ["http:", "https:"].includes(window.location.protocol)
  ? window.location.protocol
  : "https:";

const newSourceId = ref(generateUid("source"));
const newSourceMode = ref<SourceEditorMode>("tilejson_vector");
const newSource = ref<Record<string, any>>(createDefaultSource(newSourceMode.value, protocol) as Record<string, any>);
const addError = ref("");

function onNewModeChange() {
  // 对应 React defaultSource：切换编辑模式时只在同类字段间沿用上一份草稿的值，
  // 不把 url/tiles 等无关字段带入新模式，避免生成的 source 同时包含 url 与 tiles。
  newSource.value = createDefaultSource(newSourceMode.value, protocol, newSource.value as Record<string, any>) as Record<string, any>;
  addError.value = "";
}

function sourceValue(id: string): unknown {
  return styleSources.value[id];
}

function isInvalidSourceEntry(id: string): boolean {
  return !isPlainObject(sourceValue(id));
}

function activeSource(id: string): Record<string, any> {
  const source = sourceValue(id);
  return isPlainObject(source) ? source : {};
}

function activeSourceMode(id: string): SourceEditorMode | null {
  const source = sourceValue(id);
  return isPlainObject(source) ? sourceEditorMode(source as SourceSpecification) : null;
}

function updateSource(id: string, source: Record<string, any>) {
  ctx.style.changeSource(id, source as SourceSpecification);
}

function deleteSource(id: string) {
  ctx.style.deleteSource(id);
}

function addNewSource() {
  const id = newSourceId.value.trim();
  if (id === "") {
    addError.value = t("Source ID cannot be empty");
    return;
  }
  if (id === "__proto__") {
    addError.value = t("Source ID cannot be __proto__");
    return;
  }
  if (Object.prototype.hasOwnProperty.call(styleSources.value, id)) {
    addError.value = t("A source with this ID already exists");
    return;
  }
  addError.value = "";
  ctx.style.addSource(id, newSource.value as SourceSpecification);
  newSourceId.value = generateUid("source");
  newSource.value = createDefaultSource(newSourceMode.value, protocol) as Record<string, any>;
}

const publicSourceEntries = computed(() => Object.entries(PUBLIC_SOURCES).filter(([key]) => !Object.prototype.hasOwnProperty.call(styleSources.value, key)));

function addPublicSource(key: string) {
  const { title: _title, ...source } = PUBLIC_SOURCES[key] as any;
  ctx.style.addSource(key, source as SourceSpecification);
}

function suggestSourceId() {
  if (newSourceId.value === "") newSourceId.value = generateUid("source");
}

function removeSourceLabel(id: string): string {
  return t("Remove '{{sourceId}}' source").replace("{{sourceId}}", id);
}
</script>

<template>
  <ModalShell title="Sources" data-wd-key="modal:sources" size="lg" @close="emit('close')">
    <section class="mut-modal-section">
      <p
        v-if="sourcesRootInvalid"
        class="mut-modal-error maputnik-modal-error"
        role="alert"
        data-wd-key="modal:sources.invalid-root"
      >{{ t("Style sources structure is invalid (expected an object). Adding a source rebuilds the list; you can also fix it in the code editor.") }}</p>
      <h3>
        {{ t("Active Sources") }}
        <span v-if="sourceIds.length" class="mut-modal-section__count" aria-live="polite">{{ sourceFilterActive ? `${filteredSourceIds.length} / ${sourceIds.length}` : sourceIds.length }}</span>
      </h3>
      <div v-if="sourceIds.length > 3" class="mut-list-filter mut-modal-section__filter">
        <span class="mut-list-filter__icon" aria-hidden="true"><Icon name="search" :size="14" /></span>
        <input
          v-model="sourceFilter"
          type="search"
          class="mut-list-filter__input"
          :placeholder="t('Filter sources…')"
          :aria-label="t('Filter sources…')"
          data-wd-key="modal:sources.filter"
          autocomplete="off"
          spellcheck="false"
          @keydown.esc="clearSourceFilter"
        />
        <button
          v-if="sourceFilter"
          type="button"
          class="mut-list-filter__clear"
          :aria-label="t('Clear filter')"
          :title="t('Clear filter')"
          data-wd-key="modal:sources.filter-clear"
          @click="clearSourceFilter"
        >
          <Icon name="x" :size="13" />
        </button>
      </div>
      <p v-if="sourceIds.length === 0" class="mut-empty">{{ t("No sources in this style") }}</p>
      <div
        v-else-if="sourceFilterActive && filteredSourceIds.length === 0"
        role="status"
        class="mut-empty mut-empty--stacked mut-source-filter-empty"
      >
        <span class="mut-empty__icon" aria-hidden="true"><Icon name="search" :size="20" /></span>
        <span>{{ t("No matching sources") }}</span>
        <button
          type="button"
          class="mut-btn mut-btn--ghost"
          data-wd-key="modal:sources.filter-reset"
          @click="clearSourceFilter"
        >{{ t("Clear filter") }}</button>
      </div>
      <article v-for="id in filteredSourceIds" :key="id" class="mut-source-card" :data-wd-key="`source-item:${id}`">
        <header class="mut-source-card__header">
          <strong class="mut-source-card__id">#<HighlightText :text="id" :query="sourceFilterQuery" /></strong>
          <button
            type="button"
            class="mut-btn mut-btn--danger"
            :aria-label="removeSourceLabel(id)"
            :data-wd-key="`source-delete:${id}`"
            @click="deleteSource(id)"
          >
            {{ t("Delete source") }}
          </button>
        </header>
        <SourceTypeEditor
          v-if="activeSourceMode(id)"
          :source="activeSource(id)"
          :mode="activeSourceMode(id) as SourceEditorMode"
          @update:source="updateSource(id, $event)"
        />
        <p
          v-else-if="isInvalidSourceEntry(id)"
          class="mut-empty"
          role="alert"
          :data-wd-key="`source-invalid:${id}`"
        >{{ t("Invalid source entry") }}</p>
        <p v-else class="mut-empty">{{ t("Unsupported source type") }}</p>
      </article>
    </section>

    <section class="mut-modal-section">
      <h3>{{ t("Choose Public Source") }}</h3>
      <p class="mut-modal-hint">{{ t("Add one of the publicly available sources to your style.") }}</p>
      <p v-if="publicSourceEntries.length === 0" class="mut-empty">{{ t("All public sources are already added") }}</p>
      <div class="mut-source-public-list">
        <button
          v-for="[key, source] in publicSourceEntries"
          :key="key"
          type="button"
          class="mut-btn"
          :data-wd-key="`public-source:${key}`"
          @click="addPublicSource(key)"
        >{{ source.title }}</button>
      </div>
    </section>

    <section class="mut-modal-section">
      <h3>{{ t("Add New Source") }}</h3>
      <p class="mut-modal-hint">{{ t("Add a new source to your style. You can only choose the source type and id at creation time!") }}</p>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Source ID')" :error="addError">
          <div class="mut-list-editor__row">
            <input
              v-model="newSourceId"
              class="mut-input mut-input--mono"
              type="text"
              :placeholder="t('Source ID')"
              :aria-label="t('Source ID')"
              data-wd-key="modal:sources.add.source_id"
            />
            <button type="button" class="mut-btn" @click="suggestSourceId">{{ t("Generate") }}</button>
          </div>
        </FieldBlock>
        <FieldBlock :label="t('Source Type')">
          <select
            v-model="newSourceMode"
            class="mut-select"
            :aria-label="t('Source Type')"
            data-wd-key="modal:sources.add.source_type"
            @change="onNewModeChange"
          >
            <option v-for="option in SOURCE_EDITOR_MODES" :key="option.mode" :value="option.mode">{{ t(option.label) }}</option>
          </select>
        </FieldBlock>
      </div>
      <div class="mut-source-card mut-source-card--draft">
        <SourceTypeEditor :source="newSource" :mode="newSourceMode" @update:source="newSource = $event" />
      </div>
      <button type="button" class="mut-btn mut-btn--primary" data-wd-key="modal:sources.add.add_source" @click="addNewSource">
        {{ t("Add Source") }}
      </button>
    </section>
  </ModalShell>
</template>