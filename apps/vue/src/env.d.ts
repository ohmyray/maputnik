/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MAPBOX_ACCESS_TOKEN?: string;
  readonly VITE_RENDERER_VERSION?: string;
  readonly VITE_MAPBOXGL_113_URL?: string;
  readonly VITE_MAPBOXGL_113_CSS_URL?: string;
  readonly VITE_MAPBOXGL_113_WEBGL2_URL?: string;
  readonly VITE_MAPBOXGL_113_WEBGL2_CSS_URL?: string;
}

declare module "*.css";