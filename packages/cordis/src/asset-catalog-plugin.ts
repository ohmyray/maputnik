import type { Context } from "cordis";
import {
  downloadGlyphsMetadata,
  downloadSpriteMetadata,
  getAccessToken,
} from "@maputnik/core";

export interface AssetCatalogConfig {
  /** 可注入的 fetch（测试用）；默认使用全局 fetch */
  fetchImpl?: typeof fetch;
  /** 相对 URL 的基准地址（测试或 SSR 用） */
  baseUri?: string;
}

/**
 * 字体/精灵目录插件：监听样式变化，当 glyphs / sprite 变化时抓取字体列表与精灵 metadata，
 * 写入 `ctx.spec`（供 text-font、icon-image、*-pattern 等属性枚举与精灵预览使用）。
 */
export function assetCatalogPlugin(ctx: Context, config: AssetCatalogConfig = {}): void {
  let glyphsKey = "";
  let spriteKey = "";
  let glyphsRequest = 0;
  let spriteRequest = 0;

  const fetchImpl = (url: RequestInfo | URL, init?: RequestInit) => {
    return (config.fetchImpl ?? fetch)(url, init);
  };

  const refreshGlyphs = async (urlTemplate: unknown) => {
    const key = typeof urlTemplate === "string" && urlTemplate
      ? (getAccessToken("openmaptiles", ctx.style.style, { allowFallback: true })
        ? urlTemplate.replace("{key}", getAccessToken("openmaptiles", ctx.style.style, { allowFallback: true })!)
        : urlTemplate)
      : "";
    if (key === glyphsKey) return;
    glyphsKey = key;
    const request = ++glyphsRequest;
    if (!key) {
      ctx.spec.setFonts([]);
      return;
    }
    const fonts = await downloadGlyphsMetadata(key, fetchImpl as typeof fetch, config.baseUri);
    if (request !== glyphsRequest) return;
    ctx.spec.setFonts(fonts);
  };

  const refreshSprites = async (sprite: unknown) => {
    const key = JSON.stringify(sprite ?? null);
    if (key === spriteKey) return;
    spriteKey = key;
    const request = ++spriteRequest;
    // 与 React 版一致：样式变化后先清空目录，避免展示上一份样式的旧精灵
    ctx.spec.setSpriteCatalog([]);
    const entries = await downloadSpriteMetadata(sprite, fetchImpl as typeof fetch, config.baseUri);
    if (request !== spriteRequest) return;
    ctx.spec.setSpriteCatalog(entries);
  };

  const refresh = () => {
    const style = ctx.style.style;
    void refreshGlyphs(style.glyphs);
    void refreshSprites(style.sprite);
  };

  ctx.on("style/changed", refresh);
  refresh();
}

assetCatalogPlugin.inject = ["style", "spec"];