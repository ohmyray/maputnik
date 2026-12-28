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

  it("只接受已登记的语言代码", () => {
    expect(setLanguage("en")).toBe(false);
    expect(locale.value).toBe("zh");
    expect(setLanguage("zh")).toBe(true);
    expect(getLanguage()).toBe("zh");
  });
});
