import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from "vue";
import type { ComputedRef, Ref, ShallowRef } from "vue";
import type { Context } from "cordis";
import { getStyleLayers } from "@maputnik/core";
import type {
  MappedError,
  SourceWithLayers,
  StyleLayer,
  StyleSpecificationWithId,
} from "@maputnik/core";

/**
 * StyleService（纯事件驱动的 Cordis 服务）到 Vue 响应式状态的桥接层。
 * 组件只需要读这里返回的 ref / computed，不需要知道 Cordis 事件细节。
 */
export interface StyleState {
  style: ShallowRef<StyleSpecificationWithId>;
  dirtyStyle: ShallowRef<StyleSpecificationWithId | undefined>;
  errors: ShallowRef<MappedError[]>;
  selectedLayerIndex: Ref<number>;
  selectionRevision: Ref<number>;
  sources: ShallowRef<Record<string, SourceWithLayers>>;
  canUndo: Ref<boolean>;
  canRedo: Ref<boolean>;
  layers: ComputedRef<StyleLayer[]>;
  selectedLayer: ComputedRef<StyleLayer | undefined>;
}

export function useStyleState(ctx: Context): StyleState {
  const service = ctx.style;

  const style = shallowRef(service.style);
  const dirtyStyle = shallowRef(service.dirtyStyle);
  const errors = shallowRef(service.errors);
  const selectedLayerIndex = ref(service.selectedLayerIndex);
  const selectionRevision = ref(service.selectionRevision);
  const sources = shallowRef(service.sourceCatalog);
  const canUndo = ref(service.canUndo);
  const canRedo = ref(service.canRedo);

  const syncAll = () => {
    style.value = service.style;
    dirtyStyle.value = service.dirtyStyle;
    errors.value = service.errors;
    selectedLayerIndex.value = service.selectedLayerIndex;
    selectionRevision.value = service.selectionRevision;
    sources.value = service.sourceCatalog;
    canUndo.value = service.canUndo;
    canRedo.value = service.canRedo;
  };
  const syncSelection = (index: number) => {
    selectedLayerIndex.value = index;
    selectionRevision.value = service.selectionRevision;
  };
  const syncSources = () => {
    sources.value = service.sourceCatalog;
  };
  const syncHistory = (state: { canUndo: boolean; canRedo: boolean }) => {
    canUndo.value = state.canUndo;
    canRedo.value = state.canRedo;
  };

  const offs = [
    ctx.on("style/changed", syncAll),
    ctx.on("style/selection", syncSelection),
    ctx.on("style/sources", syncSources),
    ctx.on("style/history", syncHistory),
  ];

  if (getCurrentScope()) {
    onScopeDispose(() => {
      offs.forEach(off => off());
    });
  }

  return {
    style,
    dirtyStyle,
    errors,
    selectedLayerIndex,
    selectionRevision,
    sources,
    canUndo,
    canRedo,
    layers: computed(() => getStyleLayers(style.value)),
    selectedLayer: computed(() => getStyleLayers(style.value)[selectedLayerIndex.value]),
  };
}