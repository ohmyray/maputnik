<script setup lang="ts">
import { computed } from "vue";
import {
  engineFromMetadata,
  enginesForRenderer,
  rendererFromMetadata,
  type MapRendererFamily,
} from "@maputnik/core";
import { useCordis, useStyleState } from "../../context";
import FieldBlock from "../FieldBlock.vue";
import JsonLiteralInput from "../JsonLiteralInput.vue";
import UrlInput from "../UrlInput.vue";
import SpecValueInput from "../SpecValueInput.vue";
import ModalShell from "./ModalShell.vue";
import { t } from "../../i18n";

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

function onNumber(key: string, event: Event) {
  const raw = textOf(event);
  setRoot(key, raw === "" ? undefined : Number(raw));
}

function onSectionText(section: "light" | "terrain" | "sky" | "transition" | "projection", property: string, event: Event) {
  const value = textOf(event);
  setSection(section, property, value === "" ? undefined : value);
}

function onSectionNumber(section: "light" | "terrain" | "sky" | "transition" | "projection", property: string, event: Event) {
  const raw = textOf(event);
  setSection(section, property, raw === "" ? undefined : Number(raw));
}

const metadata = computed<Record<string, any>>(() => (style.value.metadata as Record<string, any>) ?? {});
const renderer = computed<MapRendererFamily>(() => rendererFromMetadata(metadata.value));
const engineOptions = computed(() => enginesForRenderer(renderer.value));
const currentEngine = computed(() => engineFromMetadata(metadata.value));

function updateMetadata(patch: Record<string, unknown>) {
  const nextMetadata = { ...((ctx.style.style.metadata as Record<string, unknown> | undefined) ?? {}), ...patch };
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

const tokens = [
  { key: "maputnik:openmaptiles_access_token", label: "OpenMapTiles / MapTiler access token" },
  { key: "maputnik:thunderforest_access_token", label: "Thunderforest access token" },
  { key: "maputnik:stadia_access_token", label: "Stadia access token" },
  { key: "maputnik:locationiq_access_token", label: "LocationIQ access token" },
];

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

const centerLng = computed<number | "">(() => style.value.center?.[0] ?? "");
const centerLat = computed<number | "">(() => style.value.center?.[1] ?? "");

function onCenter(index: 0 | 1, event: Event) {
  const raw = textOf(event);
  const current = Array.isArray(style.value.center) ? style.value.center.slice() : [0, 0];
  current[index] = raw === "" ? 0 : Number(raw);
  setRoot("center", current);
}

const light = computed<any>(() => style.value.light ?? {});
const terrain = computed<any>(() => style.value.terrain ?? {});
const sky = computed<any>(() => style.value.sky ?? {});
const transition = computed<any>(() => style.value.transition ?? {});
const projection = computed<any>(() => style.value.projection ?? {});

const lightAnchors = computed<string[]>(() => Object.keys(spec.value?.light?.anchor?.values ?? { map: {}, viewport: {} }));
const lightPositions = computed<number[]>(() => {
  const value = light.value.position;
  return Array.isArray(value) && value.length >= 3 ? value.slice(0, 3) : [1.15, 210, 30];
});

function onLightPosition(index: number, event: Event) {
  const raw = textOf(event);
  const next = lightPositions.value.slice();
  next[index] = raw === "" ? 0 : Number(raw);
  setSection("light", "position", next);
}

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
    <div class="mut-form-grid">
      <FieldBlock :label="t('Name')" :field-spec="spec.$root?.name ?? {}">
        <input class="mut-input" type="text" :value="style.name ?? ''" data-wd-key="modal:settings.name" @change="onText('name', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Owner')" :field-spec="{ doc: t('Owner ID of the style. Used by Mapbox or future style APIs.') }">
        <input class="mut-input" type="text" :value="style.owner ?? ''" data-wd-key="modal:settings.owner" @change="onText('owner', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Sprite URL')" :field-spec="spec.$root?.sprite ?? {}" wide>
        <input class="mut-input mut-input--mono" type="text" :value="spriteText" data-wd-key="modal:settings.sprite" @change="onSpriteChange" />
      </FieldBlock>
      <FieldBlock :label="t('Glyphs URL')" :field-spec="spec.$root?.glyphs ?? {}" wide>
        <UrlInput :model-value="style.glyphs ?? ''" data-wd-key="modal:settings.glyphs" @update:model-value="setRoot('glyphs', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Font faces')" :field-spec="spec.$root?.['font-faces'] ?? {}" wide>
        <JsonLiteralInput :model-value="style['font-faces']" data-wd-key="modal:settings.font-faces" @update:model-value="setRoot('font-faces', $event)" />
      </FieldBlock>

      <FieldBlock
        v-for="token in tokens"
        :key="token.key"
        :label="t(token.label)"
        :field-spec="{ doc: t('Access token stored in style metadata for URL templates containing {key}.') }"
        wide
      >
        <input
          class="mut-input mut-input--mono"
          type="text"
          :value="metadata[token.key] ?? ''"
          :aria-label="t(token.label)"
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
          <input class="mut-input mut-input--number" type="number" step="any" :value="centerLng" :aria-label="`${t('Center')} longitude`" @change="onCenter(0, $event)" />
          <input class="mut-input mut-input--number" type="number" step="any" :value="centerLat" :aria-label="`${t('Center')} latitude`" @change="onCenter(1, $event)" />
        </div>
      </FieldBlock>
      <FieldBlock :label="t('Zoom')" :field-spec="spec.$root?.zoom ?? {}">
        <input class="mut-input mut-input--number" type="number" step="any" :value="style.zoom ?? ''" data-wd-key="modal:settings.zoom" @change="onNumber('zoom', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Bearing')" :field-spec="spec.$root?.bearing ?? {}">
        <input class="mut-input mut-input--number" type="number" step="any" :value="style.bearing ?? ''" data-wd-key="modal:settings.bearing" @change="onNumber('bearing', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Pitch')" :field-spec="spec.$root?.pitch ?? {}">
        <input class="mut-input mut-input--number" type="number" step="any" :value="style.pitch ?? ''" data-wd-key="modal:settings.pitch" @change="onNumber('pitch', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Roll')" :field-spec="spec.$root?.roll ?? {}">
        <input class="mut-input mut-input--number" type="number" step="any" :value="style.roll ?? ''" data-wd-key="modal:settings.roll" @change="onNumber('roll', $event)" />
      </FieldBlock>
      <FieldBlock :label="t('Center altitude')" :field-spec="spec.$root?.centerAltitude ?? {}">
        <input class="mut-input mut-input--number" type="number" step="any" :value="style.centerAltitude ?? ''" data-wd-key="modal:settings.center-altitude" @change="onNumber('centerAltitude', $event)" />
      </FieldBlock>
    </div>

    <section class="mut-modal-section">
      <h3>{{ t("Light") }}</h3>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Light anchor')" :field-spec="spec.light?.anchor ?? {}">
          <select class="mut-select" :value="light.anchor ?? spec.light?.anchor?.default ?? ''" @change="onSectionText('light', 'anchor', $event)">
            <option value="">{{ t("No value") }}</option>
            <option v-for="anchor in lightAnchors" :key="anchor" :value="anchor">{{ anchor }}</option>
          </select>
        </FieldBlock>
        <FieldBlock :label="t('Light color')" :field-spec="spec.light?.color ?? {}">
          <SpecValueInput :model-value="light.color" :field-spec="spec.light?.color ?? { type: 'color' }" field-name="light-color" @update:model-value="setSection('light', 'color', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Light intensity')" :field-spec="spec.light?.intensity ?? {}">
          <input class="mut-input mut-input--number" type="number" step="any" :value="light.intensity ?? ''" data-wd-key="modal:settings.light-intensity" @change="onSectionNumber('light', 'intensity', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Light position')" :field-spec="spec.light?.position ?? {}">
          <div class="mut-inline-fields">
            <input v-for="(item, index) in lightPositions" :key="index" class="mut-input mut-input--number" type="number" step="any" :value="item" :aria-label="`${t('Light position')} ${index + 1}`" @change="onLightPosition(index, $event)" />
          </div>
        </FieldBlock>
      </div>
    </section>

    <section class="mut-modal-section">
      <h3>{{ t("Terrain") }}</h3>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Terrain source')" :field-spec="spec.terrain?.source ?? {}">
          <input class="mut-input" type="text" :value="terrain.source ?? ''" data-wd-key="modal:settings.maputnik:terrain_source" @change="onSectionText('terrain', 'source', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Terrain exaggeration')" :field-spec="spec.terrain?.exaggeration ?? {}">
          <input class="mut-input mut-input--number" type="number" step="any" :value="terrain.exaggeration ?? ''" data-wd-key="modal:settings.terrain-exaggeration" @change="onSectionNumber('terrain', 'exaggeration', $event)" />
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
          <input class="mut-input mut-input--number" type="number" step="any" :value="sky['sky-horizon-blend'] ?? ''" data-wd-key="modal:settings.sky-horizon-blend" @change="onSectionNumber('sky', 'sky-horizon-blend', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Horizon fog blend')" :field-spec="spec.sky?.['horizon-fog-blend'] ?? {}">
          <input class="mut-input mut-input--number" type="number" step="any" :value="sky['horizon-fog-blend'] ?? ''" data-wd-key="modal:settings.horizon-fog-blend" @change="onSectionNumber('sky', 'horizon-fog-blend', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Fog ground blend')" :field-spec="spec.sky?.['fog-ground-blend'] ?? {}">
          <input class="mut-input mut-input--number" type="number" step="any" :value="sky['fog-ground-blend'] ?? ''" data-wd-key="modal:settings.fog-ground-blend" @change="onSectionNumber('sky', 'fog-ground-blend', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Atmosphere blend')" :field-spec="spec.sky?.['atmosphere-blend'] ?? {}">
          <input class="mut-input mut-input--number" type="number" step="any" :value="sky['atmosphere-blend'] ?? ''" data-wd-key="modal:settings.atmosphere-blend" @change="onSectionNumber('sky', 'atmosphere-blend', $event)" />
        </FieldBlock>
      </div>
    </section>

    <section class="mut-modal-section">
      <h3>{{ t("Transition & Projection") }}</h3>
      <div class="mut-form-grid">
        <FieldBlock :label="t('Transition delay')" :field-spec="spec.transition?.delay ?? {}">
          <input class="mut-input mut-input--number" type="number" step="any" :value="transition.delay ?? ''" data-wd-key="modal:settings.transition-delay" @change="onSectionNumber('transition', 'delay', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Transition duration')" :field-spec="spec.transition?.duration ?? {}">
          <input class="mut-input mut-input--number" type="number" step="any" :value="transition.duration ?? ''" data-wd-key="modal:settings.transition-duration" @change="onSectionNumber('transition', 'duration', $event)" />
        </FieldBlock>
        <FieldBlock :label="t('Projection')" :field-spec="spec.$root?.projection ?? {}">
          <select class="mut-select" :value="projection.type ?? ''" data-wd-key="modal:settings.projection" @change="onSectionText('projection', 'type', $event)">
            <option value="">{{ t("Undefined") }}</option>
            <option value="mercator">Mercator</option>
            <option value="globe">Globe</option>
            <option value="vertical-perspective">Vertical Perspective</option>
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
            :value="metadata['maputnik:mapbox_access_token'] ?? ''"
            data-wd-key="modal:settings.maputnik:mapbox_access_token"
            @change="setMetadata('maputnik:mapbox_access_token', textOf($event))"
          />
        </FieldBlock>
      </div>
    </section>
  </ModalShell>
</template>