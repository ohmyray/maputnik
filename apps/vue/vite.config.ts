import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";

const MAPBOXGL_113_ASSET_PREFIX = "engines/mapbox-gl-1.13";
/** 默认读取与本仓库同级（workspace 根）的 mapboxgl1.13 fork 构建产物；可用 MAPUTNIK_MAPBOXGL_1_13_DIR 覆盖。 */
const DEFAULT_MAPBOXGL_113_DIST = fileURLToPath(new URL("../../../../mapboxgl1.13/dist", import.meta.url));

interface EngineAsset {
  fileName: string;
  sourcePath: string;
  contentType: string;
}

/**
 * 把本地 Mapbox GL JS 1.13 fork 构建产物（dist/mapbox-gl.js、mapbox-gl.css）作为静态资源提供：
 * - dev / preview 通过中间件响应 `engines/mapbox-gl-1.13/*`；
 * - build 通过 emitFile 写入产物目录（相对 base "./" 仍按相对地址加载）。
 */
function mapboxGl113AssetsPlugin(): Plugin {
  const distDir = process.env.MAPUTNIK_MAPBOXGL_1_13_DIR
    ? path.resolve(process.env.MAPUTNIK_MAPBOXGL_1_13_DIR)
    : DEFAULT_MAPBOXGL_113_DIST;
  const assets: EngineAsset[] = [
    {
      fileName: `${MAPBOXGL_113_ASSET_PREFIX}/mapbox-gl.js`,
      sourcePath: path.join(distDir, "mapbox-gl.js"),
      contentType: "text/javascript; charset=utf-8",
    },
    {
      fileName: `${MAPBOXGL_113_ASSET_PREFIX}/mapbox-gl.css`,
      sourcePath: path.join(distDir, "mapbox-gl.css"),
      contentType: "text/css; charset=utf-8",
    },
  ];
  const missingMessage = (asset: EngineAsset) =>
    `Mapbox GL JS 1.13 fork asset not found: ${asset.sourcePath}. Build the sibling mapboxgl1.13 repository or set MAPUTNIK_MAPBOXGL_1_13_DIR to its dist directory.`;

  const serveAsset = (req: { url?: string; method?: string }, res: any, next: () => void) => {
    const requestPath = (req.url ?? "").split("?")[0];
    const asset = assets.find(item => requestPath === `/${item.fileName}` || requestPath === item.fileName);
    if (!asset) return next();
    if (!fs.existsSync(asset.sourcePath)) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(missingMessage(asset));
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", asset.contentType);
    res.setHeader("Cache-Control", "no-cache");
    res.end(req.method === "HEAD" ? undefined : fs.readFileSync(asset.sourcePath));
  };

  return {
    name: "maputnik-mapboxgl-113-assets",
    configureServer(server) {
      server.middlewares.use(serveAsset);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveAsset);
    },
    buildStart() {
      if (!fs.existsSync(distDir)) {
        this.warn(`Mapbox GL JS 1.13 fork dist not found at ${distDir}; the 1.13 engine asset will be omitted from this build.`);
      }
    },
    generateBundle() {
      for (const asset of assets) {
        if (!fs.existsSync(asset.sourcePath)) {
          this.warn(missingMessage(asset));
          continue;
        }
        this.emitFile({
          type: "asset",
          fileName: asset.fileName,
          source: fs.readFileSync(asset.sourcePath),
        });
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [vue(), mapboxGl113AssetsPlugin()],
  server: {
    port: 8890,
  },
  build: {
    sourcemap: true,
  },
  optimizeDeps: {
    exclude: ["maplibre-gl/dist/maplibre-gl-worker.mjs"],
  },
});
