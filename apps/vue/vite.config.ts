import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig, type Plugin } from "vite";

/** 本仓库 apps/vue 相对 workspace 根的路由；本地 fork 构建默认放在 workspace 根同级目录。 */
const WORKSPACE_ROOT = fileURLToPath(new URL("../../../..", import.meta.url));

interface EngineAssetSet {
  name: string;
  prefix: string;
  envVar: string;
  distDir: string;
  assets: Array<{ fileName: string; sourcePath: string; contentType: string }>;
}

/**
 * 本地 Mapbox GL JS 1.13 fork 资源集合：
 * - `mapboxgl1.13`（性能优化 fork）→ engines/mapbox-gl-1.13/*
 * - `mapbox-gl-js`（feat/use-webgl2 fork）→ engines/mapbox-gl-1.13-webgl2/*
 * 均可用环境变量覆盖 dist 目录；dev / preview 通过中间件响应，build 通过 emitFile 写入产物。
 */
function createEngineAssetSets(): EngineAssetSet[] {
  const definitions = [
    {
      name: "Mapbox GL JS 1.13 fork",
      prefix: "engines/mapbox-gl-1.13",
      envVar: "MAPUTNIK_MAPBOXGL_1_13_DIR",
      defaultDir: path.join(WORKSPACE_ROOT, "mapboxgl1.13", "dist"),
    },
    {
      name: "Mapbox GL JS 1.13 WebGL2 fork",
      prefix: "engines/mapbox-gl-1.13-webgl2",
      envVar: "MAPUTNIK_MAPBOXGL_WEBGL2_DIR",
      defaultDir: path.join(WORKSPACE_ROOT, "mapbox-gl-js", "dist"),
    },
  ];
  return definitions.map((definition) => {
    const distDir = process.env[definition.envVar]
      ? path.resolve(process.env[definition.envVar] as string)
      : definition.defaultDir;
    const common = {
      name: definition.name,
      prefix: definition.prefix,
      envVar: definition.envVar,
      distDir,
    };
    return {
      ...common,
      assets: [
        {
          fileName: `${definition.prefix}/mapbox-gl.js`,
          sourcePath: path.join(distDir, "mapbox-gl.js"),
          contentType: "text/javascript; charset=utf-8",
        },
        {
          fileName: `${definition.prefix}/mapbox-gl.css`,
          sourcePath: path.join(distDir, "mapbox-gl.css"),
          contentType: "text/css; charset=utf-8",
        },
      ],
    };
  });
}

function mapboxGl113AssetsPlugin(): Plugin {
  const assetSets = createEngineAssetSets();
  const allAssets = assetSets.flatMap(set => set.assets.map(asset => ({ ...asset, set })));
  const missingMessage = (asset: (typeof allAssets)[number]) =>
    `${asset.set.name} asset not found: ${asset.sourcePath}. Build the local fork or set ${asset.set.envVar} to its dist directory.`;

  const serveAsset = (req: { url?: string; method?: string }, res: any, next: () => void) => {
    const requestPath = (req.url ?? "").split("?")[0];
    const asset = allAssets.find(item => requestPath === `/${item.fileName}` || requestPath === item.fileName);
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
      for (const set of assetSets) {
        if (!fs.existsSync(set.distDir)) {
          this.warn(`${set.name} dist not found at ${set.distDir}; set ${set.envVar} to include its assets in this build.`);
        }
      }
    },
    generateBundle() {
      for (const asset of allAssets) {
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
