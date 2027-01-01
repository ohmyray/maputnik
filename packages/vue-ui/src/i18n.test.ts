import { describe, expect, it } from "vitest";
import {
  getLanguage,
  locale,
  setLanguage,
  supportedLanguages,
  t,
  zh,
} from "./i18n";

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
});
