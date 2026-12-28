import { inject, type InjectionKey, type Plugin as VuePlugin } from "vue";
import type { Context } from "cordis";
// 引入 @maputnik/cordis 的模块扩充（ctx.style / ctx.spec 与 style/*、spec/* 事件类型）
import type {} from "@maputnik/cordis";

/** Vue 应用里注入 Cordis Context 的 key。 */
export const cordisContextKey: InjectionKey<Context> = Symbol("maputnik-cordis");

/**
 * Vue 插件：把 Cordis Context 注入整个组件树。
 * 用法：`createApp(App).use(vueCordisPlugin, ctx).mount("#app")`
 */
export const vueCordisPlugin: VuePlugin<[Context]> = {
  install(app, ctx) {
    app.provide(cordisContextKey, ctx);
  },
};

export { useStyleState } from "./composables/useStyleState";

/** 在任意子组件里取回 Cordis Context（进而访问 ctx.style / ctx.spec / ctx.ui）。 */
export function useCordis(): Context {
  const ctx = inject(cordisContextKey, null);
  if (!ctx) {
    throw new Error("Maputnik Cordis Context 未注入：请在应用入口调用 app.use(vueCordisPlugin, ctx)");
  }
  return ctx;
}