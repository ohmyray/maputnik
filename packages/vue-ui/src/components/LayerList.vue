<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { collectLayerErrors, getLayerTypes } from "@maputnik/core";
import type { StyleLayer } from "@maputnik/core";
import { useCordis } from "../context";
import { useStyleState } from "../composables/useStyleState";
import ModalAddLayer from "./modals/ModalAddLayer.vue";
import Icon from "./Icon.vue";
import HighlightText from "./HighlightText.vue";
import { t } from "../i18n";
import { formatLayerType } from "../labels";

/**
 * 图层列表（对应 React 版 LayerList.tsx）：
 * 选择/添加/切换可见性/复制删除/拖拽排序，按 ID 前缀分组折叠，
 * 列表按“地图渲染顺序反向”展示（最上层在最前）。
 */
const ctx = useCordis();
const state = useStyleState(ctx);

const newLayerType = ref("fill");
const layerTypes = getLayerTypes();
const listEl = ref<HTMLElement | null>(null);
const collapsed = ref<Record<string, boolean>>({});
const dragSourceIndex = ref<number | null>(null);
const dragTargetIndex = ref<number | null>(null);
const addModalOpen = ref(false);
const layerFilter = ref("");

interface LayerRow {
  /** 供模板安全访问的图层对象；畸形条目使用空对象占位，避免直接读取 null/原始值。 */
  layer: StyleLayer;
  isObject: boolean;
  index: number;
  errorCount: number;
  domId: string;
  dataKey: string;
  stateKey: string;
  idText: string;
  typeText: string;
  groupPrefix: string;
}

function isLayerObject(value: unknown): value is StyleLayer {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function layerPrefix(name: string): string {
  return name.replace(" ", "-").replace("_", "-").split("-")[0] || t("Unnamed");
}

function rowIdText(value: unknown): string {
  if (!isLayerObject(value)) return t("Invalid layer");
  const id = (value as any).id;
  if (typeof id === "string") return id === "" ? "[empty_string]" : id;
  if (typeof id === "number" || typeof id === "boolean") return String(id);
  return t("Unnamed layer");
}

function rowTypeText(value: unknown): string {
  if (!isLayerObject(value)) return t("Unknown type");
  const type = (value as any).type;
  if (typeof type === "string" && type !== "") return formatLayerType(type);
  return t("Unknown type");
}

function decorateRows(layerList: unknown[]): LayerRow[] {
  const seen = new Map<string, number>();
  return layerList.map((rawLayer, index) => {
    const layerObject = isLayerObject(rawLayer);
    const rawId = layerObject ? (rawLayer as any).id : undefined;
    const hasStringId = typeof rawId === "string";
    const occurrence = hasStringId ? seen.get(rawId) ?? 0 : 0;
    if (hasStringId) seen.set(rawId, occurrence + 1);
    const dataKey = hasStringId && rawId !== "" ? rawId : `unnamed-${index}`;
    return {
      layer: layerObject ? (rawLayer as StyleLayer) : ({} as StyleLayer),
      isObject: layerObject,
      index,
      errorCount: Object.keys(collectLayerErrors(state.errors.value, index)).length,
      domId: hasStringId && rawId !== "" ? `layers-list-${rawId}-${occurrence}` : `layers-list-unnamed-${index}`,
      dataKey,
      stateKey: hasStringId ? `id:${rawId}#${occurrence}` : `slot:${index}`,
      idText: rowIdText(rawLayer),
      typeText: rowTypeText(rawLayer),
      // 缺失/非字符串 id 的畸形行不参与前缀分组，避免单个异常图层被折叠隐藏
      groupPrefix: hasStringId ? layerPrefix(rawId) : `slot-${index}`,
    };
  });
}

const rows = computed(() => decorateRows(state.layers.value).reverse());
const layersRootInvalid = computed(() => !Array.isArray(state.style.value.layers));

function buildGroups(layerList: unknown[]): Array<{ key: string; prefix: string; rows: LayerRow[] }> {
  const ordered = decorateRows(layerList).reverse();
  const result: Array<{ key: string; prefix: string; rows: LayerRow[] }> = [];
  for (const row of ordered) {
    const prefix = row.groupPrefix;
    const last = result[result.length - 1];
    if (last && last.prefix === prefix) {
      last.rows.push(row);
    } else {
      result.push({ key: prefix, prefix, rows: [row] });
    }
  }
  return result.map(group => ({
    ...group,
    key: `${group.prefix}-${group.rows[group.rows.length - 1].index}`,
  }));
}

const groups = computed(() => buildGroups(state.layers.value));
const layerFilterQuery = computed(() => layerFilter.value.trim().toLowerCase());
const layerFilterActive = computed(() => layerFilterQuery.value.length > 0);

function matchesLayerFilter(row: LayerRow): boolean {
  if (!layerFilterActive.value) return true;
  const query = layerFilterQuery.value;
  if (!row.isObject) {
    return [row.idText, row.typeText].some(value => value.toLowerCase().includes(query));
  }
  const layer = row.layer as any;
  const fields = [row.idText, layer.id, row.typeText, layer.type, layer.source, layer["source-layer"]];
  return fields.some(value => typeof value === "string" && value.toLowerCase().includes(query));
}

const filteredRows = computed(() => rows.value.filter(row => matchesLayerFilter(row)));

/** 筛选时按当前可见行重新按前缀分组，并使用固定的展示 key 避免与原分组折叠状态互相影响。 */
const visibleGroups = computed(() => {
  if (!layerFilterActive.value) return groups.value;
  const result: Array<{ key: string; prefix: string; rows: LayerRow[] }> = [];
  for (const row of filteredRows.value) {
    const prefix = row.groupPrefix;
    const last = result[result.length - 1];
    if (last && last.prefix === prefix) {
      last.rows.push(row);
    } else {
      result.push({ key: `filter:${prefix}:${row.index}`, prefix, rows: [row] });
    }
  }
  return result;
});

function clearLayerFilter() {
  layerFilter.value = "";
}

// 筛选条件变化后回到结果顶部，避免沿用长列表的旧滚动位置把首行裁掉；
// 清空筛选时滚回当前选中图层，保持上下文。
watch(layerFilterQuery, async () => {
  await nextTick();
  const list = listEl.value;
  if (!list) return;
  if (layerFilterActive.value) {
    list.scrollTop = 0;
    return;
  }
  const selected = list.querySelector<HTMLElement>("[data-selected='true']");
  if (selected && typeof selected.scrollIntoView === "function") {
    selected.scrollIntoView({ block: "nearest" });
  }
});

function visibleRowButtons(): HTMLElement[] {
  const root = listEl.value;
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(".mut-layer-item__main")).filter(button => {
    const group = button.closest<HTMLElement>(".mut-layer-list__group-items");
    return !group || group.style.display !== "none";
  });
}

async function focusFirstFilteredRow() {
  await nextTick();
  visibleRowButtons()[0]?.focus();
}

async function selectFirstFilteredRow() {
  const first = filteredRows.value[0];
  if (!first) return;
  ctx.style.selectLayer(first.index);
  await nextTick();
  const selected = listEl.value?.querySelector<HTMLElement>(".mut-layer-item[data-selected='true'] .mut-layer-item__main");
  selected?.focus();
}

function onListKeydown(event: KeyboardEvent) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const target = event.target as HTMLElement | null;
  const current = target?.closest<HTMLElement>(".mut-layer-item__main");
  if (!current) return;
  const buttons = visibleRowButtons();
  const index = buttons.indexOf(current);
  if (index < 0) return;
  let nextIndex = index;
  if (event.key === "ArrowDown") nextIndex = Math.min(buttons.length - 1, index + 1);
  if (event.key === "ArrowUp") nextIndex = Math.max(0, index - 1);
  if (event.key === "Home") nextIndex = 0;
  if (event.key === "End") nextIndex = buttons.length - 1;
  if (nextIndex === index) return;
  event.preventDefault();
  buttons[nextIndex]?.focus();
}

// 对应 React preserveLayerGroupState：按存活的 layer id 延续折叠/展开状态，
// 删除后相邻组合并时，只要有一边原本展开，合并后的组保持展开。
// 直接初始化为当前图层列表：watch 非 immediate，若用延迟初始化，
// 首次图层变化（如复制/插入图层导致索引键偏移）会跳过状态迁移并错误折叠分组。
let previousLayers: StyleLayer[] = state.layers.value;
watch(() => state.layers.value, (nextLayers) => {
  const collapsedByLayer = new Map<string, boolean>();
  for (const group of buildGroups(previousLayers)) {
    const collapsedValue = isGroupCollapsed(group.key);
    for (const row of group.rows) collapsedByLayer.set(row.stateKey, collapsedValue);
  }
  const next: Record<string, boolean> = {};
  for (const group of buildGroups(nextLayers)) {
    next[group.key] = group.rows.every(row => collapsedByLayer.get(row.stateKey) !== false);
  }
  collapsed.value = next;
  previousLayers = nextLayers;
});

const collapsibleGroups = computed(() => groups.value.filter(group => group.rows.length > 1));
// 对应 React LayerList：collapsedGroups 中未记录的组默认视为折叠
function isGroupCollapsed(groupKey: string): boolean {
  if (layerFilterActive.value) return false;
  const value = collapsed.value[groupKey];
  return value === undefined ? true : value;
}
const allCollapsed = computed(() =>
  collapsibleGroups.value.length > 0 && collapsibleGroups.value.every(group => isGroupCollapsed(group.key)));

function isHidden(layer: StyleLayer): boolean {
  return (layer as any).layout?.visibility === "none";
}

function isRowVisible(group: { key: string; rows: unknown[] }, index: number): boolean {
  if (layerFilterActive.value || group.rows.length <= 1) return true;
  return !isGroupCollapsed(group.key) || index === state.selectedLayerIndex.value;
}

function isGroupListVisible(group: { key: string; rows: Array<{ index: number }> }): boolean {
  if (layerFilterActive.value || group.rows.length <= 1 || !isGroupCollapsed(group.key)) return true;
  // 分组折叠时仍展示当前选中图层（对应 React 的 maputnik-layer-list-item-collapsed 仅隐藏非选中行）
  return group.rows.some(row => row.index === state.selectedLayerIndex.value);
}

/** 图层 id 与类型同名（如 background/background）时不再重复显示类型徽标，给图层名留出宽度。 */
function showTypeBadge(row: LayerRow): boolean {
  if (!row.isObject) return true;
  const id = (row.layer as any).id;
  const type = (row.layer as any).type;
  const idText = typeof id === "string" ? id.toLowerCase() : "";
  const typeText = typeof type === "string" ? type.toLowerCase() : "";
  return !(idText !== "" && idText === typeText);
}

function toggleRowVisibility(index: number, isObject: boolean) {
  if (!isObject) return;
  ctx.style.toggleLayerVisibility(index);
}

function duplicateRowItem(index: number, isObject: boolean, event: MouseEvent) {
  event.stopPropagation();
  if (!isObject) return;
  ctx.style.duplicateLayer(index);
}

function toggleGroup(groupKey: string) {
  if (layerFilterActive.value) return;
  collapsed.value = { ...collapsed.value, [groupKey]: !isGroupCollapsed(groupKey) };
}

function toggleAllGroups() {
  if (layerFilterActive.value) return;
  const nextCollapsed = !allCollapsed.value;
  const map: Record<string, boolean> = {};
  for (const group of collapsibleGroups.value) map[group.key] = nextCollapsed;
  collapsed.value = map;
}

function addLayer() {
  ctx.style.addLayer(newLayerType.value);
}

function selectRow(index: number) {
  ctx.style.selectLayer(index);
}

function groupControls(group: { rows: Array<{ index: number; domId: string }> }): string {
  return group.rows.slice().sort((a, b) => a.index - b.index).map(row => row.domId).join(" ");
}

function removeRow(index: number, event: MouseEvent) {
  event.stopPropagation();
  ctx.style.removeLayer(index);
}

function onDragStart(index: number, event: DragEvent) {
  if (layerFilterActive.value) {
    event.preventDefault();
    return;
  }
  dragSourceIndex.value = index;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    try {
      event.dataTransfer.setData("text/plain", String(index));
    } catch {
      // 某些环境不允许写入 dataTransfer，忽略
    }
  }
}

function onDragOver(index: number) {
  if (layerFilterActive.value) return;
  dragTargetIndex.value = index;
}

function onDrop(index: number) {
  if (layerFilterActive.value) return;
  const from = dragSourceIndex.value;
  dragSourceIndex.value = null;
  dragTargetIndex.value = null;
  if (from === null || from === index) return;
  ctx.style.moveLayer({ oldIndex: from, newIndex: index });
}

function onDragEnd() {
  dragSourceIndex.value = null;
  dragTargetIndex.value = null;
}

watch(() => state.selectedLayerIndex.value, async () => {
  await nextTick();
  const selected = listEl.value?.querySelector<HTMLElement>("[data-selected='true']");
  if (selected && typeof selected.scrollIntoView === "function") {
    selected.scrollIntoView({ block: "nearest" });
  }
});
</script>

<template>
  <section
    class="mut-layer-list"
    role="complementary"
    :aria-label="t('Layers list')"
    data-wd-key="layer-list"
  >
    <header class="mut-panel-header" data-wd-key="layer-list.header">
      <h2 class="mut-panel-header__title">
        {{ t("Layers") }}
        <span class="mut-badge" aria-live="polite" :data-wd-key="layerFilterActive ? 'layer-list-filter-count' : undefined">{{ layerFilterActive ? `${filteredRows.length} / ${rows.length}` : rows.length }}</span>
      </h2>
      <button
        id="skip-target-layer-list"
        type="button"
        class="mut-btn mut-layer-list__collapse-all"
        :title="allCollapsed ? t('Expand') : t('Collapse')"
        :aria-label="allCollapsed ? t('Expand') : t('Collapse')"
        v-show="!layerFilterActive"
        :disabled="layerFilterActive"
        data-wd-key="skip-target-layer-list"
        @click="toggleAllGroups"
      ><span class="mut-layer-list__btn-label">{{ allCollapsed ? t("Expand") : t("Collapse") }}</span></button>
      <button
        type="button"
        class="mut-btn mut-btn--primary mut-layer-list__add-layer"
        :aria-label="t('Add Layer')"
        :title="t('Add Layer')"
        data-wd-key="layer-list:add-layer"
        @click="addModalOpen = true"
      >
        <Icon name="plus" :size="14" />
        <span class="mut-layer-list__btn-label">{{ t("Add Layer") }}</span>
      </button>
    </header>

    <ModalAddLayer v-if="addModalOpen" @close="addModalOpen = false" />

    <div class="mut-layer-list__add">
      <select v-model="newLayerType" class="mut-select" :aria-label="t('Layer type')" data-wd-key="layer-type-select">
        <option v-for="type in layerTypes" :key="type" :value="type">{{ formatLayerType(type) }}</option>
      </select>
      <button
        type="button"
        class="mut-btn mut-btn--primary mut-layer-list__quick-add"
        :aria-label="t('Add layer')"
        :title="t('Add layer')"
        data-wd-key="layer-add"
        @click="addLayer"
      >
        <Icon name="plus" :size="15" />
      </button>
    </div>

    <p
      v-if="layersRootInvalid"
      class="mut-modal-error mut-layer-list__root-error"
      role="alert"
      data-wd-key="layer-list.invalid-root"
    >{{ t("Style layers structure is invalid (expected an array). Adding a layer rebuilds the list; you can also fix it in the code editor.") }}</p>

    <div v-if="rows.length" class="mut-list-filter mut-layer-list__filter">
      <span class="mut-list-filter__icon" aria-hidden="true"><Icon name="search" :size="14" /></span>
      <input
        v-model="layerFilter"
        type="search"
        class="mut-list-filter__input"
        :placeholder="t('Filter layers…')"
        :aria-label="t('Filter layers…')"
        data-wd-key="layer-list-filter"
        autocomplete="off"
        spellcheck="false"
        @keydown.esc="clearLayerFilter"
        @keydown.down.prevent="focusFirstFilteredRow"
        @keydown.enter.prevent="selectFirstFilteredRow"
      />
      <button
        v-if="layerFilter"
        type="button"
        class="mut-list-filter__clear"
        :aria-label="t('Clear filter')"
        :title="t('Clear filter')"
        data-wd-key="layer-list-filter-clear"
        @click="clearLayerFilter"
      >
        <Icon name="x" :size="13" />
      </button>
    </div>

    <div v-if="rows.length && filteredRows.length" ref="listEl" role="navigation" :aria-label="t('Layers list')" class="mut-layer-list__items" @keydown="onListKeydown">
        <template v-for="group in visibleGroups" :key="group.key">
          <div v-if="group.rows.length > 1" class="mut-layer-group">
            <div
              v-if="layerFilterActive"
              class="mut-layer-group__toggle mut-layer-group__toggle--static"
            >
              <span><HighlightText :text="group.prefix" :query="layerFilterQuery" /></span>
              <span class="mut-layer-group__count">{{ group.rows.length }}</span>
            </div>
            <button
              v-else
              type="button"
              class="mut-layer-group__toggle"
              :aria-expanded="!isGroupCollapsed(group.key)"
              :aria-controls="groupControls(group)"
              :data-wd-key="`layer-list-group:${group.key}`"
              @click="toggleGroup(group.key)"
            >
              <Icon :name="isGroupCollapsed(group.key) ? 'chevron-right' : 'chevron-down'" :size="12" />
              <span><HighlightText :text="group.prefix" :query="layerFilterQuery" /></span>
              <span class="mut-layer-group__count">{{ group.rows.length }}</span>
            </button>
          </div>
          <ul v-show="isGroupListVisible(group)" class="mut-layer-list__group-items">
            <template v-for="row in group.rows" :key="`${row.index}:${row.stateKey}`">
              <li
                v-if="isRowVisible(group, row.index)"
                :id="row.domId"
                class="mut-layer-item"
                :class="{
                  'is-selected': row.index === state.selectedLayerIndex.value,
                  'is-dragging': dragSourceIndex === row.index,
                  'is-drop-target': dragTargetIndex === row.index && dragSourceIndex !== row.index,
                  'is-filtered': layerFilterActive,
                }"
                :data-selected="row.index === state.selectedLayerIndex.value ? 'true' : undefined"
                :data-wd-key="`layer-list-item:${row.dataKey}`"
                :data-layer-index="row.index"
                :draggable="!layerFilterActive"
                @click="selectRow(row.index)"
                @dragstart="onDragStart(row.index, $event)"
                @dragover.prevent="onDragOver(row.index)"
                @drop.prevent="onDrop(row.index)"
                @dragend="onDragEnd"
              >
                <span class="mut-layer-item__drag" :title="t('Drag to reorder')" aria-hidden="true">
                  <Icon name="grip-vertical" :size="12" />
                </span>
                <button
                  type="button"
                  class="mut-layer-item__vis"
                  :class="{ 'is-hidden': isHidden(row.layer) }"
                  :title="isHidden(row.layer) ? t('Show') : t('Hide')"
                  :aria-label="`${isHidden(row.layer) ? t('Show') : t('Hide')} ${row.idText}`"
                  :aria-pressed="isHidden(row.layer)"
                  :disabled="!row.isObject"
                  :data-wd-key="`layer-list-item:${row.dataKey}:toggle-visibility`"
                  @click="toggleRowVisibility(row.index, row.isObject)"
                >
                  <Icon :name="isHidden(row.layer) ? 'eye-off' : 'eye'" :size="15" />
                </button>

                <button
                  type="button"
                  class="mut-layer-item__main"
                  :title="row.idText"
                  :aria-current="row.index === state.selectedLayerIndex.value"
                  :data-wd-key="`layer-list-item:${row.dataKey}:name`"
                  @click.stop="ctx.style.selectLayer(row.index)"
                >
                  <span class="mut-layer-item__id"><HighlightText :text="row.idText" :query="layerFilterQuery" /></span>
                  <span class="mut-layer-item__meta">
                    <span v-if="showTypeBadge(row)" class="mut-layer-item__type" :title="row.typeText"><HighlightText :text="row.typeText" :query="layerFilterQuery" /></span>
                    <span
                      v-if="row.errorCount > 0"
                      class="mut-layer-item__errors"
                      :title="t('{count} validation errors', { count: row.errorCount })"
                      :aria-label="t('{count} validation errors', { count: row.errorCount })"
                    >! {{ row.errorCount }}</span>
                  </span>
                </button>

                <button
                  type="button"
                  class="mut-layer-item__action"
                  :title="t('Duplicate layer')"
                  :aria-label="`${t('Duplicate layer')} ${row.idText}`"
                  :disabled="!row.isObject"
                  :data-wd-key="`layer-list-item:${row.dataKey}:copy`"
                  @click="duplicateRowItem(row.index, row.isObject, $event)"
                >
                  <Icon name="copy" :size="14" />
                </button>
                <button
                  type="button"
                  class="mut-layer-item__action mut-layer-item__action--danger"
                  :title="t('Delete layer')"
                  :aria-label="`${t('Delete layer')} ${row.idText}`"
                  :data-wd-key="`layer-list-item:${row.dataKey}:delete`"
                  @click="removeRow(row.index, $event)"
                >
                  <Icon name="trash" :size="14" />
                </button>
              </li>
            </template>
          </ul>
        </template>
      </div>

      <div v-else-if="!rows.length" role="navigation" :aria-label="t('Layers list')" class="mut-empty mut-empty--stacked">
        <span class="mut-empty__icon" aria-hidden="true"><Icon name="layers" :size="20" /></span>
        <span>{{ t("No layers") }}</span>
      </div>
      <div v-else role="status" class="mut-empty mut-empty--stacked mut-layer-list__no-matches">
        <span class="mut-empty__icon" aria-hidden="true"><Icon name="search" :size="20" /></span>
        <span>{{ t("No matching layers") }}</span>
        <button
          type="button"
          class="mut-btn mut-btn--ghost"
          data-wd-key="layer-list-filter-reset"
          @click="clearLayerFilter"
        >{{ t("Clear filter") }}</button>
      </div>
  </section>
</template>