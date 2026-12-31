<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { Icon, t, useCordis, useStyleState } from "@maputnik/vue-ui";
import { featureColor, MAPBOX_ACCESS_TOKEN_REQUIRED_ERROR } from "@maputnik/map";
import type { MapFeatureEvent, MapFeatureInfo, MapSearchResult } from "@maputnik/map";
import { useMapState } from "../composables/useMapState";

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
    : mapError.value
));

type PopupState = {
  kind: "layer" | "feature";
  x: number;
  y: number;
  features: MapFeatureInfo[];
};

const popup = ref<PopupState | null>(null);
/** 检查器模式点击要素后固定弹窗，避免悬停移动时弹窗跟随指针导致无法点击关闭/查看。 */
let inspectHoverBlocked = false;
let offs: Array<() => void> = [];

/* ------------------------------ 搜索 ------------------------------ */

const query = ref("");
const results = ref<MapSearchResult[]>([]);
const searchTouched = ref(false);
const searching = ref(false);
const searchError = ref("");
let searchRequestId = 0;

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
  try {
    const nextResults = await ctx.map.search(q);
    if (requestId !== searchRequestId) return;
    results.value = nextResults;
    if (nextResults.length === 0) searchError.value = "未找到匹配地点";
  } finally {
    if (requestId === searchRequestId) searching.value = false;
  }
}

function chooseResult(result: MapSearchResult) {
  searchRequestId++;
  searching.value = false;
  query.value = result.placeName;
  results.value = [];
  searchTouched.value = false;
  searchError.value = "";
  ctx.map.flyToSearchResult(result);
}

function clearSearch() {
  searchRequestId++;
  searching.value = false;
  query.value = "";
  results.value = [];
  searchTouched.value = false;
  searchError.value = "";
}

/* ------------------------------ 弹窗分组 ------------------------------ */

function layerColor(layerId: string): string {
  const layer = state.style.value.layers.find((item: any) => item.id === layerId) as any;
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
    left: `${Math.max(4, popup.value.x + 12)}px`,
    top: `${Math.max(4, popup.value.y + 12)}px`,
  };
});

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
    popup.value = {
      kind: "feature",
      x: event.point.x,
      y: event.point.y,
      features: event.features,
    };
    return;
  }
  popup.value = {
    kind: "layer",
    x: event.point.x,
    y: event.point.y,
    features: event.features,
  };
}

function handleHover(event: MapFeatureEvent | null) {
  if (!ctx.map.inspectModeEnabled || inspectHoverBlocked) return;
  if (!event || event.features.length === 0) {
    if (popup.value?.kind === "feature") popup.value = null;
    return;
  }
  popup.value = {
    kind: "feature",
    x: event.point.x,
    y: event.point.y,
    features: event.features,
  };
}

onMounted(() => {
  offs = [
    ctx.on("map/click", handleClick),
    ctx.on("map/hover", handleHover),
    ctx.on("map/mode", () => {
      resetPopup();
    }),
    ctx.on("map/ready", () => {
      // MapLibre 重新挂载/渲染器切换后补齐导航控件；OpenLayers 后端为 no-op
      ctx.map.addNavigationControl("top-right");
    }),
  ];
  if (container.value) {
    void ctx.map.attach(container.value).then(() => {
      ctx.map.addNavigationControl("top-right");
    });
  }
});

onBeforeUnmount(() => {
  offs.forEach(off => off());
  offs = [];
  ctx.map.detach();
});

function closeMapError() {
  ctx.map.clearError();
}
</script>

<template>
  <div id="skip-target-map" tabindex="-1" class="mut-map-preview" data-wd-key="map-preview-panel">
    <div class="mut-map-preview__map" data-wd-key="maplibre:map">
      <div ref="container" class="mut-map-preview__canvas" role="region" :aria-label="t('Map view')" data-wd-key="maplibre:container"></div>
    </div>

    <div class="mut-map-preview__hud">
      <span class="mut-map-preview__title">地图预览</span>
      <span class="mut-map-preview__zoom">z {{ zoom.toFixed(1) }}</span>
      <span v-if="inspect" class="mut-map-preview__badge" data-wd-key="map-inspect-badge">检查器模式</span>
      <span v-if="errorCount > 0" class="mut-map-preview__warn">
        {{ errorCount }} 个校验错误 · 预览已忽略无效属性
      </span>
    </div>

    <form class="mut-map-preview__search" role="search" @submit.prevent="runSearch">
      <input
        v-model="query"
        class="mut-input mut-map-preview__search-input"
        type="search"
        placeholder="搜索地点…"
        aria-label="搜索地点"
        data-wd-key="map-search-input"
      />
      <button type="submit" class="mut-btn mut-map-preview__search-btn" data-wd-key="map-search-submit">
        {{ searching ? "…" : "搜索" }}
      </button>
      <button v-if="query || results.length" type="button" class="mut-link-btn" aria-label="清除搜索" @click="clearSearch">清除</button>
      <div v-if="results.length || (searchTouched && !searching && searchError)" class="mut-map-preview__search-results" data-wd-key="map-search-results">
        <p v-if="searchError" class="mut-map-preview__search-empty">{{ searchError }}</p>
        <button
          v-for="(result, index) in results"
          :key="result.id"
          type="button"
          class="mut-map-preview__search-item"
          :data-wd-key="`map-search-result:${index}`"
          @click="chooseResult(result)"
        >{{ result.placeName }}</button>
      </div>
    </form>

    <div
      v-if="popup"
      class="mut-map-popup"
      :class="`mut-map-popup--${popup.kind}`"
      :style="popupStyle"
      :data-wd-key="popup.kind === 'layer' ? 'feature-layer-popup' : 'feature-property-popup'"
    >
      <button type="button" class="mut-map-popup__close" aria-label="关闭" @click="resetPopup">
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
                {{ row.source }}: {{ row.sourceLayer }}<span v-if="row.count > 1"> × {{ row.count }}</span>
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
      <button type="button" class="mut-link-btn" @click="closeMapError">关闭</button>
    </div>
  </div>
</template>