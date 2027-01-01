import latest from "@maplibre/maplibre-gl-style-spec/dist/latest.json";
import type { FieldSpec, LayerEditorGroupDef } from "./types";

/**
 * 最新版 MapLibre style-spec。
 * React 版在 App 里把 `$root.glyphs.values` / `$root.sprite.values` 替换为动态抓取到的字体与图标列表，
 * Vue 版的 `@maputnik/cordis` 的 `SpecService` 也以同样的方式在副本上更新。
 */
export const styleSpec = latest as unknown as Record<string, any>;

/** 这些属性的取值来自 sprite（图标）列表。 */
export const ICON_PROPERTIES = [
  "background-pattern",
  "fill-pattern",
  "line-pattern",
  "fill-extrusion-pattern",
  "icon-image",
];

export type PropertyGroupName = "paint" | "layout";

/** 判断属性属于 paint 还是 layout 分组。 */
export function getGroupName(
  spec: Record<string, any>,
  layerType: string,
  fieldName: string,
): PropertyGroupName {
  const paint = spec[`paint_${layerType}`] || {};
  return fieldName in paint ? "paint" : "layout";
}

/**
 * 从样式规范中取某个图层属性的字段定义；图标属性与 `text-font` 的枚举值
 * 分别替换为 spec.$root 中的 sprite / glyphs 列表。
 */
export function getFieldSpec(
  spec: Record<string, any>,
  layerType: string,
  fieldName: string,
): FieldSpec {
  const groupName = getGroupName(spec, layerType, fieldName);
  const group = spec[`${groupName}_${layerType}`] || {};
  const fieldSpec = (group[fieldName] || {}) as FieldSpec;

  if (ICON_PROPERTIES.indexOf(fieldName) >= 0) {
    return {
      ...fieldSpec,
      values: spec.$root?.sprite?.values,
    };
  }
  if (fieldName === "text-font") {
    return {
      ...fieldSpec,
      values: spec.$root?.glyphs?.values,
    };
  }
  return fieldSpec;
}

/** 读取图层当前的属性值及所属分组（按图层类型从样式规范判断，而非依赖属性是否已存在）。 */
export function getPropertyValue(layer: Record<string, any>, fieldName: string): {
  value: any;
  group: PropertyGroupName;
} {
  const paint = layer.paint || {};
  const layout = layer.layout || {};
  const layerType = typeof layer.type === "string" ? layer.type : "";
  const group = layerType
    ? getGroupName(styleSpec, layerType, fieldName)
    : (fieldName in paint ? "paint" : "layout");
  return {
    value: group === "paint" ? paint[fieldName] : layout[fieldName],
    group,
  };
}

/** 更新 spec.$root.<field>.values（字体/图标列表）。 */
export function updateRootSpec(
  spec: Record<string, any>,
  fieldName: string,
  newValues: unknown[],
): Record<string, any> {
  return {
    ...spec,
    $root: {
      ...spec.$root,
      [fieldName]: {
        ...spec.$root?.[fieldName],
        values: newValues,
      },
    },
  };
}

function getLayoutForSymbolType(): LayerEditorGroupDef[] {
  return [
    {
      titleKey: "General layout properties",
      id: "General_layout_properties",
      type: "properties",
      fields: Object.keys(styleSpec.layout_symbol).filter(f => f.startsWith("symbol-") || f === "visibility"),
    },
    {
      titleKey: "Text layout properties",
      id: "Text_layout_properties",
      type: "properties",
      fields: Object.keys(styleSpec.layout_symbol).filter(f => f.startsWith("text-")),
    },
    {
      titleKey: "Icon layout properties",
      id: "Icon_layout_properties",
      type: "properties",
      fields: Object.keys(styleSpec.layout_symbol).filter(f => f.startsWith("icon-")),
    },
    {
      titleKey: "Text paint properties",
      id: "Text_paint_properties",
      type: "properties",
      fields: Object.keys(styleSpec.paint_symbol).filter(f => f.startsWith("text-")),
    },
    {
      titleKey: "Icon paint properties",
      id: "Icon_paint_properties",
      type: "properties",
      fields: Object.keys(styleSpec.paint_symbol).filter(f => f.startsWith("icon-")),
    },
  ];
}

/** 按图层类型推导 paint / layout 属性分组。 */
export function getLayoutGroupsForType(layerType: string): LayerEditorGroupDef[] {
  if (Object.keys(styleSpec.layer.type.values).indexOf(layerType) < 0) {
    return [];
  }
  if (layerType === "symbol") {
    return getLayoutForSymbolType();
  }
  const groups: LayerEditorGroupDef[] = [];
  const paintGroup = styleSpec[`paint_${layerType}`];
  const layoutGroup = styleSpec[`layout_${layerType}`];
  if (paintGroup && Object.keys(paintGroup).length > 0) {
    groups.push({
      titleKey: "Paint properties",
      id: "Paint_properties",
      type: "properties",
      fields: Object.keys(paintGroup),
    });
  }
  if (layoutGroup && Object.keys(layoutGroup).length > 0) {
    groups.push({
      titleKey: "Layout properties",
      id: "Layout_properties",
      type: "properties",
      fields: Object.keys(layoutGroup),
    });
  }
  return groups;
}

/** 图层编辑器全部折叠分组：图层基础信息、过滤器、paint/layout 属性、JSON 编辑器。 */
export function getLayerEditorGroups(layerType: string): LayerEditorGroupDef[] {
  return [
    { id: "layer", titleKey: "Layer", type: "layer" },
    { id: "filter", titleKey: "Filter", type: "filter" },
    ...getLayoutGroupsForType(layerType),
    { id: "jsoneditor", titleKey: "JSON Editor", type: "jsoneditor" },
  ];
}

/** 可在图层编辑器中新增的图层类型。 */
export function getLayerTypes(): string[] {
  return Object.keys(styleSpec.layer.type.values);
}

/** 样式规范里全部过滤器运算符（含 all/any/none）。 */
export function getFilterOperators(): string[] {
  return Object.keys(styleSpec.filter_operator.values);
}