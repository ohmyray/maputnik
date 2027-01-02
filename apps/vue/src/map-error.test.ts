import { describe, expect, it } from "vitest";
import { t } from "@maputnik/vue-ui";
import { formatMapErrorText } from "./map-error";

const URL = "https://example.com/very/long/path/to/tile-server/13/6672/3553.pbf?token=abc";

describe("formatMapErrorText", () => {
  it("把 MapLibre / Mapbox 的网络失败折算为中文并保留 URL", () => {
    expect(formatMapErrorText(`AJAXError: Failed to fetch (0): ${URL}`, t))
      .toBe(`网络请求失败：${URL}`);
    expect(formatMapErrorText("Failed to fetch", t)).toBe("网络请求失败");
    expect(formatMapErrorText(`Failed to fetch ${URL}`, t)).toBe(`网络请求失败：${URL}`);
    expect(formatMapErrorText("  TypeError: Failed to fetch  ", t)).toBe("TypeError: Failed to fetch");
  });

  it("按 HTTP 状态码翻译 AJAXError 并保留状态码与 URL", () => {
    expect(formatMapErrorText(`AJAXError: Not Found (404): ${URL}`, t))
      .toBe(`资源不存在（HTTP 404）：${URL}`);
    expect(formatMapErrorText(`AJAXError: Forbidden (403): ${URL}`, t))
      .toBe(`无权访问资源（HTTP 403）：${URL}`);
    expect(formatMapErrorText(`AJAXError: Unauthorized (401): ${URL}`, t))
      .toBe(`无权访问资源（HTTP 401）：${URL}`);
    expect(formatMapErrorText(`AJAXError: Too Many Requests (429): ${URL}`, t))
      .toBe(`请求过于频繁（HTTP 429）：${URL}`);
    expect(formatMapErrorText(`AJAXError: Internal Server Error (500): ${URL}`, t))
      .toBe(`服务器错误（HTTP 500）：${URL}`);
    expect(formatMapErrorText(`AJAXError: Bad Gateway (502): ${URL}`, t))
      .toBe(`服务器错误（HTTP 502）：${URL}`);
    expect(formatMapErrorText(`AJAXError: Bad Request (400): ${URL}`, t))
      .toBe(`资源加载失败（HTTP 400）：${URL}`);
  });

  it("未知错误与空值保持原样", () => {
    expect(formatMapErrorText("style boom", t)).toBe("style boom");
    expect(formatMapErrorText('layers[1]: source "missing-source" not found', t))
      .toBe('layers[1]: 找不到数据源 "missing-source"');
    expect(formatMapErrorText('layers[1].paint.fill-color: color expected, "notacolor" found', t))
      .toBe('layers[1].paint.fill-color: 无效的颜色值 "notacolor"');
    expect(formatMapErrorText("AJAXError: unexpected", t)).toBe("AJAXError: unexpected");
    expect(formatMapErrorText("", t)).toBe("");
    expect(formatMapErrorText(null, t)).toBe("");
    expect(formatMapErrorText(undefined, t)).toBe("");
  });
});
