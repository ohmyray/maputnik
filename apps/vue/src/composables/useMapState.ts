import { computed, getCurrentScope, onScopeDispose, shallowRef } from "vue";
import type { ComputedRef, ShallowRef } from "vue";
import type { Context } from "cordis";
import type { MapBounds, MapDebugOptions, MapLngLat, MapMode, MapViewState } from "@maputnik/map";

/**
 * MapService（`ctx.map`）到 Vue 响应式状态的桥接层。
 * 组件只读取这里返回的 ref / computed，不直接接触 MapLibre 实例或 Cordis 事件。
 */
export interface MapState {
  view: ShallowRef<MapViewState>;
  ready: ComputedRef<boolean>;
  zoom: ComputedRef<number>;
  center: ComputedRef<MapLngLat>;
  bearing: ComputedRef<number>;
  pitch: ComputedRef<number>;
  bounds: ComputedRef<MapBounds | null>;
  error: ComputedRef<string>;
  mode: ComputedRef<MapMode>;
  inspect: ComputedRef<boolean>;
  debug: ShallowRef<MapDebugOptions>;
}

export function useMapState(ctx: Context): MapState {
  const service = ctx.map;
  const view = shallowRef<MapViewState>(service.getViewState());
  const mode = shallowRef<MapMode>(service.mapMode);
  const debug = shallowRef<MapDebugOptions>(service.debug);

  const offs = [
    ctx.on("map/view", (state) => {
      view.value = state;
    }),
    ctx.on("map/mode", (event) => {
      mode.value = event.mode;
    }),
    ctx.on("map/debug", () => {
      debug.value = service.debug;
    }),
  ];

  if (getCurrentScope()) {
    onScopeDispose(() => {
      offs.forEach(off => off());
    });
  }

  return {
    view,
    debug,
    mode: computed(() => mode.value),
    inspect: computed(() => mode.value === "inspect"),
    ready: computed(() => view.value.ready),
    zoom: computed(() => view.value.zoom),
    center: computed(() => view.value.center),
    bearing: computed(() => view.value.bearing),
    pitch: computed(() => view.value.pitch),
    bounds: computed(() => view.value.bounds),
    error: computed(() => view.value.error),
  };
}