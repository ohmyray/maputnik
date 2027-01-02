<script setup lang="ts">
import { computed, ref } from "vue";
import type { SourceEditorMode } from "@maputnik/core";
import ArrayInput from "../ArrayInput.vue";
import FieldBlock from "../FieldBlock.vue";
import JsonCodeEditor from "../JsonCodeEditor.vue";
import NumberInput from "../NumberInput.vue";
import DynamicArrayInput from "../DynamicArrayInput.vue";
import UrlInput from "../UrlInput.vue";
import { t } from "../../i18n";

/**
 * 单个数据源的编辑表单（对应 React 版 ModalSourcesTypeEditor.tsx + SourceFeatureIdFields.tsx）：
 * 按 sourceEditorMode 与 source.type 渲染与 React 版一致的字段组合，并通过 `update:source` 提交完整的新 source 对象。
 */
const props = defineProps<{
  source: Record<string, any>;
  mode: SourceEditorMode;
}>();

const emit = defineEmits<{
  (e: "update:source", value: Record<string, any>): void;
}>();

const coordinateNames = ["Coord top left", "Coord top right", "Coord bottom right", "Coord bottom left"];

function patch(partial: Record<string, any>) {
  const next = { ...props.source, ...partial };
  // 兼容旧版本已经保存的 raster-dem source：style-spec 不支持 scheme，编辑任意字段时顺手移除。
  if (next.type === "raster-dem") delete next.scheme;
  for (const key of Object.keys(next)) {
    if (next[key] === undefined) delete next[key];
  }
  emit("update:source", next);
}

function inputValue(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}

function setString(key: string, event: Event) {
  const value = inputValue(event);
  patch({ [key]: value === "" ? undefined : value });
}

function setStringValue(key: string, value: string | undefined) {
  patch({ [key]: value === "" ? undefined : value });
}

function setNumber(key: string, value: number | undefined) {
  patch({ [key]: value });
}

function setBoolean(key: string, event: Event) {
  patch({ [key]: (event.target as HTMLInputElement).checked });
}

const isTileList = computed(() => ["tile_vector", "tile_raster", "tilexyz_raster-dem"].includes(props.mode));
const isTileSizeMode = computed(() => props.mode === "tile_raster" || props.mode === "tilexyz_raster-dem");
const isRasterDemMode = computed(() => props.mode === "tilexyz_raster-dem");

/** 瓦片源数字字段：缺省时显示规范默认值；畸形非数字值留空（仅作占位提示），避免把损坏值伪装成 0/22/512。 */
function tileNumber(key: "minzoom" | "maxzoom" | "tileSize", fallback: number): number | undefined {
  const value = props.source[key];
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  return value === undefined ? fallback : undefined;
}
const isGeojson = computed(() => props.source.type === "geojson" || props.mode.startsWith("geojson"));
const isVector = computed(() => props.source.type === "vector" || props.mode.includes("vector"));
const isImageOrVideo = computed(() => props.mode === "image" || props.mode === "video");

/* ------------------------------ 图片 / 视频坐标 ------------------------------ */

function coordinates(): number[][] {
  const value = props.source.coordinates;
  return Array.isArray(value) && value.length === 4 ? value.map(pair => [pair?.[0] ?? 0, pair?.[1] ?? 0]) : [[0, 0], [0, 0], [0, 0], [0, 0]];
}

function setCoordinate(pairIndex: number, value: unknown[] | undefined) {
  const next = coordinates().map(pair => pair.slice()) as unknown[];
  next[pairIndex] = value;
  patch({ coordinates: next });
}

/* ------------------------------ PMTiles ------------------------------ */

function onPmtilesUrl(value: string | undefined) {
  const raw = (value ?? "").trim();
  patch({ url: raw === "" ? undefined : `pmtiles://${raw.replace(/^pmtiles:\/\//, "")}` });
}

const pmtilesUrl = computed(() => String(props.source.url ?? "").replace(/^pmtiles:\/\//, ""));

/* ------------------------------ GeoJSON ------------------------------ */

const geojsonData = computed(() => props.source.data ?? { type: "FeatureCollection", features: [] });

function onGeojsonJson(value: unknown) {
  patch({ data: value ?? { type: "FeatureCollection", features: [] } });
}

/* ------------------------------ Feature ID 字段 ------------------------------ */

const promoteIdString = computed(() => typeof props.source.promoteId === "string" ? props.source.promoteId : "");
const promoteIdMapping = computed(() => (
  props.source.promoteId && typeof props.source.promoteId === "object" ? props.source.promoteId : undefined
));
const promoteIdError = ref("");

function onGenerateIdChange(event: Event) {
  const enabled = (event.target as HTMLInputElement).checked;
  patch({
    generateId: enabled || undefined,
    ...(enabled ? { promoteId: undefined } : {}),
  });
}

function onPromoteIdString(value: string | undefined) {
  promoteIdError.value = "";
  const next = value || undefined;
  patch({
    promoteId: next,
    ...(props.source.type === "geojson" && next !== undefined ? { generateId: undefined } : {}),
  });
}

function onPromoteIdMapping(value: unknown) {
  if (value === undefined) {
    promoteIdError.value = "";
    if (promoteIdMapping.value !== undefined) patch({ promoteId: undefined });
    return;
  }
  const valid = value && typeof value === "object" && !Array.isArray(value)
    && Object.values(value).every(item => typeof item === "string");
  if (!valid) {
    promoteIdError.value = t("Enter a JSON object mapping source layer names to property names.");
    return;
  }
  promoteIdError.value = "";
  patch({
    promoteId: value,
    ...(props.source.type === "geojson" ? { generateId: undefined } : {}),
  });
}
</script>

<template>
  <div class="mut-source-editor">
    <!-- TileJSON（vector / raster / raster-dem 仅展示 URL） -->
    <FieldBlock
      v-if="mode === 'tilejson_vector' || mode === 'tilejson_raster' || mode === 'tilejson_raster-dem'"
      :label="t('TileJSON URL')"
      wide
    >
      <UrlInput :model-value="source.url ?? ''" data-wd-key="source-url" @update:model-value="setStringValue('url', $event)" />
    </FieldBlock>

    <template v-else-if="mode === 'pmtiles_vector'">
      <FieldBlock :label="t('PMTiles URL')" wide>
        <UrlInput :model-value="pmtilesUrl" data-wd-key="modal:sources.add.source_url" @update:model-value="onPmtilesUrl" />
      </FieldBlock>
      <FieldBlock :label="t('Min Zoom')">
        <NumberInput :model-value="typeof source.minzoom === 'number' ? source.minzoom : undefined" data-wd-key="modal:sources.add.minzoom" @update:model-value="setNumber('minzoom', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Max Zoom')">
        <NumberInput :model-value="typeof source.maxzoom === 'number' ? source.maxzoom : undefined" data-wd-key="modal:sources.add.maxzoom" @update:model-value="setNumber('maxzoom', $event)" />
      </FieldBlock>
    </template>

    <FieldBlock v-else-if="mode === 'geojson_url'" :label="t('GeoJSON URL')" wide>
      <UrlInput :model-value="source.data ?? ''" data-wd-key="source-url" @update:model-value="setStringValue('data', $event)" />
    </FieldBlock>

    <template v-else-if="mode === 'geojson_json'">
      <FieldBlock :label="t('GeoJSON')" wide>
        <JsonCodeEditor :model-value="geojsonData" lint-type="json" :aria-label="t('GeoJSON')" @update:model-value="onGeojsonJson" />
      </FieldBlock>
      <FieldBlock :label="t('Cluster')">
        <label class="mut-checkbox">
          <input type="checkbox" :checked="source.cluster === true" :aria-label="t('Cluster')" data-wd-key="source-cluster" @change="setBoolean('cluster', $event)" />
          <span>{{ source.cluster === true ? t("Yes") : t("No") }}</span>
        </label>
      </FieldBlock>
    </template>

    <template v-else-if="isTileList">
      <FieldBlock :label="t('Tile URL')" wide>
        <DynamicArrayInput
          :model-value="source.tiles"
          :default-value="[]"
          type="url"
          :aria-label="t('Tile URL')"
          item-data-wd-key="source-tile-url"
          add-data-wd-key="source-tile-url-add"
          @update:model-value="patch({ tiles: $event })"
        />
      </FieldBlock>
      <FieldBlock v-if="!isRasterDemMode" :label="t('Scheme Type')">
        <select class="mut-select" :value="source.scheme ?? 'xyz'" data-wd-key="modal:sources.add.scheme_type" @change="setString('scheme', $event)">
          <option value="xyz">{{ t("xyz (Slippy map tilenames scheme)") }}</option>
          <option value="tms">{{ t("tms (OSGeo spec scheme)") }}</option>
        </select>
      </FieldBlock>
      <FieldBlock :label="t('Min Zoom')">
        <NumberInput :model-value="tileNumber('minzoom', 0)" :default-value="0" data-wd-key="modal:sources.add.minzoom" @update:model-value="setNumber('minzoom', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Max Zoom')">
        <NumberInput :model-value="tileNumber('maxzoom', 22)" :default-value="22" data-wd-key="modal:sources.add.maxzoom" @update:model-value="setNumber('maxzoom', $event)" />
      </FieldBlock>
      <FieldBlock v-if="isTileSizeMode" :label="t('Tile Size')">
        <NumberInput
          :model-value="tileNumber('tileSize', 512)"
          :default-value="512"
          data-wd-key="modal:sources.add.tile_size"
          @update:model-value="setNumber('tileSize', $event)"
        />
      </FieldBlock>
      <FieldBlock v-if="isRasterDemMode" :label="t('Encoding')">
        <select class="mut-select" :value="source.encoding ?? 'mapbox'" data-wd-key="source-encoding" @change="setString('encoding', $event)">
          <option value="mapbox">Mapbox</option>
          <option value="terrarium">Terrarium</option>
        </select>
      </FieldBlock>
    </template>

    <FieldBlock v-else-if="mode === 'image'" :label="t('Image URL')" wide>
      <UrlInput :model-value="source.url ?? ''" data-wd-key="source-url" @update:model-value="setStringValue('url', $event)" />
    </FieldBlock>

    <template v-else-if="mode === 'video'">
      <FieldBlock :label="t('Video URL')" wide>
        <DynamicArrayInput
          :model-value="source.urls"
          :default-value="[]"
          type="string"
          :aria-label="t('Video URL')"
          item-data-wd-key="source-video-url"
          add-data-wd-key="source-video-url-add"
          @update:model-value="patch({ urls: $event })"
        />
      </FieldBlock>
    </template>

    <div v-if="isImageOrVideo" class="mut-form-grid">
      <FieldBlock
        v-for="(_pair, pairIndex) in coordinates()"
        :key="pairIndex"
        :label="t(coordinateNames[pairIndex])"
      >
        <div class="mut-inline-fields">
          <ArrayInput
            :model-value="source.coordinates?.[pairIndex]"
            :length="2"
            type="number"
            :default-value="[0, 0]"
            :aria-label="t(coordinateNames[pairIndex])"
            :item-aria-labels="[`${t(coordinateNames[pairIndex])} ${t('Longitude')}`, `${t(coordinateNames[pairIndex])} ${t('Latitude')}`]"
            @update:model-value="setCoordinate(pairIndex, $event)"
          />
        </div>
      </FieldBlock>
    </div>

    <!-- 所有 GeoJSON 源都支持的字段 -->
    <div v-if="isGeojson" class="mut-form-grid">
      <FieldBlock :label="t('Line metrics')">
        <label class="mut-checkbox">
          <input type="checkbox" :checked="source.lineMetrics === true" :aria-label="t('Line metrics')" data-wd-key="source-line-metrics" @change="setBoolean('lineMetrics', $event)" />
          <span>{{ source.lineMetrics === true ? t("Yes") : t("No") }}</span>
        </label>
      </FieldBlock>
    </div>

    <!-- Feature ID 字段（GeoJSON / Vector 共用，语义与 React SourceFeatureIdFields 一致） -->
    <div v-if="isGeojson || isVector" class="mut-form-grid">
      <FieldBlock v-if="source.type === 'geojson'" :label="t('Generate feature IDs')">
        <label class="mut-checkbox">
          <input type="checkbox" :checked="source.generateId === true" :aria-label="t('Generate feature IDs')" data-wd-key="source-generate-id" @change="onGenerateIdChange" />
          <span>{{ source.generateId === true ? t("Yes") : t("No") }}</span>
        </label>
      </FieldBlock>
      <FieldBlock
        :label="t('Feature ID property')"
        :field-spec="{ doc: source.type === 'vector' ? t('Name or mapping of the feature property to use as feature id.') : t('Name of the feature property to use as feature id.') }"
      >
        <input
          class="mut-input"
          type="text"
          :value="promoteIdString"
          :aria-label="t('Feature ID property')"
          data-wd-key="source-promote-id"
          @change="onPromoteIdString(inputValue($event))"
        />
      </FieldBlock>
      <FieldBlock
        v-if="source.type === 'vector'"
        :label="t('Feature ID properties by source layer')"
        :error="promoteIdError"
        wide
        data-wd-key="source-promote-id-mapping"
      >
        <JsonCodeEditor
          :model-value="promoteIdMapping"
          lint-type="json"
          optional
          :aria-label="t('Feature ID properties by source layer')"
          @update:model-value="onPromoteIdMapping"
        />
      </FieldBlock>
    </div>
  </div>
</template>