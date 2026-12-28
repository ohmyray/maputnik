import { describe, expect, it } from "vitest";
import { effectScope } from "vue";
import { Context } from "cordis";
import { SpecService, StyleService } from "@maputnik/cordis";
import { MapService } from "@maputnik/map";
import type { MapViewState } from "@maputnik/map";
import { useMapState } from "./useMapState";

function createCtx() {
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle: { version: 8, id: "x", sources: {}, layers: [] } as any });
  ctx.plugin(MapService);
  return ctx;
}

describe("useMapState", () => {
  it("读取 MapService 初始快照并随 map/view 事件响应式更新", () => {
    const ctx = createCtx();
    const state = useMapState(ctx);
    expect(state.ready.value).toBe(false);
    expect(state.zoom.value).toBe(12);
    expect(state.center.value).toEqual([113.3, 23.127]);
    expect(state.bearing.value).toBe(0);
    expect(state.pitch.value).toBe(0);
    expect(state.bounds.value).toBeNull();
    expect(state.error.value).toBe("");

    const next: MapViewState = {
      ready: true,
      zoom: 15.5,
      center: [114.1, 22.9],
      bearing: 30,
      pitch: 45,
      bounds: [[113, 22], [115, 24]],
      error: "tile failed",
    };
    ctx.emit("map/view", next);

    expect(state.ready.value).toBe(true);
    expect(state.zoom.value).toBe(15.5);
    expect(state.center.value).toEqual([114.1, 22.9]);
    expect(state.bearing.value).toBe(30);
    expect(state.pitch.value).toBe(45);
    expect(state.bounds.value).toEqual([[113, 22], [115, 24]]);
    expect(state.error.value).toBe("tile failed");
  });

  it("作用域销毁后自动解绑 map/view 监听", () => {
    const ctx = createCtx();
    const scope = effectScope();
    const state = scope.run(() => useMapState(ctx))!;

    ctx.emit("map/view", {
      ready: true,
      zoom: 9,
      center: [1, 2],
      bearing: 0,
      pitch: 0,
      bounds: null,
      error: "",
    });
    expect(state.zoom.value).toBe(9);

    scope.stop();
    ctx.emit("map/view", {
      ready: false,
      zoom: 3,
      center: [0, 0],
      bearing: 0,
      pitch: 0,
      bounds: null,
      error: "",
    });
    // 已解绑，保持解绑前的值
    expect(state.zoom.value).toBe(9);
  });

  it("桥接 mode / inspect 与 debug 选项变化", () => {
    const ctx = createCtx();
    const state = useMapState(ctx);
    expect(state.mode.value).toBe("map");
    expect(state.inspect.value).toBe(false);
    expect(state.debug.value).toEqual({});

    ctx.map.setInspectMode(true);
    expect(state.mode.value).toBe("inspect");
    expect(state.inspect.value).toBe(true);
    ctx.map.setDebugOptions({ showTileBoundaries: true, maxZoom: 18 });
    expect(state.debug.value).toEqual({ showTileBoundaries: true, maxZoom: 18 });

    ctx.map.setInspectMode(false);
    expect(state.mode.value).toBe("map");
    expect(state.inspect.value).toBe(false);
  });
});