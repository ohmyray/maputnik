import { Context } from "cordis";
import { mount } from "@vue/test-utils";
import type { GlobalMountOptions } from "@vue/test-utils";
import type { Component } from "vue";
import { SpecService, StyleService } from "@maputnik/cordis";
import type { StyleSpecificationWithId } from "@maputnik/core";
import { ensureStyleValidity } from "@maputnik/core";
import { vueCordisPlugin } from "./context";
import { UiService } from "./services/ui-service";

/** 创建带 SpecService / StyleService / UiService 的测试用 Cordis Context。 */
export function createTestContext(initialStyle?: StyleSpecificationWithId): Context {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, {
    initialStyle: initialStyle ?? testStyle(),
  });
  ctx.plugin(UiService);
  return ctx;
}

export const cordisGlobal = (ctx: Context): GlobalMountOptions => ({
  plugins: [[vueCordisPlugin, ctx]],
});

/** 挂载依赖 Cordis Context 的组件。 */
export function mountWithCordis(
  component: Component,
  ctx: Context,
  options: {
    props?: Record<string, unknown>;
    slots?: Record<string, unknown>;
    stubs?: GlobalMountOptions["stubs"];
  } = {},
) {
  return mount(component as any, {
    props: options.props,
    slots: options.slots,
    global: {
      ...cordisGlobal(ctx),
      stubs: options.stubs,
    },
  });
}

/** 测试用最小样式：两个图层 + 一个自包含 GeoJSON source。 */
export function testStyle(): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "test-style",
    name: "Test Style",
    sources: {
      places: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": "#ffffff" } },
      {
        id: "buildings",
        type: "fill",
        source: "places",
        paint: { "fill-color": "#3366ff", "fill-opacity": 0.8 },
      },
      {
        id: "pois",
        type: "circle",
        source: "places",
        filter: ["==", "kind", "city"],
        paint: { "circle-radius": 4 },
      },
    ],
  } as any);
}