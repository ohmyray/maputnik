<script setup lang="ts">
import { computed, ref } from "vue";
import type { SourceEditorMode } from "@maputnik/core";
import FieldBlock from "../FieldBlock.vue";
import JsonCodeEditor from "../JsonCodeEditor.vue";
import { t } from "../../i18n";

/**
 * 单个数据源的编辑表单（对应 React 版 ModalSourcesTypeEditor.tsx）：
 * 按 sourceEditorMode 渲染不同的字段组合，并通过 `update:source` 提交完整的新 source 对象。
 */
const props = defineProps<{
  source: Record<string, any>;
  mode: SourceEditorMode;
}>();

const emit = defineEmits<{
  (e: "update:source", value: Record<string, any>): void;
}>();

const coordinateNames = ["Top Left", "Top Right", "Bottom Right", "Bottom Left"];

function patch(partial: Record<string, any>) {
  const next = { ...props.source, ...partial };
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

function setNumber(key: string, event: Event) {
  const raw = inputValue(event);
  patch({ [key]: raw === "" ? undefined : Number(raw) });
}

function setBoolean(key: string, event: Event) {
  patch({ [key]: (event.target as HTMLInputElement).checked });
}

const isTileSource = computed(() => props.mode.includes("tile"));
const isTileList = computed(() => ["tile_vector", "tile_raster", "tilexyz_raster-dem"].includes(props.mode));
const isRaster = computed(() => props.mode.includes("raster"));
const isRasterDem = computed(() => props.mode.includes("raster-dem"));
const isVector = computed(() => props.mode.includes("vector"));
const isGeojson = computed(() => props.mode.startsWith("geojson"));
const isImageOrVideo = computed(() => props.mode === "image" || props.mode === "video");

function withTrailingBlank(list: string[]): string[] {
  const next = list.slice();
  if (next.length === 0 || next[next.length - 1] !== "") next.push("");
  return next;
}

const tiles = computed<string[]>(() => withTrailingBlank(Array.isArray(props.source.tiles) ? props.source.tiles.map(String) : []));
const urls = computed<string[]>(() => withTrailingBlank(Array.isArray(props.source.urls) ? props.source.urls.map(String) : []));

function updateListItem(key: "tiles" | "urls", index: number, value: string) {
  const list = (key === "tiles" ? tiles.value : urls.value).slice();
  list[index] = value;
  const filtered = list.filter(item => item !== "");
  patch({ [key]: filtered.length ? filtered : undefined });
}

function addListItem(key: "tiles" | "urls") {
  if (key === "tiles") patch({ tiles: [...tiles.value.filter(t => t !== ""), ""] });
  else patch({ urls: [...urls.value.filter(t => t !== ""), ""] });
}

function removeListItem(key: "tiles" | "urls", index: number) {
  const list = (key === "tiles" ? tiles.value : urls.value).slice();
  list.splice(index, 1);
  const filtered = list.filter(item => item !== "");
  patch({ [key]: filtered.length ? filtered : undefined });
}

function coordinates(): number[][] {
  const value = props.source.coordinates;
  return Array.isArray(value) && value.length === 4 ? value.map(pair => [pair?.[0] ?? 0, pair?.[1] ?? 0]) : [[0, 0], [0, 0], [0, 0], [0, 0]];
}

function setCoordinate(pairIndex: number, axis: 0 | 1, event: Event) {
  const next = coordinates().map(pair => pair.slice());
  const raw = inputValue(event);
  next[pairIndex][axis] = raw === "" ? 0 : Number(raw);
  patch({ coordinates: next });
}

function onPmtilesUrl(event: Event) {
  const raw = inputValue(event).trim();
  patch({ url: raw === "" ? undefined : `pmtiles://${raw.replace(/^pmtiles:\/\//, "")}` });
}

const pmtilesUrl = computed(() => String(props.source.url ?? "").replace(/^pmtiles:\/\//, ""));

const promoteIdString = computed(() => typeof props.source.promoteId === "string" ? props.source.promoteId : "");
const promoteIdMapping = computed(() => (
  props.source.promoteId && typeof props.source.promoteId === "object" ? props.source.promoteId : undefined
));
const promoteIdError = ref("");

function onPromoteIdMapping(value: unknown) {
  if (value === undefined) {
    promoteIdError.value = "";
    patch({ promoteId: undefined });
    return;
  }
  const valid = value && typeof value === "object" && !Array.isArray(value)
    && Object.values(value).every(item => typeof item === "string");
  if (!valid) {
    promoteIdError.value = t("Expected a JSON object mapping source-layer names to feature id property names");
    return;
  }
  promoteIdError.value = "";
  patch({ promoteId: value });
}

const geojsonData = computed(() => props.source.data ?? { type: "FeatureCollection", features: [] });

function onGeojsonJson(value: unknown) {
  patch({ data: value ?? { type: "FeatureCollection", features: [] } });
}
</script>

<template>
  <div class="mut-source-editor">
    <FieldBlock v-if="mode === 'tilejson_vector' || mode === 'tilejson_raster' || mode === 'tilejson_raster-dem'" :label="t('TileJSON URL')" wide>
      <input class="mut-input mut-input--mono" type="text" :value="source.url ?? ''" data-wd-key="source-url" @change="setString('url', $event)" />
    </FieldBlock>

    <FieldBlock v-else-if="mode === 'pmtiles_vector'" :label="t('PMTiles URL')" wide>
      <input class="mut-input mut-input--mono" type="text" :value="pmtilesUrl" data-wd-key="source-url" @change="onPmtilesUrl" />
    </FieldBlock>

    <FieldBlock v-else-if="mode === 'geojson_url'" :label="t('GeoJSON URL')" wide>
      <input class="mut-input mut-input--mono" type="text" :value="source.data ?? ''" data-wd-key="source-url" @change="setString('data', $event)" />
    </FieldBlock>

    <FieldBlock v-else-if="mode === 'geojson_json'" :label="t('GeoJSON')" wide>
      <JsonCodeEditor :model-value="geojsonData" lint-type="json" @update:model-value="onGeojsonJson" />
    </FieldBlock>

    <FieldBlock v-else-if="isTileList" :label="t('Tiles')" wide>
      <div class="mut-list-editor">
        <div v-for="(tile, index) in tiles" :key="index" class="mut-list-editor__row">
          <input
            class="mut-input mut-input--mono"
            type="text"
            :value="tile"
            :placeholder="index === tiles.length - 1 ? t('Add tile URL') : ''"
            :aria-label="`${t('Tiles')} ${index + 1}`"
            data-wd-key="source-tile-url"
            @change="updateListItem('tiles', index, ($event.target as HTMLInputElement).value)"
          />
          <button v-if="tile !== ''" type="button" class="mut-icon-btn mut-icon-btn--danger" :aria-label="t('Remove')" @click="removeListItem('tiles', index)">×</button>
        </div>
        <button v-if="tiles[tiles.length - 1] !== ''" type="button" class="mut-btn mut-btn--ghost" @click="addListItem('tiles')">+ {{ t("Add tile URL") }}</button>
      </div>
    </FieldBlock>

    <FieldBlock v-else-if="mode === 'image'" :label="t('Image URL')" wide>
      <input class="mut-input mut-input--mono" type="text" :value="source.url ?? ''" data-wd-key="source-url" @change="setString('url', $event)" />
    </FieldBlock>

    <FieldBlock v-else-if="mode === 'video'" :label="t('Video URLs')" wide>
      <div class="mut-list-editor">
        <div v-for="(url, index) in urls" :key="index" class="mut-list-editor__row">
          <input
            class="mut-input mut-input--mono"
            type="text"
            :value="url"
            :placeholder="index === urls.length - 1 ? t('Add video URL') : ''"
            :aria-label="`${t('Video URLs')} ${index + 1}`"
            data-wd-key="source-video-url"
            @change="updateListItem('urls', index, ($event.target as HTMLInputElement).value)"
          />
          <button v-if="url !== ''" type="button" class="mut-icon-btn mut-icon-btn--danger" :aria-label="t('Remove')" @click="removeListItem('urls', index)">×</button>
        </div>
        <button v-if="urls[urls.length - 1] !== ''" type="button" class="mut-btn mut-btn--ghost" @click="addListItem('urls')">+ {{ t("Add video URL") }}</button>
      </div>
    </FieldBlock>

    <div v-if="isImageOrVideo" class="mut-form-grid">
      <FieldBlock
        v-for="(pair, pairIndex) in coordinates()"
        :key="pairIndex"
        :label="t(coordinateNames[pairIndex])"
      >
        <div class="mut-inline-fields">
          <input class="mut-input mut-input--number" type="number" step="any" :value="pair[0]" :aria-label="`${t(coordinateNames[pairIndex])} longitude`" @change="setCoordinate(pairIndex, 0, $event)" />
          <input class="mut-input mut-input--number" type="number" step="any" :value="pair[1]" :aria-label="`${t(coordinateNames[pairIndex])} latitude`" @change="setCoordinate(pairIndex, 1, $event)" />
        </div>
      </FieldBlock>
    </div>

    <div v-if="isTileSource || isImageOrVideo" class="mut-form-grid">
      <FieldBlock v-if="isTileSource" :label="t('Scheme')">
        <select class="mut-select" :value="source.scheme ?? 'xyz'" data-wd-key="source-scheme" @change="setString('scheme', $event)">
          <option value="xyz">XYZ</option>
          <option value="tms">TMS</option>
        </select>
      </FieldBlock>
      <FieldBlock v-if="isTileSource" :label="t('Min Zoom')">
        <input class="mut-input mut-input--number" type="number" :value="source.minzoom ?? ''" data-wd-key="source-minzoom" @change="setNumber('minzoom', $event)" />
      </FieldBlock>
      <FieldBlock v-if="isTileSource" :label="t('Max Zoom')">
        <input class="mut-input mut-input--number" type="number" :value="source.maxzoom ?? ''" data-wd-key="source-maxzoom" @change="setNumber('maxzoom', $event)" />
      </FieldBlock>
      <FieldBlock v-if="isRaster" :label="t('Tile Size')">
        <input class="mut-input mut-input--number" type="number" :value="source.tileSize ?? ''" data-wd-key="source-tile-size" @change="setNumber('tileSize', $event)" />
      </FieldBlock>
      <FieldBlock v-if="isRasterDem" :label="t('Encoding')">
        <select class="mut-select" :value="source.encoding ?? 'mapbox'" data-wd-key="source-encoding" @change="setString('encoding', $event)">
          <option value="mapbox">Mapbox</option>
          <option value="terrarium">Terrarium</option>
        </select>
      </FieldBlock>
      <FieldBlock v-if="isTileSource" :label="t('Attribution')" wide>
        <input class="mut-input" type="text" :value="source.attribution ?? ''" data-wd-key="source-attribution" @change="setString('attribution', $event)" />
      </FieldBlock>
      <FieldBlock v-if="isVector || isRaster" :label="t('Volatile')">
        <label class="mut-checkbox">
          <input type="checkbox" :checked="!!source.volatile" data-wd-key="source-volatile" @change="setBoolean('volatile', $event)" />
          <span>{{ source.volatile ? "true" : "false" }}</span>
        </label>
      </FieldBlock>
    </div>

    <div v-if="isGeojson" class="mut-form-grid">
      <FieldBlock :label="t('Cluster')">
        <label class="mut-checkbox">
          <input type="checkbox" :checked="!!source.cluster" data-wd-key="source-cluster" @change="setBoolean('cluster', $event)" />
          <span>{{ source.cluster ? "true" : "false" }}</span>
        </label>
      </FieldBlock>
      <FieldBlock :label="t('Line Metrics')">
        <label class="mut-checkbox">
          <input type="checkbox" :checked="!!source.lineMetrics" data-wd-key="source-line-metrics" @change="setBoolean('lineMetrics', $event)" />
          <span>{{ source.lineMetrics ? "true" : "false" }}</span>
        </label>
      </FieldBlock>
      <FieldBlock :label="t('Generate ID')">
        <label class="mut-checkbox">
          <input type="checkbox" :checked="!!source.generateId" data-wd-key="source-generate-id" @change="setBoolean('generateId', $event)" />
          <span>{{ source.generateId ? "true" : "false" }}</span>
        </label>
      </FieldBlock>
      <FieldBlock :label="t('Feature ID property')" :field-spec="{ doc: t('Name of the feature property to use as feature id.') }">
        <input class="mut-input" type="text" :value="promoteIdString" data-wd-key="source-promote-id" @change="setString('promoteId', $event)" />
      </FieldBlock>
    </div>

    <div v-if="isVector" class="mut-form-grid">
      <FieldBlock :label="t('Feature ID property')" :field-spec="{ doc: t('Name or mapping of the feature property to use as feature id.') }">
        <input class="mut-input" type="text" :value="promoteIdString" data-wd-key="source-promote-id" @change="setString('promoteId', $event)" />
      </FieldBlock>
      <FieldBlock
        :label="t('Feature ID properties by source layer')"
        :error="promoteIdError"
        wide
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