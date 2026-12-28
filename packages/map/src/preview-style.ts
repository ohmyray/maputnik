import type { StyleSpecificationWithId } from "@maputnik/core";
import { cloneJson } from "@maputnik/core";

export const DEFAULT_MAP_CENTER: [number, number] = [113.3, 23.127];
export const DEFAULT_MAP_ZOOM = 12;
export const PREVIEW_BACKGROUND_LAYER_ID = "__preview-background";

/**
 * 生成交给地图渲染的预览样式：在用户样式副本上补齐「空图层时的背景层」，
 * 不修改 StyleService 持有的原始样式对象。
 */
export function buildPreviewStyle(
  style: StyleSpecificationWithId,
  backgroundColor = "#eef2f6",
): StyleSpecificationWithId {
  const preview = cloneJson(style) as any;
  if (!Array.isArray(preview.layers) || preview.layers.length === 0) {
    preview.layers = [
      {
        id: PREVIEW_BACKGROUND_LAYER_ID,
        type: "background",
        paint: { "background-color": backgroundColor },
      },
    ];
  }
  return preview as StyleSpecificationWithId;
}