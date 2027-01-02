import { Buffer } from "buffer";
import { createApp } from "vue";
import { Context } from "cordis";
import { SpecService, StyleService, assetCatalogPlugin, sourceCatalogPlugin } from "@maputnik/cordis";
import {
  DEFAULT_MAPBOXGL_113_CSS_URL,
  DEFAULT_MAPBOXGL_113_WEBGL2_CSS_URL,
  MapService,
  layerWatcherPlugin,
} from "@maputnik/map";
import {
  LocalStorageStyleStore,
  MAPBOXGL_1_13_ENGINE_ID,
  MAPBOXGL_1_13_WEBGL2_ENGINE_ID,
  getStyleUrlFromAddressbarAndRemoveItIfNeeded,
  loadStyleUrl,
} from "@maputnik/core";
import { UiService, layerEditorPlugin, layerListPlugin, mapControlLocale, vueCordisPlugin } from "@maputnik/vue-ui";
import "maplibre-gl/dist/maplibre-gl.css";
import "mapbox-gl/dist/mapbox-gl.css";
import "ol/ol.css";
import "@maputnik/vue-ui/style.css";
import "./styles.css";
import "./maplibre-init";
import App from "./App.vue";
import { createDemoStyle } from "./demo-style";
import { mapPreviewPlugin } from "./plugins/map-preview";
import { expressionPresetsPlugin } from "./plugins/expression-presets";

// style-spec 的部分浏览器内校验依赖 Node 风格的 Buffer
(window as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;

async function bootstrap() {
  const store = new LocalStorageStyleStore();
  let initialStyle = createDemoStyle();
  const styleUrl = getStyleUrlFromAddressbarAndRemoveItIfNeeded();
  const useStyleUrl = Boolean(styleUrl) && window.confirm(`Load style from URL: ${styleUrl} and discard current changes?`);
  if (useStyleUrl && styleUrl) {
    initialStyle = await loadStyleUrl(styleUrl);
  } else {
    try {
      const latest = await store.getLatestStyle();
      if (latest.layers.length > 0) {
        initialStyle = latest;
      }
    } catch {
      // 恢复失败时回退到演示样式
    }
  }

  // 1. 装配 Cordis 服务与插件
  const ctx = new Context();
  ctx.plugin(SpecService);
  ctx.plugin(StyleService, { initialStyle, store });
  ctx.plugin(sourceCatalogPlugin);
  ctx.plugin(assetCatalogPlugin);
  ctx.plugin(MapService, {
    mapboxAccessToken: import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || undefined,
    rendererVersion: import.meta.env.VITE_RENDERER_VERSION || undefined,
    controlLocale: () => mapControlLocale(),
    mapboxGlEngines: {
      [MAPBOXGL_1_13_ENGINE_ID]: {
        scriptUrl: import.meta.env.VITE_MAPBOXGL_113_URL || undefined,
        cssUrl: import.meta.env.VITE_MAPBOXGL_113_CSS_URL || DEFAULT_MAPBOXGL_113_CSS_URL,
      },
      [MAPBOXGL_1_13_WEBGL2_ENGINE_ID]: {
        scriptUrl: import.meta.env.VITE_MAPBOXGL_113_WEBGL2_URL || undefined,
        cssUrl: import.meta.env.VITE_MAPBOXGL_113_WEBGL2_CSS_URL || DEFAULT_MAPBOXGL_113_WEBGL2_CSS_URL,
      },
    },
  });
  ctx.plugin(UiService);
  ctx.plugin(layerListPlugin);
  ctx.plugin(layerEditorPlugin);
  ctx.plugin(mapPreviewPlugin);
  ctx.plugin(layerWatcherPlugin);
  ctx.plugin(expressionPresetsPlugin);
  await ctx.start();

  // 2. 挂载 Vue 应用，并把 Cordis Context 注入整个组件树
  const app = createApp(App);
  app.use(vueCordisPlugin, ctx);
  app.mount("#app");
}

void bootstrap();