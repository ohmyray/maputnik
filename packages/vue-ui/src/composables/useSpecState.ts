import { getCurrentScope, onScopeDispose, shallowRef } from "vue";
import type { ShallowRef } from "vue";
import type { Context } from "cordis";

/**
 * SpecService（ctx.spec）到 Vue 响应式状态的桥接：当字体 / 图标列表变化时更新 `spec`。
 */
export interface SpecState {
  spec: ShallowRef<Record<string, any>>;
  fonts: ShallowRef<string[]>;
  sprites: ShallowRef<string[]>;
}

export function useSpecState(ctx: Context): SpecState {
  const service = ctx.spec;
  const spec = shallowRef(service.spec);
  const fonts = shallowRef(service.fonts);
  const sprites = shallowRef(service.sprites);

  const sync = () => {
    spec.value = service.spec;
    fonts.value = service.fonts;
    sprites.value = service.sprites;
  };

  const off = ctx.on("spec/changed", sync);
  if (getCurrentScope()) {
    onScopeDispose(off);
  }

  return { spec, fonts, sprites };
}