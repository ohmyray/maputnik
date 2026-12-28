import { ensureStyleValidity } from "@maputnik/core";
import type { StyleSpecificationWithId } from "@maputnik/core";

/**
 * 内置演示样式：一份完全自包含的 GeoJSON 样式（无需网络即可渲染），
 * 覆盖多种编辑场景：
 * - 字面量属性（background-color / line-color）
 * - zoom 函数（parks.fill-opacity / pois.circle-opacity）
 * - 数据函数（parks.fill-color 的 match 表达式等待表达式编辑器编辑）
 * - 简单过滤器与组合过滤器（roads-casing / parks）
 * - 表达式（roads.line-width / pois.circle-radius / circle-color）
 */
const demoData = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { kind: "water", name: "珠江" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [113.235, 23.108],
          [113.315, 23.112],
          [113.305, 23.121],
          [113.255, 23.136],
          [113.238, 23.129],
          [113.235, 23.108],
        ]],
      },
    },
    {
      type: "Feature",
      properties: { kind: "park", name: "越秀公园" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [113.252, 23.132],
          [113.268, 23.133],
          [113.27, 23.143],
          [113.254, 23.144],
          [113.252, 23.132],
        ]],
      },
    },
    {
      type: "Feature",
      properties: { kind: "park", name: "天河公园" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [113.352, 23.118],
          [113.374, 23.119],
          [113.373, 23.133],
          [113.351, 23.131],
          [113.352, 23.118],
        ]],
      },
    },
    {
      type: "Feature",
      properties: { kind: "road", class: "primary", name: "中山大道" },
      geometry: {
        type: "LineString",
        coordinates: [
          [113.236, 23.124],
          [113.262, 23.126],
          [113.29, 23.128],
          [113.32, 23.128],
          [113.352, 23.127],
          [113.378, 23.126],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "road", class: "secondary", name: "体育西路" },
      geometry: {
        type: "LineString",
        coordinates: [
          [113.318, 23.108],
          [113.32, 23.122],
          [113.321, 23.136],
          [113.32, 23.148],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "road", class: "tertiary", name: "文明路" },
      geometry: {
        type: "LineString",
        coordinates: [
          [113.242, 23.131],
          [113.258, 23.13],
          [113.272, 23.13],
          [113.286, 23.129],
        ],
      },
    },
    {
      type: "Feature",
      properties: { kind: "poi", name: "陈家祠", category: "culture", rank: 2 },
      geometry: { type: "Point", coordinates: [113.249, 23.126] },
    },
    {
      type: "Feature",
      properties: { kind: "poi", name: "北京路", category: "shop", rank: 3 },
      geometry: { type: "Point", coordinates: [113.267, 23.125] },
    },
    {
      type: "Feature",
      properties: { kind: "poi", name: "早茶店", category: "food", rank: 1 },
      geometry: { type: "Point", coordinates: [113.281, 23.128] },
    },
    {
      type: "Feature",
      properties: { kind: "poi", name: "花城广场", category: "culture", rank: 3 },
      geometry: { type: "Point", coordinates: [113.321, 23.119] },
    },
    {
      type: "Feature",
      properties: { kind: "poi", name: "天河城", category: "shop", rank: 2 },
      geometry: { type: "Point", coordinates: [113.324, 23.131] },
    },
  ],
} as const;

/** 每次调用返回一份新的演示样式对象（可安全交给 StyleService.load）。 */
export function createDemoStyle(): StyleSpecificationWithId {
  const style: any = {
    version: 8,
    id: "maputnik-vue-demo",
    name: "Maputnik Vue 演示样式",
    center: [113.3, 23.127],
    zoom: 12,
    sources: {
      demo: {
        type: "geojson",
        data: JSON.parse(JSON.stringify(demoData)),
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": "#eef2f6" },
      },
      {
        id: "water",
        type: "fill",
        source: "demo",
        filter: ["==", "kind", "water"],
        paint: {
          "fill-color": "#93c5fd",
          "fill-outline-color": "#60a5fa",
        },
      },
      {
        id: "parks",
        type: "fill",
        source: "demo",
        filter: ["==", "kind", "park"],
        paint: {
          "fill-color": "#86c88a",
          "fill-opacity": { stops: [[10, 0.55], [14, 0.85]] },
        },
      },
      {
        id: "roads-casing",
        type: "line",
        source: "demo",
        filter: ["all", ["==", "kind", "road"], ["in", "class", "primary", "secondary"]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": { stops: [[10, 2.5], [15, 9]] },
        },
      },
      {
        id: "roads",
        type: "line",
        source: "demo",
        filter: ["==", "kind", "road"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": [
            "match",
            ["get", "class"],
            "primary",
            "#f59e0b",
            "secondary",
            "#fbbf24",
            "#94a3b8",
          ],
          "line-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            10,
            1,
            14,
            2.5,
            17,
            7,
          ],
        },
      },
      {
        id: "pois",
        type: "circle",
        source: "demo",
        filter: ["==", "kind", "poi"],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            10,
            3,
            14,
            6,
            17,
            11,
          ],
          "circle-color": [
            "match",
            ["get", "category"],
            "food",
            "#ef4444",
            "shop",
            "#8b5cf6",
            "culture",
            "#0ea5e9",
            "#64748b",
          ],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
          "circle-opacity": { stops: [[10, 0.7], [14, 1]] },
        },
      },
    ],
  };
  return ensureStyleValidity(style);
}

/** 空白样式（仅含 MapLibre 校验通过所需的最小结构）。 */
export function createBlankStyle(): StyleSpecificationWithId {
  return ensureStyleValidity({
    version: 8,
    id: "maputnik-vue-blank",
    name: "空白样式",
    center: [113.3, 23.127],
    zoom: 12,
    sources: {},
    layers: [],
  } as any);
}