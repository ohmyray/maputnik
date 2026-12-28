import { computed, getCurrentScope, onScopeDispose, shallowRef } from "vue";
import type { ComputedRef, ShallowRef } from "vue";
import type { Context } from "cordis";
import type { MapBounds, MapLngLat, MapViewState } from "@maputnik/map";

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
}

export function useMapState(ctx: Context): MapState {
  const service = ctx.map;
  const view = shallowRef<MapViewState>(service.getViewState());

  const off = ctx.on("map/view", (state) => {
    view.value = state;
  });

  if (getCurrentScope()) {
    onScopeDispose(() => {
      off();
    });
  }

  return {
    view,
    ready: computed(() => view.value.ready),
    zoom: computed(() => view.value.zoom),
    center: computed(() => view.value.center),
    bearing: computed(() => view.value.bearing),
    pitch: computed(() => view.value.pitch),
    bounds: computed(() => view.value.bounds),
    error: computed(() => view.value.error),
  };
}