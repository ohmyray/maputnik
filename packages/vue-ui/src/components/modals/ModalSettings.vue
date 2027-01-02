<script setup lang="ts">
import { computed } from "vue";
import {
  engineFromMetadata,
  enginesForRenderer,
  isPlainObject,
  rendererFromMetadata,
  type MapRendererFamily,
} from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import ArrayInput from "../ArrayInput.vue";
import FieldBlock from "../FieldBlock.vue";
import JsonLiteralInput from "../JsonLiteralInput.vue";
import NumberInput from "../NumberInput.vue";
import UrlInput from "../UrlInput.vue";
import SpecValueInput from "../SpecValueInput.vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";
import { enumOptionLabel } from "../../labels";

/**
 * 样式设置弹窗（对应 React 版 ModalSettings.tsx）：
 * 修改 StyleSpecification 的根属性、metadata token、light / terrain / sky / transition / projection，
 * 并支持把当前地图视图写回 center / zoom / bearing / pitch。
 */
const props = defineProps<{
  currentView?: {
    center: [number, number];
    zoom: number;
    bearing?: number;
    pitch?: number;
  };
}>();

const emit = defineEmits<{ (e: "close"): void }>();

const ctx = useCordis();
const state = useStyleState(ctx);
const spec = computed(() => ctx.spec.spec);
const style = computed<any>(() => state.style.value);

function setRoot(key: string, value: unknown) {
  ctx.style.setStyleProperty(key as any, value);
}

function setSection(section: "light" | "terrain" | "sky" | "transition" | "projection", property: string, value: unknown) {
  ctx.style.setStyleSectionProperty(section, property, value);
}

function setMetadata(key: string, value: unknown) {
  ctx.style.setStyleMetadataProperty(key, value === "" ? undefined : value);
}

function textOf(event: Event): string {
  return (event.target as HTMLInputElement | HTMLSelectElement).value;
}

function onText(key: string, event: Event) {
  const value = textOf(event);
  setRoot(key, value === "" ? undefined : value);
}

function setRootNumber(key: string, value: number | undefined) {
  setRoot(key, value);
}

function onSectionText(section: "light" | "terrain" | "sky" | "transition" | "projection", property: string, event: Event) {
  const value = textOf(event);
  setSection(section, property, value === "" ? undefined : value);
}

function setSectionNumber(section: "light" | "terrain" | "sky" | "transition" | "projection", property: string, value: number | undefined) {
  setSection(section, property, value);
}

function fieldDefault(field: any): number | undefined {
  const value = field?.default;
  return typeof value === "number" ? value : undefined;
}

const metadataRootInvalid = computed(() => (
  style.value.metadata !== undefined && !isPlainObject(style.value.metadata)
));
const metadata = computed<Record<string, any>>(() => (
  isPlainObject(style.value.metadata) ? style.value.metadata : {}
));
const renderer = computed<MapRendererFamily>(() => rendererFromMetadata(metadata.value));
const engineOptions = computed(() => enginesForRenderer(renderer.value));
const currentEngine = computed(() => engineFromMetadata(metadata.value));

function updateMetadata(patch: Record<string, unknown>) {
  const raw = ctx.style.style.metadata;
  // 畸形 metadata（字符串/数组/数字/null）在写入令牌或渲染器时重建为干净对象。
  const nextMetadata = { ...(isPlainObject(raw) ? raw : {}), ...patch };
  ctx.style.updateStyle({ ...ctx.style.style, metadata: nextMetadata as any });
}

function onRendererChange(event: Event) {
  const nextRenderer = textOf(event) as MapRendererFamily;
  const defaultVersion = enginesForRenderer(nextRenderer)[0]?.version;
  updateMetadata({
    "maputnik:renderer": nextRenderer,
    ...(defaultVersion ? { "maputnik:renderer_version": defaultVersion } : {}),
  });
}

function onEngineVersionChange(event: Event) {
  // 归一化为家族主值 + 独立版本字段，避免内联后缀（如 mapboxgl@1.13）继续覆盖用户选择
  updateMetadata({
    "maputnik:renderer": renderer.value,
    "maputnik:renderer_version": textOf(event),
  });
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

function metadataText(key: string): string {
  const value = metadata.value[key];
  return typeof value === "string" ? value : "";
}

const spriteText = computed(() => {
  const sprite = style.value.sprite;
  if (sprite === undefined) return "";
  return typeof sprite === "string" ? sprite : JSON.stringify(sprite);
});

function onSpriteChange(event: Event) {
  const raw = textOf(event).trim();
  if (raw === "") {
    setRoot("sprite", undefined);
    return;
  }
  if (raw.startsWith("[") || raw.startsWith("{") || raw.startsWith("\"")) {
    try {
      setRoot("sprite", JSON.parse(raw));
      return;
    } catch {
      // 非合法 JSON 时按 URL 字符串处理
    }
  }
  setRoot("sprite", raw);
}

const centerValue = computed<unknown[] | undefined>(() => (
  Array.isArray(style.value.center) ? style.value.center : undefined
));

const light = computed<any>(() => (isPlainObject(style.value.light) ? style.value.light : {}));
const lightPositionValue = computed<unknown[] | undefined>(() => (
  Array.isArray(light.value.position) ? light.value.position : undefined
));
const terrain = computed<any>(() => (isPlainObject(style.value.terrain) ? style.value.terrain : {}));
const sky = computed<any>(() => (isPlainObject(style.value.sky) ? style.value.sky : {}));
const transition = computed<any>(() => (isPlainObject(style.value.transition) ? style.value.transition : {}));
const projection = computed<any>(() => (isPlainObject(style.value.projection) ? style.value.projection : {}));

const lightAnchors = computed<string[]>(() => Object.keys(spec.value?.light?.anchor?.values ?? { map: {}, viewport: {} }));

function useCurrentView() {
  const view = props.currentView;
  if (!view) return;
  const round = (value: number, digits: number) => Number(value.toFixed(digits));
  ctx.style.updateStyle({
    ...ctx.style.style,
    center: [round(view.center[0], 5), round(view.center[1], 5)],
    zoom: round(view.zoom, 2),
    ...(view.bearing !== undefined ? { bearing: round(view.bearing, 1) } : {}),
    ...(view.pitch !== undefined ? { pitch: round(view.pitch, 1) } : {}),
  });
}
</script>

<template>
  <ModalShell title="Style Settings" data-wd-key="modal:settings" size="md" @close="emit('close')">
    <p
      v-if="metadataRootInvalid"
      class="mut-modal-error maputnik-modal-error"
      role="alert"
      data-wd-key="modal:settings.invalid-metadata"
    >{{ t("Style metadata structure is invalid (expected an object). Editing a token or renderer rebuilds metadata; you can also fix it in the code editor.") }}</p>
    <div class="mut-form-grid">
      <FieldBlock :label="t('Name')" :field-spec="spec.$root?.name ?? {}">
        <input class="mut-input" type="text" :value="typeof style.name === 'string' ? style.name : ''" data-wd-key="modal:settings.name" @change="onText('name', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Owner')" :field-spec="{ doc: t('Owner ID of the style. Used by Mapbox or future style APIs.') }">
        <input class="mut-input" type="text" :value="typeof style.owner === 'string' ? style.owner : ''" data-wd-key="modal:settings.owner" @change="onText('owner', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Sprite URL')" :field-spec="spec.$root?.sprite ?? {}" wide data-wd-key="modal:settings.sprite">
        <input class="mut-input mut-input--mono" type="text" :value="spriteText" @change="onSpriteChange" />
      </FieldBlock>
      <FieldBlock :label="t('Glyphs URL')" :field-spec="spec.$root?.glyphs ?? {}" wide>
        <UrlInput :model-value="style.glyphs ?? ''" data-wd-key="modal:settings.glyphs" @update:model-value="setRoot('glyphs', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Font faces')" :field-spec="spec.$root?.['font-faces'] ?? {}" wide data-wd-key="modal:settings.font-faces">
        <JsonLiteralInput :model-value="style['font-faces']" @update:model-value="setRoot('font-faces', $event)" />
      </FieldBlock>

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
          :data-wd-key="`modal:settings.${token.key}`"
          @change="setMetadata(token.key, ($event.target as HTMLInputElement).value)"
        />
      </FieldBlock>
    </div>

    <div class="mut-modal-section">
      <button
        type="button"
        class="mut-btn"
        :disabled="!props.currentView"
        data-wd-key="modal:settings.view-from-map"
        @click="useCurrentView"
      >{{ t("Use current map view") }}</button>
    </div>

    <div class="mut-form-grid">
      <FieldBlock :label="t('Center')" :field-spec="spec.$root?.center ?? {}">
        <div class="mut-inline-fields">
          <ArrayInput
            :model-value="centerValue"
            :length="2"
            type="number"
            :default-value="[0, 0]"
            :aria-label="t('Center')"
            :item-aria-labels="[`${t('Center')} ${t('Longitude')}`, `${t('Center')} ${t('Latitude')}`]"
            @update:model-value="setRoot('center', $event)"
          />
        </div>
      </FieldBlock>
      <FieldBlock :label="t('Zoom')" :field-spec="spec.$root?.zoom ?? {}">
        <NumberInput :model-value="typeof style.zoom === 'number' ? style.zoom : undefined" :default-value="fieldDefault(spec.$root?.zoom) ?? 0" data-wd-key="modal:settings.zoom" @update:model-value="setRootNumber('zoom', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Bearing')" :field-spec="spec.$root?.bearing ?? {}">
        <NumberInput :model-value="typeof style.bearing === 'number' ? style.bearing : undefined" :default-value="fieldDefault(spec.$root?.bearing)" data-wd-key="modal:settings.bearing" @update:model-value="setRootNumber('bearing', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Pitch')" :field-spec="spec.$root?.pitch ?? {}">
        <NumberInput :model-value="typeof style.pitch === 'number' ? style.pitch : undefined" :default-value="fieldDefault(spec.$root?.pitch)" data-wd-key="modal:settings.pitch" @update:model-value="setRootNumber('pitch', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Roll')" :field-spec="spec.$root?.roll ?? {}">
        <NumberInput :model-value="typeof style.roll === 'number' ? style.roll : undefined" :default-value="fieldDefault(spec.$root?.roll)" data-wd-key="modal:settings.roll" @update:model-value="setRootNumber('roll', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Center altitude')" :field-spec="spec.$root?.centerAltitude ?? {}">
        <NumberInput :model-value="typeof style.centerAltitude === 'number' ? style.centerAltitude : undefined" :default-value="fieldDefault(spec.$root?.centerAltitude)" data-wd-key="modal:settings.center-altitude" @update:model-value="setRootNumber('centerAltitude', $event)" />
      </FieldBlock>
    </div>

    <section class="mut-modal-section">
      <h3>{{ t("Light") }}</h3>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Light anchor')" :field-spec="spec.light?.anchor ?? {}">
          <select class="mut-select" :value="light.anchor ?? spec.light?.anchor?.default ?? ''" @change="onSectionText('light', 'anchor', $event)">
            <option value="">{{ t("No value") }}</option>
            <option v-for="anchor in lightAnchors" :key="anchor" :value="anchor">{{ enumOptionLabel(anchor) }}</option>
          </select>
        </FieldBlock>
        <FieldBlock :label="t('Light color')" :field-spec="spec.light?.color ?? {}">
          <SpecValueInput :model-value="light.color" :field-spec="spec.light?.color ?? { type: 'color' }" field-name="light-color" @update:model-value="setSection('light', 'color', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Light intensity')" :field-spec="spec.light?.intensity ?? {}">
          <NumberInput :model-value="typeof light.intensity === 'number' ? light.intensity : undefined" :default-value="fieldDefault(spec.light?.intensity)" data-wd-key="modal:settings.light-intensity" @update:model-value="setSectionNumber('light', 'intensity', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Light position')" :field-spec="spec.light?.position ?? {}">
          <div class="mut-inline-fields">
            <ArrayInput
              :model-value="lightPositionValue"
              :length="3"
              type="number"
              :default-value="[1.15, 210, 30]"
              :aria-label="t('Light position')"
              @update:model-value="setSection('light', 'position', $event)"
            />
          </div>
        </FieldBlock>
      </div>
    </section>

    <section class="mut-modal-section">
      <h3>{{ t("Terrain") }}</h3>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Terrain source')" :field-spec="spec.terrain?.source ?? {}">
          <input class="mut-input" type="text" :value="typeof terrain.source === 'string' ? terrain.source : ''" data-wd-key="modal:settings.maputnik:terrain_source" @change="onSectionText('terrain', 'source', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Terrain exaggeration')" :field-spec="spec.terrain?.exaggeration ?? {}">
          <NumberInput :model-value="typeof terrain.exaggeration === 'number' ? terrain.exaggeration : undefined" :default-value="fieldDefault(spec.terrain?.exaggeration)" data-wd-key="modal:settings.terrain-exaggeration" @update:model-value="setSectionNumber('terrain', 'exaggeration', $event)" />
        </FieldBlock>
      </div>
    </section>

    <section class="mut-modal-section">
      <h3>{{ t("Sky") }}</h3>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Sky color')" :field-spec="spec.sky?.['sky-color'] ?? {}">
          <SpecValueInput :model-value="sky['sky-color']" :field-spec="spec.sky?.['sky-color'] ?? { type: 'color' }" field-name="sky-color" @update:model-value="setSection('sky', 'sky-color', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Horizon color')" :field-spec="spec.sky?.['horizon-color'] ?? {}">
          <SpecValueInput :model-value="sky['horizon-color']" :field-spec="spec.sky?.['horizon-color'] ?? { type: 'color' }" field-name="horizon-color" @update:model-value="setSection('sky', 'horizon-color', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Fog color')" :field-spec="spec.sky?.['fog-color'] ?? {}">
          <SpecValueInput :model-value="sky['fog-color']" :field-spec="spec.sky?.['fog-color'] ?? { type: 'color' }" field-name="fog-color" @update:model-value="setSection('sky', 'fog-color', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Sky horizon blend')" :field-spec="spec.sky?.['sky-horizon-blend'] ?? {}">
          <NumberInput :model-value="typeof sky['sky-horizon-blend'] === 'number' ? sky['sky-horizon-blend'] : undefined" :default-value="fieldDefault(spec.sky?.['sky-horizon-blend'])" data-wd-key="modal:settings.sky-horizon-blend" @update:model-value="setSectionNumber('sky', 'sky-horizon-blend', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Horizon fog blend')" :field-spec="spec.sky?.['horizon-fog-blend'] ?? {}">
          <NumberInput :model-value="typeof sky['horizon-fog-blend'] === 'number' ? sky['horizon-fog-blend'] : undefined" :default-value="fieldDefault(spec.sky?.['horizon-fog-blend'])" data-wd-key="modal:settings.horizon-fog-blend" @update:model-value="setSectionNumber('sky', 'horizon-fog-blend', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Fog ground blend')" :field-spec="spec.sky?.['fog-ground-blend'] ?? {}">
          <NumberInput :model-value="typeof sky['fog-ground-blend'] === 'number' ? sky['fog-ground-blend'] : undefined" :default-value="fieldDefault(spec.sky?.['fog-ground-blend'])" data-wd-key="modal:settings.fog-ground-blend" @update:model-value="setSectionNumber('sky', 'fog-ground-blend', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Atmosphere blend')" :field-spec="spec.sky?.['atmosphere-blend'] ?? {}">
          <NumberInput :model-value="typeof sky['atmosphere-blend'] === 'number' ? sky['atmosphere-blend'] : undefined" :default-value="fieldDefault(spec.sky?.['atmosphere-blend'])" data-wd-key="modal:settings.atmosphere-blend" @update:model-value="setSectionNumber('sky', 'atmosphere-blend', $event)" />
        </FieldBlock>
      </div>
    </section>

    <section class="mut-modal-section">
      <h3>{{ t("Transition & Projection") }}</h3>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Transition delay')" :field-spec="spec.transition?.delay ?? {}">
          <NumberInput :model-value="typeof transition.delay === 'number' ? transition.delay : undefined" :default-value="fieldDefault(spec.transition?.delay)" data-wd-key="modal:settings.transition-delay" @update:model-value="setSectionNumber('transition', 'delay', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Transition duration')" :field-spec="spec.transition?.duration ?? {}">
          <NumberInput :model-value="typeof transition.duration === 'number' ? transition.duration : undefined" :default-value="fieldDefault(spec.transition?.duration)" data-wd-key="modal:settings.transition-duration" @update:model-value="setSectionNumber('transition', 'duration', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Projection')" :field-spec="spec.$root?.projection ?? {}">
          <select class="mut-select" :value="projection.type ?? ''" data-wd-key="modal:settings.projection" @change="onSectionText('projection', 'type', $event)">
            <option value="">{{ t("Undefined") }}</option>
            <option value="mercator">{{ t("Mercator") }}</option>
            <option value="globe">{{ t("Globe") }}</option>
            <option value="vertical-perspective">{{ t("Vertical Perspective") }}</option>
          </select>
        </FieldBlock>
        <FieldBlock
          :label="t('Style renderer')"
          :field-spec="{ doc: t('Renderer used to display the style in the editor.') }"
        >
          <select
            class="mut-select"
            :value="renderer"
            data-wd-key="modal:settings.maputnik:renderer"
            @change="onRendererChange"
          >
            <option value="mlgljs">MapLibreGL JS</option>
            <option value="mapboxgl">Mapbox GL JS</option>
            <option value="ol">{{ t("OpenLayers (experimental)") }}</option>
          </select>
        </FieldBlock>
        <FieldBlock
          v-if="engineOptions.length > 1"
          :label="t('Renderer version')"
          :field-spec="{ doc: t('Engine version used to display the style. Mapbox GL JS 1.13 loads the local fork build.') }"
        >
          <select
            class="mut-select"
            :value="currentEngine.version"
            data-wd-key="modal:settings.maputnik:renderer_version"
            @change="onEngineVersionChange"
          >
            <option v-for="engine in engineOptions" :key="engine.id" :value="engine.version">
              {{ t(engine.label) }}
            </option>
          </select>
        </FieldBlock>
        <FieldBlock
          v-if="renderer === 'mapboxgl'"
          :label="t('Mapbox access token')"
          :field-spec="{ doc: t('Access token used by the Mapbox GL JS renderer for mapbox:// URLs. Falls back to VITE_MAPBOX_ACCESS_TOKEN.') }"
          wide
        >
          <input
            class="mut-input mut-input--mono"
            type="text"
            autocomplete="off"
            spellcheck="false"
            placeholder="pk..."
            :value="metadataText('maputnik:mapbox_access_token')"
            data-wd-key="modal:settings.maputnik:mapbox_access_token"
            @change="setMetadata('maputnik:mapbox_access_token', textOf($event))"
          />
        </FieldBlock>
      </div>
    </section>
  </ModalShell>
</template>