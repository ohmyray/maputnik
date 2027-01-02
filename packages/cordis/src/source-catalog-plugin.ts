import type { Context } from "cordis";
import { fetchSourceCatalog, isPlainObject } from "@maputnik/core";

/**
 * 源目录插件：监听样式变化，在 sources 列表/URL 真正变化时抓取各矢量源的 TileJSON，
 * 把 vector_layers 写入 `ctx.style.setSourceCatalog()`（用于 source-layer 下拉与过滤器字段补全）。
 */
export function sourceCatalogPlugin(ctx: Context): void {
  let currentKey = "";
  let requestSeq = 0;

  const refresh = async () => {
    const style = ctx.style.style;
    const sources = isPlainObject(style.sources) ? style.sources : {};
    const key = JSON.stringify(
      Object.entries(sources).map(([id, source]: [string, any]) => [
        id,
        isPlainObject(source) ? source.type : null,
        isPlainObject(source) ? source.url : null,
      ]),
    );
    if (key === currentKey) return;
    currentKey = key;
    const seq = ++requestSeq;
    const catalog = await fetchSourceCatalog(style);
    // 丢弃过期请求的结果
    if (seq !== requestSeq) return;
    ctx.style.setSourceCatalog(catalog);
  };

  ctx.on("style/changed", () => {
    void refresh();
  });

  void refresh();
}

sourceCatalogPlugin.inject = ["style"];