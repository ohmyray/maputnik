import { describe, expect, it } from "vitest";
import {
  getLanguage,
  locale,
  setLanguage,
  supportedLanguages,
  t,
  zh,
} from "./i18n";
import { mapControlLocale } from "./map-control-locale";
import { mapSettingsTitleKey } from "./map-settings-label";

describe("Vue i18n", () => {
  it("内置与 React 版一致的简体中文语言列表和完整词典键", () => {
    expect(supportedLanguages).toEqual({ zh: "简体中文" });
    expect(getLanguage()).toBe("zh");
    expect(t("Open")).toBe(zh["Open"]);
    expect(t("Map view")).toBe("地图视图");
    expect(t("Add Layer")).toBe("添加图层");
    expect(t("Language")).toBe("语言");
    expect(t("__missing_key__")).toBe("__missing_key__");
  });

  it("支持 {name} 占位符插值并保留缺失参数", () => {
    expect(t("{count} validation errors", { count: 3 })).toBe("3 个校验错误");
    expect(t("Imported {name}", { name: "demo.json" })).toBe("已导入 demo.json");
    expect(t("Map preview")).toBe("地图预览");
    expect(t("{count} validation errors", {})).toBe("{count} 个校验错误");
    expect(t("{{label}} row {{row}} X offset", { label: "值", row: 2 })).toBe("值 第 2 行 X 偏移");
    expect(t("__missing_key__: {x}", { x: 1 })).toBe("__missing_key__: 1");
  });

  it("只接受已登记的语言代码", () => {
    expect(setLanguage("en")).toBe(false);
    expect(locale.value).toBe("zh");
    expect(setLanguage("zh")).toBe(true);
    expect(getLanguage()).toBe("zh");
  });

  it("按渲染器返回地图设置标题词条并本地化", () => {
    expect(mapSettingsTitleKey(undefined)).toBe("Maplibre Settings");
    expect(mapSettingsTitleKey("mapboxgl@1.13")).toBe("Mapbox Settings");
    expect(t(mapSettingsTitleKey("mlgljs"))).toBe("MapLibre 设置");
    expect(t(mapSettingsTitleKey("mapboxgl"))).toBe("Mapbox 设置");
    expect(t(mapSettingsTitleKey("mapboxgl@1.13"))).toBe("Mapbox 设置");
    expect(t(mapSettingsTitleKey("ol"))).toBe("OpenLayers 设置");
    expect(t(".")).toBe("。");
    expect(t("Network request failed: {url}", { url: "https://example.com/tile" }))
      .toBe("网络请求失败：https://example.com/tile");
  });

  it("地图控件与调试覆盖层文案表全部本地化且保留引擎键", () => {
    const map = mapControlLocale();
    expect(Object.keys(map)).toHaveLength(33);
    expect(map["NavigationControl.ZoomIn"]).toBe("放大");
    expect(map["NavigationControl.ZoomOut"]).toBe("缩小");
    expect(map["NavigationControl.ResetBearing"]).toBe("拖动旋转地图，点击重置正北");
    expect(map["AttributionControl.ToggleAttribution"]).toBe("切换版权信息");
    expect(map["Map.Title"]).toBe("地图");
    expect(map["LogoControl.Title"]).toBe("地图标志");
    expect(map["Zoom:"]).toBe("缩放：");
    expect(map["Cursor:"]).toBe("光标：");
    expect(map["Center:"]).toBe("中心：");
    expect(map["Rotation:"]).toBe("旋转：");
    expect(map["Reset rotation"]).toBe("重置旋转");
    for (const [key, value] of Object.entries(map)) {
      expect(value, key).not.toBe(key);
    }
  });
});
