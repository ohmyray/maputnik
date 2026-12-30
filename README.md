<img width="200" alt="Maputnik logo" src="https://cdn.jsdelivr.net/gh/maputnik/design/logos/logo-color.png" />

# Maputnik
[![GitHub CI status](https://github.com/maplibre/maputnik/workflows/ci/badge.svg)][github-action-ci]
[![License](https://img.shields.io/badge/license-MIT-blue.svg)][license]

[github-action-ci]: https://github.com/maplibre/maputnik/actions?query=workflow%3Aci
[license]:          https://tldrlegal.com/license/mit-license

A free and open visual editor for the [MapLibre GL styles](https://maplibre.org/maplibre-style-spec/)
targeted at developers and map designers.


## Usage

- :link: Design your maps online at **<https://www.maplibre.org/maputnik/>** (all in local storage)
- :link: Use the [Maputnik CLI](https://github.com/maplibre/maputnik/wiki/Maputnik-CLI) for local style development
- In a Docker, run this command and browse to http://localhost:8888, Ctrl+C to stop the server.

```bash
docker run -it --rm -p 8888:8000 ghcr.io/maplibre/maputnik:main
```

To see the CLI options (for example file watching or style serving) run:
```bash
docker run -it --rm -p 8888:8000 ghcr.io/maplibre/maputnik:main --help
```
You might need to mount a volume (`-v`) to be able to use these options.

## Documentation

The documentation can be found in the [Wiki](https://github.com/maplibre/maputnik/wiki). You are welcome to collaborate!

- :link: **Study the [Maputnik Wiki](https://github.com/maplibre/maputnik/wiki)**
- :video_camera: Design a map from Scratch https://youtu.be/XoDh0gEnBQo

[![Design Map from Scratch](https://j.gifs.com/g5XMgl.gif)](https://youtu.be/XoDh0gEnBQo)

## Develop

Maputnik is written in typescript and is using [React](https://github.com/facebook/react) and [MapLibre GL JS](https://maplibre.org/projects/maplibre-gl-js/).

We ensure building and developing Maputnik works with the [current active LTS Node.js version and above](https://github.com/nodejs/Release#release-schedule).

Check out our [Internationalization guide](./src/locales/README.md) for UI text related changes.

### Getting Involved
Join the #maplibre or #maputnik slack channel at OSMUS: get an invite at https://slack.openstreetmap.us/ Read the the below guide in order to get familiar with how we do things around here.

Install the deps, start the dev server and open the web browser on `http://localhost:8888/`.

```bash
# install dependencies
npm install
# start dev server
npm run start
```

If you want Maputnik to be accessible externally use the [`--host` option](https://vitejs.dev/config/server-options.html#server-host):

```bash
# start externally accessible dev server
npm run start -- --host 0.0.0.0
```

The build process will watch for changes to the filesystem, rebuild and autoreload the editor.

```
npm run build
```

Lint the JavaScript code.

```
# run linter
npm run lint
npm run lint-css
npm run sort-styles
```

### Vue + Cordis workspace (experimental)

Next to the React editor, the repository contains an experimental Vue 3 rewrite structured as an npm workspace:

- `packages/core` (`@maputnik/core`): framework-agnostic logic extracted from the React editor (style/layer/filter/field-function operations, validation, expression linting, revisions, sources and PMTiles/TileJSON catalog fields, sprite/glyph metadata, root style settings/global state/export HTML, public style & tileset catalogs, store).
- `packages/cordis` (`@maputnik/cordis`): Cordis services (`ctx.style` / `ctx.spec`) with root style properties, source management, global state variables, filter property names, sprite catalog, `sourceCatalogPlugin`, `layerWatcherPlugin` (merges runtime-detected vector layers/fields from `ctx.map` into `sourceCatalog`) and `assetCatalogPlugin` (fonts/sprites metadata).
- `packages/map` (`@maputnik/map`): Cordis map service (`ctx.map`) wrapping MapLibre GL, Mapbox GL JS and the experimental OpenLayers renderer (`ol-mapbox-style`): preview style sync, PMTiles sources on every renderer/engine (MapLibre native `pmtiles://` protocol; Mapbox GL JS v3 raw `.pmtiles` via its built-in provider; Mapbox GL JS 1.13 / 1.13-webgl2 local forks through a `Style` sourceType wrapper that reads archives on the main thread and feeds worker tiles; OpenLayers via `ol-mapbox-style` `transformRequest`), renderer switching via `metadata["maputnik:renderer"]` (`mlgljs` / `mapboxgl` / `ol`) plus engine-version selection via `metadata["maputnik:renderer_version"]` (Mapbox GL JS `3` npm, `1.13` local optimized fork and `1.13-webgl2` local WebGL2 fork, including `mapboxgl@1.13` / `mapboxgl@1.13-webgl2` inline suffixes), inspect mode with layer highlighting, camera/control commands (navigation control, flyTo/fitBounds), debug options (maxZoom/tile boundaries/collision boxes/overdraw plus OpenLayers `debugToolbox`), Mapbox access-token handling with graceful missing-token guidance, geocoding search (Nominatim or injectable provider), feature queries/projection and `map/*` interaction events, so panels and plugins never touch a map instance directly.
- `packages/vue-ui` (`@maputnik/vue-ui`): Vue 3 components (expression editor, property groups, function panels, filter editor, layer list with groups/drag reorder/inline actions, layer editor, font list & sprite picker, JSON code editor) plus all editor modals (Open/gallery, Export/HTML, Sources/source type editor, Style Settings, Add Layer, Global State, Shortcuts, Maplibre Settings, Code Editor), the `ctx.ui` extension registry and Cordis panel plugins.
- `apps/vue` (`@maputnik/vue-app`): runnable editor with MapLibre / Mapbox GL / OpenLayers preview (search, layer/feature popups, inspect badge, custom zoom readout + navigation controls; Mapbox GL JS v3 requires an access token while the selectable Mapbox GL JS 1.13 forks run offline without one; Vite serves/emits the local fork assets as `engines/mapbox-gl-1.13/*` and `engines/mapbox-gl-1.13-webgl2/*`), resizable three-column layout (default 200 / 370px list + editor, persisted widths, pointer/keyboard/double-click handles matching React `AppLayout`), full toolbar (brand logo + version, React-compatible `nav:*` controls, responsive `nav:menu` overflow, language/view selectors, keyboard skip links) and modal wiring, localized modal titles and React-style message panel, keyboard shortcuts, map view modes (inspect + color accessibility filters), `?style=` URL loading, multi-modal + style-hash URL state sync, File System Access handle reuse, and undo/redo diff infos; inputs and modals mirror the React editor (short-enum radios, fixed/dynamic arrays, variable anchor offsets, URL validation, autocomplete sources, range+number zoom fields, PMTiles / Feature ID / line-metrics source editing (PMTiles URLs are recognized in both `pmtiles://` protocol and raw `.pmtiles` form), Mapbox access token field, OpenLayers debug toolbox).

```bash
npm run vue:dev            # start the Vue editor at http://localhost:8890/
npm run vue:build          # type-check + production build
npm run test-workspace     # unit + component tests of all workspace packages
npm run typecheck-workspace
```


To preview a style with the Mapbox GL JS renderer, select `Mapbox GL JS` under Style Settings (`metadata["maputnik:renderer"] = "mapboxgl"`) and enter a Mapbox access token there (`maputnik:mapbox_access_token`), or provide a fallback token through `VITE_MAPBOX_ACCESS_TOKEN` when starting the Vue app. Without a token the editor shows a localized hint instead of creating an empty Mapbox map, and mounts automatically once a token is entered or the renderer is switched back.

Under Style Settings, the Mapbox GL JS renderer also exposes a **Renderer version** select stored in `metadata["maputnik:renderer_version"]`:

- `3` (default): npm Mapbox GL JS 3.37.1; requires an access token.
- `1.13`: local Mapbox GL JS 1.13.3 optimized fork (`mapboxgl1.13`, `dist/mapbox-gl.js`); loads the UMD build without an access token. Legacy metadata forms such as `mapboxgl@1.13`, `mapboxgl-1.13`, or version values `1.13.2` / `1.13.3` normalize to this engine.
- `1.13-webgl2`: local Mapbox GL JS 1.13.3 WebGL2 fork (`mapbox-gl-js` branch `feat/use-webgl2`, `dist/mapbox-gl.js`); also requires no access token and initializes `new mapboxgl.Map({ ..., useWebGL2: true })`, falling back to WebGL1 inside the fork when WebGL2 is unavailable. Aliases include `1.13.3-webgl2`, `webgl2`, and `mapboxgl@1.13-webgl2`.

The Vite config serves and emits both forks' `dist/mapbox-gl.js` and `dist/mapbox-gl.css` as `engines/mapbox-gl-1.13/*` and `engines/mapbox-gl-1.13-webgl2/*` in dev, preview, and production builds. It reads the sibling `mapboxgl1.13/dist` and `mapbox-gl-js/dist` directories by default (override with `MAPUTNIK_MAPBOXGL_1_13_DIR` / `MAPUTNIK_MAPBOXGL_WEBGL2_DIR`); missing directories produce build warnings and per-asset 500 responses instead of breaking the other engine. Rebuild the corresponding fork before building the Vue app if its implementation changed. The app passes `VITE_RENDERER_VERSION` (fallback version for Mapbox GL JS styles that omit `maputnik:renderer_version`, e.g. `1.13-webgl2`), `VITE_MAPBOXGL_113_URL` / `VITE_MAPBOXGL_113_CSS_URL`, and `VITE_MAPBOXGL_113_WEBGL2_URL` / `VITE_MAPBOXGL_113_WEBGL2_CSS_URL` as MapService defaults/overrides (`mapboxGlEngines` also accepts per-engine `loader`, `scriptUrl`, `cssUrl`, and `mapOptions`), and only attaches the stylesheet matching the active fork engine.

```bash
VITE_MAPBOX_ACCESS_TOKEN=pk... npm run vue:dev
VITE_RENDERER_VERSION=1.13-webgl2 npm run vue:dev   # mapboxgl styles without a version pick the WebGL2 fork
```
### Vue + Cordis documentation site

The Vue + Cordis rewrite documentation is built with [`@israyyo/batfish`](https://www.npmjs.com/package/@israyyo/batfish) in the standalone `docs-site/` package (it has its own `package-lock.json` and React 18 tree because Batfish 2.4.10 only declares React 15–18 peers while the root React editor uses React 19). It covers the design documents, usage guide, package API reference and maintenance guides (including the extension development guide at `/maintenance/extending/`):

```bash
npm run docs:dev            # generate search index + start Batfish at http://localhost:8895/
npm run docs:build          # build static site into docs-site/dist/
npm run docs:serve          # preview the built docs-site/dist/ at http://localhost:8895/
npm run docs:typecheck      # tsc --noEmit for docs-site
npm run docs:check          # validate navigation, Markdown front matter, links, portability, API exports, search metadata and cross-platform scripts
npm run docs:smoke          # run Playwright browser smoke checks against a running docs:serve (nav routes, search anchors, theme, mobile, 404)
```

`docs-site/` is intentionally not part of the root npm workspaces. Run `npm ci --prefix docs-site` once from the repository root (or `cd docs-site && npm ci`) before using the docs scripts. All docs scripts are Node-based and work on Windows, macOS and Linux: `docs:smoke` discovers `chrome-headless-shell.exe` / `chrome.exe` under `%LOCALAPPDATA%\ms-playwright` on Windows and uses `Ctrl+K` there (window title shows the platform shortcut), while path checks normalize Windows separators and CRLF line endings. See `docs-site/src/pages/maintenance/docs-site.md` (built at `/maintenance/docs-site/`) for the page structure, navigation/search-index sync rules, Windows notes and Batfish 2.4.10 details.

See [`packages/README.md`](./packages/README.md) for the architecture, extension points and testing guide.

## Tests

### End-to-end tests

For E2E testing we use [Playwright](https://playwright.dev/). The tests live in the [`e2e`](/e2e) directory and drive the app through the `MaputnikDriver` page object.

The first time you run the tests, install the browser:

```
npx playwright install chromium
```

Playwright automatically starts the dev server (`npm run start`) for you, so you can just run:

```
npm run test
```

Some useful options:

```
# see the tests run in a headed browser
npm run test -- --headed

# run a single spec / filter by title
npm run test -- e2e/map.spec.ts
npm run test -- -g "zoom level"

# open the interactive UI mode
npx playwright test --ui
```

Running the E2E tests also produces a code-coverage report in `coverage/` (collected via istanbul instrumentation of the dev server).

### Unit & component tests

Unit tests and component tests run with [Vitest](https://vitest.dev/); component tests (`*.browser.test.tsx`) use Vitest's browser mode with the Playwright provider.

```
npm run test-unit
```

## Release process

1. Review [`CHANGELOG.md`](/CHANGELOG.md)
   - Double-check that all changes included in the release are appropriately documented.
   - To-be-released changes should be under the "main" header.
   - Commit any final changes to the changelog.
2. Run [Create bump version PR](https://github.com/maplibre/maputnik/actions/workflows/create-bump-version-pr.yml) by manual workflow dispatch and set the version number in the input. This will create a PR that changes the changelog and `package.json` file to review and merge.
3. Once merged, an automatic process will kick in and creates a GitHub release and uploads release assets.


## Sponsors

Thanks to the supporters of the **[Kickstarter campaign](https://www.kickstarter.com/projects/174808720/maputnik-visual-map-editor-for-mapbox-gl)**. This project would not be possible without these commercial and individual sponsors.
You can see this file's history for previous sponsors of the original Maputnik repo.
Read more about the MapLibre Sponsorship Program at https://maplibre.org/sponsors/.

## License

Maputnik is [licensed under MIT](LICENSE) and is Copyright (c) Lukas Martinelli and Maplibre contributors.
As contributor please take extra care of not violating any Mapbox trademarks. Do not get inspired by other map studios and make your own decisions for a good style editor.
