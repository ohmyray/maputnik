import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// 与 React 版 src/libs/maplibre-init.ts 一致：显式打包并注册 MapLibre worker，
// 否则生产构建下 Worker 会因为相对路径解析失败而无法加载。
setWorkerUrl(workerUrl);