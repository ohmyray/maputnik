import { t } from "./i18n";

/**
 * 地图引擎控件、覆盖层与交互提示的本地化文案键：
 * - MapLibre GL JS / Mapbox GL JS 的 `locale` 选项键（NavigationControl、AttributionControl、Map.Title 等）；
 * - Mapbox 滚动缩放 / 触摸平移拦截提示；
 * - Vue 版自定义地图覆盖层（缩放文本、OpenLayers 调试工具箱）。
 */
const MAP_CONTROL_LOCALE_KEYS = [
  "AttributionControl.ToggleAttribution",
  "AttributionControl.MapFeedback",
  "FullscreenControl.Enter",
  "FullscreenControl.Exit",
  "GeolocateControl.FindMyLocation",
  "GeolocateControl.LocationNotAvailable",
  "LogoControl.Title",
  "Map.Title",
  "Marker.Title",
  "NavigationControl.ResetBearing",
  "NavigationControl.ZoomIn",
  "NavigationControl.ZoomOut",
  "Popup.Close",
  "ScaleControl.Feet",
  "ScaleControl.Meters",
  "ScaleControl.Kilometers",
  "ScaleControl.Miles",
  "ScaleControl.NauticalMiles",
  "GlobeControl.Enable",
  "GlobeControl.Disable",
  "TerrainControl.Enable",
  "TerrainControl.Disable",
  "CooperativeGesturesHandler.WindowsHelpText",
  "CooperativeGesturesHandler.MacHelpText",
  "CooperativeGesturesHandler.MobileHelpText",
  "ScrollZoomBlocker.CtrlMessage",
  "ScrollZoomBlocker.CmdMessage",
  "TouchPanBlocker.Message",
  "Zoom:",
  "Cursor:",
  "Center:",
  "Rotation:",
  "Reset rotation",
] as const;

/** 生成传给 MapService `controlLocale` 的地图控件文案表（随当前界面语言求值）。 */
export function mapControlLocale(): Record<string, string> {
  const locale: Record<string, string> = {};
  for (const key of MAP_CONTROL_LOCALE_KEYS) locale[key] = t(key);
  return locale;
}
