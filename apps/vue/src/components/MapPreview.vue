<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Icon, t, useCordis, useStyleState } from "@maputnik/vue-ui";
import { featureColor, MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR } from "@maputnik/map";
import type { MapFeatureEvent, MapFeatureInfo, MapSearchResult } from "@maputnik/map";
import { useMapState } from "../composables/useMapState";
import { formatMapErrorText } from "../map-error";
import { positionMapPopup } from "../map-popup";

/**
 * 地图预览面板（应用级插件注册到右侧区域）。
 *
 * 不直接引入或操作 MapLibre / Mapbox / OpenLayers：挂载/卸载、样式同步、搜索、检查器、弹窗数据与错误
 * 全部走 `ctx.map`（MapService）及其 `map/*` 事件；组件只负责容器、浮层与输入交互。
 */
const ctx = useCordis();
const state = useStyleState(ctx);
const { zoom, error: mapError, inspect } = useMapState(ctx);

const container = ref<HTMLDivElement | null>(null);
const errorCount = computed(() => state.errors.value.length);
const mapErrorText = computed(() => (
  mapError.value === MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR
    ? t("Mapbox GL JS requires a valid access token. Add it in Style Settings or set VITE_MAPBOX_ACCESS_TOKEN.")
    : formatMapErrorText(mapError.value, t)
));

type PopupState = {
  kind: "layer" | "feature";
  x: number;
  y: number;
  lngLat: [number, number];
  features: MapFeatureInfo[];
};

const previewEl = ref<HTMLDivElement | null>(null);
const popupEl = ref<HTMLDivElement | null>(null);
const popupPosition = ref({ left: 4, top: 4 });
const popup = ref<PopupState | null>(null);
let popupResizeObserver: ResizeObserver | null = null;
let previewResizeObserver: ResizeObserver | null = null;
/** 检查器模式点击要素后固定弹窗，避免悬停移动时弹窗跟随指针导致无法点击关闭/查看。 */
let inspectHoverBlocked = false;
let offs: Array<() => void> = [];

/* ------------------------------ 搜索 ------------------------------ */

const query = ref("");
const results = ref<MapSearchResult[]>([]);
const searchTouched = ref(false);
const searching = ref(false);
const searchError = ref("");
const activeSearchIndex = ref(-1);
const searchResultsEl = ref<HTMLElement | null>(null);
let searchRequestId = 0;

const showSearchResults = computed(() => (
  results.value.length > 0 || (searchTouched.value && !searching.value && !!searchError.value)
));
const activeSearchOptionId = computed(() => (
  activeSearchIndex.value >= 0 ? `map-search-option-${activeSearchIndex.value}` : undefined
));
const searchStatusText = computed(() => {
  if (searching.value) return t("Searching places…");
  if (results.value.length > 0) return t("Found {count} places", { count: results.value.length });
  if (searchTouched.value && searchError.value) return searchError.value;
  return "";
});

function resetSearchState() {
  searchRequestId++;
  searching.value = false;
  results.value = [];
  searchTouched.value = false;
  searchError.value = "";
  activeSearchIndex.value = -1;
}

async function runSearch() {
  const q = query.value.trim();
  if (q === "") {
    clearSearch();
    return;
  }
  const requestId = ++searchRequestId;
  results.value = [];
  searchError.value = "";
  searchTouched.value = true;
  searching.value = true;
  activeSearchIndex.value = -1;
  try {
    const nextResults = await ctx.map.search(q);
    if (requestId !== searchRequestId) return;
    results.value = nextResults;
    activeSearchIndex.value = nextResults.length > 0 ? 0 : -1;
    if (nextResults.length === 0) searchError.value = t("No matching places");
  } finally {
    if (requestId === searchRequestId) searching.value = false;
  }
}

function updateActiveSearchIndex(nextIndex: number) {
  const count = results.value.length;
  if (count === 0) {
    activeSearchIndex.value = -1;
    return;
  }
  activeSearchIndex.value = ((nextIndex % count) + count) % count;
  nextTick(() => {
    const option = searchResultsEl.value?.querySelector<HTMLElement>(
      `[data-wd-key="map-search-result:${activeSearchIndex.value}"]`,
    );
    option?.scrollIntoView?.({ block: "nearest" });
  });
}

function closeSearchResults() {
  searchRequestId++;
  searching.value = false;
  results.value = [];
  searchTouched.value = false;
  searchError.value = "";
  activeSearchIndex.value = -1;
}

function onSearchKeydown(event: KeyboardEvent) {
  if (event.key === "ArrowDown") {
    if (results.value.length === 0) return;
    event.preventDefault();
    updateActiveSearchIndex(activeSearchIndex.value < 0 ? 0 : activeSearchIndex.value + 1);
    return;
  }
  if (event.key === "ArrowUp") {
    if (results.value.length === 0) return;
    event.preventDefault();
    updateActiveSearchIndex(activeSearchIndex.value <= 0 ? results.value.length - 1 : activeSearchIndex.value - 1);
    return;
  }
  if (event.key === "Enter" && activeSearchIndex.value >= 0) {
    const result = results.value[activeSearchIndex.value];
    if (!result) return;
    event.preventDefault();
    chooseResult(result);
    return;
  }
  if (event.key === "Escape") {
    if (showSearchResults.value) {
      event.preventDefault();
      closeSearchResults();
    } else if (query.value || searching.value) {
      event.preventDefault();
      clearSearch();
    }
  }
}

function chooseResult(result: MapSearchResult) {
  resetSearchState();
  query.value = result.placeName;
  ctx.map.flyToSearchResult(result);
}

function clearSearch() {
  resetSearchState();
  query.value = "";
}

watch(query, value => {
  if (value.trim() === "") {
    resetSearchState();
    return;
  }
  // 查询词一旦被手动改写，上一次查询的结果与在途请求都不再对应当前输入，
  // 立即收起旧结果，避免回车选中旧地点。
  if (searching.value || results.value.length > 0 || searchTouched.value || searchError.value) {
    closeSearchResults();
  }
});

/* ------------------------------ 弹窗分组 ------------------------------ */

function layerColor(layerId: string): string {
  const layer = state.layers.value.find((item: any) => item && item.id === layerId) as any;
  const paint = layer?.paint ?? {};
  const color = paint["text-color"] ?? paint["fill-color"] ?? paint["line-color"]
    ?? paint["fill-extrusion-color"] ?? paint["circle-color"] ?? paint["background-color"];
  return typeof color === "string" ? color : featureColor(layerId);
}

const layerGroups = computed(() => {
  if (popup.value?.kind !== "layer") return [];
  const groups = new Map<string, { sourceLayer: string; layers: Array<{ layerId: string; layerType: string; count: number; color: string }> }>();
  for (const feature of popup.value.features) {
    const sourceLayer = feature.sourceLayer || feature.source || "(unknown)";
    let group = groups.get(sourceLayer);
    if (!group) {
      group = { sourceLayer, layers: [] };
      groups.set(sourceLayer, group);
    }
    const existing = group.layers.find(item => item.layerId === feature.layerId);
    if (existing) {
      existing.count++;
    } else {
      group.layers.push({
        layerId: feature.layerId,
        layerType: feature.layerType ?? "",
        count: 1,
        color: layerColor(feature.layerId),
      });
    }
  }
  return [...groups.values()];
});

function displayValue(value: unknown): string {
  if (value === undefined || value === null) return String(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

const featureRows = computed(() => {
  if (popup.value?.kind !== "feature") return [];
  const seen = new Map<string, { feature: MapFeatureInfo; count: number }>();
  for (const feature of popup.value.features) {
    const key = `${feature.sourceLayer ?? feature.source ?? ""}::${JSON.stringify(feature.properties ?? {})}`;
    const existing = seen.get(key);
    if (existing) existing.count++;
    else seen.set(key, { feature, count: 1 });
  }
  return [...seen.values()].map(({ feature, count }) => ({
    count,
    source: feature.source,
    sourceLayer: feature.sourceLayer ?? "",
    type: (feature.geometry as any)?.type ?? "",
    id: feature.id,
    properties: Object.entries(feature.properties ?? {}),
  }));
});

const popupStyle = computed(() => {
  if (!popup.value) return {};
  return {
    left: `${popupPosition.value.left}px`,
    top: `${popupPosition.value.top}px`,
  };
});

function refreshPopupPosition(current = popup.value) {
  if (!current) return;
  popupPosition.value = positionMapPopup(
    { x: current.x, y: current.y },
    {
      width: popupEl.value?.offsetWidth ?? 0,
      height: popupEl.value?.offsetHeight ?? 0,
    },
    {
      width: previewEl.value?.clientWidth ?? 0,
      height: previewEl.value?.clientHeight ?? 0,
    },
  );
}

function setPopup(next: PopupState) {
  popup.value = next;
  refreshPopupPosition(next);
  void nextTick(() => {
    if (popup.value === next) refreshPopupPosition(next);
  });
}

function resetPopup() {
  popup.value = null;
  inspectHoverBlocked = false;
}

function selectLayer(layerId: string) {
  ctx.style.selectLayerById(layerId);
  resetPopup();
}

function handleClick(event: MapFeatureEvent) {
  if (event.features.length === 0) {
    resetPopup();
    return;
  }
  if (ctx.map.inspectModeEnabled) {
    // 对应 React 版 maplibre-gl-inspect 的 blockHoverPopupOnClick：点击后固定属性弹窗。
    inspectHoverBlocked = true;
    setPopup({
      kind: "feature",
      x: event.point.x,
      y: event.point.y,
      lngLat: event.lngLat,
      features: event.features,
    });
    return;
  }
  setPopup({
    kind: "layer",
    x: event.point.x,
    y: event.point.y,
    lngLat: event.lngLat,
    features: event.features,
  });
}

function handleHover(event: MapFeatureEvent | null) {
  if (!ctx.map.inspectModeEnabled || inspectHoverBlocked) return;
  if (!event || event.features.length === 0) {
    if (popup.value?.kind === "feature") popup.value = null;
    return;
  }
  setPopup({
    kind: "feature",
    x: event.point.x,
    y: event.point.y,
    lngLat: event.lngLat,
    features: event.features,
  });
}

/** 地图平移/缩放后按经纬度重新投影弹窗锚点；锚点移出地图可视区域时关闭弹窗。 */
function syncPopupToMap() {
  const current = popup.value;
  if (!current) return;
  const projected = ctx.map.project(current.lngLat);
  if (!projected) {
    resetPopup();
    return;
  }
  const width = previewEl.value?.clientWidth ?? 0;
  const height = previewEl.value?.clientHeight ?? 0;
  if (
    width > 0 && height > 0
    && (projected.x < 0 || projected.y < 0 || projected.x > width || projected.y > height)
  ) {
    resetPopup();
    return;
  }
  const next = { ...current, x: projected.x, y: projected.y };
  popup.value = next;
  refreshPopupPosition(next);
}

watch(popupEl, (element) => {
  popupResizeObserver?.disconnect();
  popupResizeObserver = null;
  if (element && typeof ResizeObserver !== "undefined") {
    popupResizeObserver = new ResizeObserver(() => refreshPopupPosition());
    popupResizeObserver.observe(element);
  }
});

onMounted(() => {
  offs = [
    ctx.on("map/click", handleClick),
    ctx.on("map/hover", handleHover),
    ctx.on("map/view", syncPopupToMap),
    ctx.on("map/mode", () => {
      resetPopup();
    }),
    ctx.on("map/ready", () => {
      // MapLibre 重新挂载/渲染器切换后补齐导航控件；OpenLayers 后端只同步缩放文本标签
      ctx.map.addNavigationControl("top-right", undefined, t("Zoom:"));
    }),
  ];
  if (previewEl.value && typeof ResizeObserver !== "undefined") {
    previewResizeObserver = new ResizeObserver(() => {
      if (popup.value) refreshPopupPosition();
    });
    previewResizeObserver.observe(previewEl.value);
  }
  if (container.value) {
    void ctx.map.attach(container.value).then(() => {
      ctx.map.addNavigationControl("top-right", undefined, t("Zoom:"));
    });
  }
});

onBeforeUnmount(() => {
  offs.forEach(off => off());
  offs = [];
  popupResizeObserver?.disconnect();
  popupResizeObserver = null;
  previewResizeObserver?.disconnect();
  previewResizeObserver = null;
  ctx.map.detach();
});

function closeMapError() {
  ctx.map.clearError();
}
</script>

<template>
  <div id="skip-target-map" ref="previewEl" tabindex="-1" class="mut-map-preview" data-wd-key="map-preview-panel">
    <div class="mut-map-preview__map" data-wd-key="maplibre:map">
      <div ref="container" class="mut-map-preview__canvas" role="region" :aria-label="t('Map view')" data-wd-key="maplibre:container"></div>
    </div>

    <div class="mut-map-preview__hud">
      <span class="mut-map-preview__title">{{ t("Map preview") }}</span>
      <span class="mut-map-preview__zoom">z {{ zoom.toFixed(1) }}</span>
      <span v-if="inspect" class="mut-map-preview__badge" data-wd-key="map-inspect-badge">{{ t("Inspector mode") }}</span>
      <span v-if="errorCount > 0" class="mut-map-preview__warn">
        {{ t("{count} validation errors · preview ignores invalid properties", { count: errorCount }) }}
      </span>
    </div>

    <form class="mut-map-preview__search" role="search" @submit.prevent="runSearch">
      <input
        v-model="query"
        class="mut-input mut-map-preview__search-input"
        type="search"
        role="combobox"
        aria-autocomplete="list"
        :aria-controls="results.length ? 'map-search-results-list' : undefined"
        :aria-expanded="results.length > 0"
        :aria-activedescendant="activeSearchOptionId"
        autocomplete="off"
        spellcheck="false"
        :placeholder="t('Search places…')"
        :aria-label="t('Search places')"
        data-wd-key="map-search-input"
        @keydown="onSearchKeydown"
      />
      <button type="submit" class="mut-btn mut-map-preview__search-btn" data-wd-key="map-search-submit">
        {{ searching ? "…" : t("Search") }}
      </button>
      <button v-if="query || results.length" type="button" class="mut-link-btn" :aria-label="t('Clear search')" @click="clearSearch">{{ t("Clear") }}</button>
      <span class="mut-visually-hidden" role="status" aria-live="polite" data-wd-key="map-search-status">{{ searchStatusText }}</span>
      <div v-if="showSearchResults" class="mut-map-preview__search-results" data-wd-key="map-search-results">
        <div v-if="results.length > 1" class="mut-map-preview__search-count">{{ t("Found {count} places", { count: results.length }) }}</div>
        <p v-if="searchError" class="mut-map-preview__search-empty">{{ searchError }}</p>
        <div
          v-if="results.length"
          id="map-search-results-list"
          ref="searchResultsEl"
          class="mut-map-preview__search-list"
          role="listbox"
          :aria-label="t('Place search results')"
        >
          <button
            v-for="(result, index) in results"
            :id="`map-search-option-${index}`"
            :key="result.id"
            type="button"
            role="option"
            :aria-selected="index === activeSearchIndex"
            class="mut-map-preview__search-item"
            :class="{ 'is-active': index === activeSearchIndex }"
            :data-wd-key="`map-search-result:${index}`"
            @mouseenter="activeSearchIndex = index"
            @focus="activeSearchIndex = index"
            @click="chooseResult(result)"
          >
            <Icon name="map-pin" :size="13" class="mut-map-preview__search-item-icon" />
            <span class="mut-map-preview__search-item-label">{{ result.placeName }}</span>
          </button>
        </div>
      </div>
    </form>

    <div
      v-if="popup"
      ref="popupEl"
      class="mut-map-popup"
      :class="`mut-map-popup--${popup.kind}`"
      :style="popupStyle"
      :data-wd-key="popup.kind === 'layer' ? 'feature-layer-popup' : 'feature-property-popup'"
    >
      <button type="button" class="mut-map-popup__close" :aria-label="t('Close popup')" @click="resetPopup">
        <Icon name="x" :size="14" />
      </button>

      <template v-if="popup.kind === 'layer'">
        <div v-for="group in layerGroups" :key="group.sourceLayer" class="mut-map-popup__group">
          <div class="mut-map-popup__sublayer">{{ group.sourceLayer }}</div>
          <button
            v-for="layer in group.layers"
            :key="layer.layerId"
            type="button"
            class="mut-map-popup__layer"
            :data-wd-key="`map-popup-layer:${layer.layerId}`"
            @click="selectLayer(layer.layerId)"
          >
            <span class="mut-map-popup__swatch" :style="{ background: layer.color }"></span>
            <span class="mut-map-popup__layer-name">{{ layer.layerId }}</span>
            <span v-if="layer.count > 1" class="mut-map-popup__count">× {{ layer.count }}</span>
          </button>
        </div>
      </template>

      <table v-else class="mut-map-popup__table">
        <tbody>
          <template v-for="(row, index) in featureRows" :key="index">
            <tr>
              <th colspan="2" class="mut-map-popup__sublayer">
                {{ row.source }}{{ row.sourceLayer ? `: ${row.sourceLayer}` : "" }}<span v-if="row.count > 1"> × {{ row.count }}</span>
              </th>
            </tr>
            <tr><td>$type</td><td>{{ row.type }}</td></tr>
            <tr><td>$id</td><td>{{ displayValue(row.id) }}</td></tr>
            <tr v-for="[key, value] in row.properties" :key="key">
              <td>{{ key }}</td><td>{{ displayValue(value) }}</td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <div v-if="mapError" class="mut-map-preview__error" role="alert">
      <Icon name="alert-triangle" :size="16" class="mut-map-preview__error-icon" />
      <span class="mut-map-preview__error-text">{{ mapErrorText }}</span>
      <button type="button" class="mut-link-btn" @click="closeMapError">{{ t("Close") }}</button>
    </div>
  </div>
</template>