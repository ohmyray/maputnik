import { describe, expect, it } from "vitest";
import {
  MAPBOXGL_1_13_ENGINE_ID,
  MAPBOXGL_1_13_WEBGL2_ENGINE_ID,
  MAPBOXGL_3_ENGINE_ID,
  MAP_ENGINE_CATALOG,
  engineFromMetadata,
  enginesForRenderer,
  normalizeEngineVersion,
  rendererFromMetadata,
} from "./engines";

describe("引擎目录与版本解析", () => {
  it("目录包含 MapLibre / Mapbox v3 / Mapbox 1.13 本地 fork / WebGL2 fork / OpenLayers", () => {
    expect(MAP_ENGINE_CATALOG.map(engine => engine.id)).toEqual([
      "mlgljs",
      MAPBOXGL_3_ENGINE_ID,
      MAPBOXGL_1_13_ENGINE_ID,
      MAPBOXGL_1_13_WEBGL2_ENGINE_ID,
      "ol",
    ]);
    expect(enginesForRenderer("mapboxgl").map(engine => engine.version)).toEqual(["3", "1.13", "1.13-webgl2"]);
    expect(enginesForRenderer("ol").map(engine => engine.id)).toEqual(["ol"]);
    expect(enginesForRenderer("unknown").map(engine => engine.id)).toEqual(["mlgljs"]);
  });

  it("rendererFromMetadata 兼容版本化写法并保留未知值回退", () => {
    expect(rendererFromMetadata({ "maputnik:renderer": "mapboxgl" })).toBe("mapboxgl");
    expect(rendererFromMetadata({ "maputnik:renderer": "mapboxgl-1.13" })).toBe("mapboxgl");
    expect(rendererFromMetadata({ "maputnik:renderer": "mapboxgl@1.13" })).toBe("mapboxgl");
    expect(rendererFromMetadata({ "maputnik:renderer": "mapboxgl@1.13-webgl2" })).toBe("mapboxgl");
    expect(rendererFromMetadata({ "maputnik:renderer": "ol" })).toBe("ol");
    expect(rendererFromMetadata({ "maputnik:renderer": "mlgljs" })).toBe("mlgljs");
    expect(rendererFromMetadata({ "maputnik:renderer": "unknown" })).toBe("mlgljs");
    expect(rendererFromMetadata(undefined)).toBe("mlgljs");
  });

  it("normalizeEngineVersion 将 Mapbox 1.x 映射到 1.13 fork，3.x 映射到 npm v3", () => {
    expect(normalizeEngineVersion("mapboxgl", undefined)).toBe("3");
    expect(normalizeEngineVersion("mapboxgl", "3")).toBe("3");
    expect(normalizeEngineVersion("mapboxgl", "3.37.1")).toBe("3");
    expect(normalizeEngineVersion("mapboxgl", "1")).toBe("1.13");
    expect(normalizeEngineVersion("mapboxgl", "1.13")).toBe("1.13");
    expect(normalizeEngineVersion("mapboxgl", "1.13.2")).toBe("1.13");
    expect(normalizeEngineVersion("mapboxgl", 1.13)).toBe("1.13");
    expect(normalizeEngineVersion("mapboxgl", "2.9")).toBe("3");
    expect(normalizeEngineVersion("mapboxgl", "1.13-webgl2")).toBe("1.13-webgl2");
    expect(normalizeEngineVersion("mapboxgl", "1.13.2-webgl2")).toBe("1.13-webgl2");
    expect(normalizeEngineVersion("mapboxgl", "1.13.3-webgl-2")).toBe("1.13-webgl2");
    expect(normalizeEngineVersion("mapboxgl", "webgl2")).toBe("1.13-webgl2");
    expect(normalizeEngineVersion("mapboxgl", "1-webgl2")).toBe("1.13-webgl2");
    expect(normalizeEngineVersion("mapboxgl", " WEBGL2 ")).toBe("1.13-webgl2");
    expect(normalizeEngineVersion("mlgljs", undefined)).toBe("6");
    expect(normalizeEngineVersion("ol", "anything")).toBe("10");
  });

  it("engineFromMetadata 按内联后缀 → renderer_version → 默认版本优先级解析", () => {
    expect(engineFromMetadata({ "maputnik:renderer": "mapboxgl" }).id).toBe("mapboxgl");
    expect(engineFromMetadata({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13",
    }).id).toBe("mapboxgl-1.13");
    expect(engineFromMetadata({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13.3",
    }).id).toBe("mapboxgl-1.13");
    expect(engineFromMetadata({
      "maputnik:renderer": "mapboxgl@1.13",
      "maputnik:renderer_version": "3",
    }).id).toBe("mapboxgl-1.13");
    expect(engineFromMetadata({
      "maputnik:renderer": "mapboxgl-1.13",
      "maputnik:renderer_version": "3",
    }).id).toBe("mapboxgl-1.13");
    expect(engineFromMetadata({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13-webgl2",
    }).id).toBe("mapboxgl-1.13-webgl2");
    expect(engineFromMetadata({
      "maputnik:renderer": "mapboxgl",
      "maputnik:renderer_version": "1.13.3-webgl2",
    }).id).toBe("mapboxgl-1.13-webgl2");
    expect(engineFromMetadata({
      "maputnik:renderer": "mapboxgl@1.13-webgl2",
      "maputnik:renderer_version": "3",
    }).id).toBe("mapboxgl-1.13-webgl2");
    // metadata 缺省版本时使用配置的默认版本
    expect(engineFromMetadata({ "maputnik:renderer": "mapboxgl" }, "1.13.2").id).toBe("mapboxgl-1.13");
    expect(engineFromMetadata({ "maputnik:renderer": "mapboxgl" }, "1.13-webgl2").id).toBe("mapboxgl-1.13-webgl2");
    expect(engineFromMetadata({ "maputnik:renderer": "ol" }, "1.13").id).toBe("ol");
    expect(engineFromMetadata(undefined).id).toBe("mlgljs");
    expect(engineFromMetadata({ "maputnik:renderer": "mapboxgl", "maputnik:renderer_version": "3.37.1" }).id).toBe("mapboxgl");
  });
});
