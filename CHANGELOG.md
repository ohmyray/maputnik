## main

### ✨ Features and improvements
- Harden documentation portability and public API coverage: remove machine-specific paths, personal host references and internal environment IDs from `getting-started.md`, `maintenance/development.md`, `maintenance/release.md` and `maintenance/troubleshooting.md` (use relative repo-root commands and generic cross-platform guidance), and extend `docs-site/scripts/check-docs.mjs` to reject POSIX/Windows home-directory paths, workspace absolute paths and `client:...` / `DESKTOP-...` environment IDs before build; export `MapSearchProvider` from `@maputnik/map` and fill missing public types in the API reference (`GlMap`, `StyleSource`, `PropertyGroupName`, `LayerEditorGroupType` / `LayerEditorGroupDef`, `OnStyleChangedOpts`); update release verification commands to the root `docs:check` / `docs:typecheck` / `docs:build` flow and refresh maintenance docs
- Expand the Batfish documentation site with a sixth maintenance guide, `maintenance/extending.md` (“扩展开发指南”), covering every extension point (core pure logic, Cordis event/service plugins, panels, layer-editor groups, expression presets, toolbar registry and new map engines) with copy-ready TypeScript/Vue examples, payload tables for `style/*` and `map/*` events, plugin `ctx.effect` cleanup and testing snippets; fixes the second-pass accuracy gaps in `design/testing.md` and `maintenance/testing.md` (real `createTestContext(initialStyle?)` signature, grouped component test files such as `InputControls.test.ts` / `FieldInputs.test.ts` / `modals/modals.test.ts`, complete `vue-app` test list, `vite preview -- --port 8890` command, `docs:check` in the verification flow) and `design/ui-layer.md` (real panel titles, function panels without delete action, grouped tests and toolbar registry caveat); wires the new page into `navigation.ts`, `generate-search-index.mjs`, the home page feature/reading-path links and `docs-site.md`; docs check reports 24 Markdown pages / 24 nav entries / 24 search metadata / 81 internal links and headless Chromium production checks pass 116 checks with 0 issues
- Audit and correct the Batfish docs site against the actual source: `@maputnik/core` API reference now documents the real validation (`validateUrl` protocol checks and `validateStyle` / `buildDirtyStyle` signatures), `RevisionStore`, field-function, filter, source-catalog/editing, storage, URL loading and global-state helpers; `@maputnik/cordis` drops incorrect exception claims and documents real `load`/`updateStyle` order, source overwrite behavior, catalog merge/dedupe and plugin injection; `@maputnik/map` adds inspect helpers, `ZoomControlEngine`/`ZoomControl` signature (`maplibregl`), `parseNominatimResults(json, fallbackName)`, search error and query behavior; `@maputnik/vue-ui` documents actual component props/emits (no modal `open` prop), test utilities and 341 i18n keys; `@maputnik/vue-app` fills `calculateVisibleToolbarCount` / `normalizeSidebarWidths` signatures and `MapPreview`/shortcut details; global state docs now point to root `state` instead of `metadata["maputnik:global_state"]`; DOM contract fixes remove nonexistent keys, fix `modal:settings.center`/`modal:export.email`/`zoom-stop-add`/`data-stop-add`, clarify public gallery vs public source keys, and add sidebar resize/skip-target keys; fixes design docs on `changeProperty(layer, group, property, value)`, search errors, startup fallback and map-panel; adds zero-dependency `docs:check` / `docs-site/scripts/check-docs.mjs` (validates navigation, page coverage, front matter/H1, code fences, internal links and search-index metadata) wired into `docs:dev` and `docs:build`
- Add a Batfish documentation site for the Vue 3 + Cordis rewrite under `docs-site/`: built with `@israyyo/batfish@2.4.10` as a standalone package (own lockfile and React 18 tree, not in root workspaces), with five navigation groups and 24 Chinese Markdown pages covering overview/getting-started, usage guide, design documents (architecture, Cordis service layer, map service layer, UI plugins, dataflow, testing/React parity), API reference (`core`, `cordis`, `map`, `vue-ui`, `vue-app`, DOM `data-wd-key` contracts) and maintenance guides (development, extension development, testing/browser regression, commit/push/release, docs-site maintenance, troubleshooting); adds custom `DocsLayout` (sidebar, mobile drawer, breadcrumb, right-hand TOC with scroll highlighting, code-block copy buttons, prev/next links, GitHub edit links), light/dark theme toggle with localStorage persistence, `⌘K`/`Ctrl+K` site search backed by a generated `search-index.json` (`scripts/generate-search-index.mjs` validates navigation/page coverage), heading anchors and external-link attributes via a rehype plugin, home and 404 pages; root scripts `docs:dev` / `docs:build` / `docs:serve` / `docs:typecheck` forward to `docs-site`; works around Batfish 2.4.10 dev-mode incompatibilities with `@rspack/core@2.3.7` (Rspack-compatible dev HTML template synced by `postinstall`/`dev`, pinned `cheerio@1.0.0-rc.12`, CommonJS `batfish.config.cjs`, `.js` page entries); documentation typecheck/build, headless Chromium checks on the production build (home, theme persistence, search keyboard flow, all 23 doc routes, sidebar/TOC/edit links/anchors/tables/copy button, 404, mobile sidebar and overflow, console errors) and Batfish dev-server smoke checks pass

### 🐞 Bug fixes
- Align Vue + Cordis layer switching and modal validation behavior with the React editor: `StyleService` now tracks `selectionRevision` (incremented only by an explicit `selectLayer` change, exposed through `useStyleState`) so `LayerEditor` resets its collapsed groups when the user switches layers while moving or renaming the selected layer keeps the current collapse state, matching React's `key={selectedLayerOriginalId}`; `ModalAddLayer` now shows validation errors in a top-of-body `.mut-modal-error.maputnik-modal-error` alert banner with a close button (cleared when the ID changes) instead of under the ID field; `ModalOpen` disables the load button when the URL is empty (Enter still reports the empty-URL error) and modal error alerts carry the React `maputnik-modal-error` class; component/Cordis tests plus headless Chromium checks (14 new selection/modal checks and the existing function/filter/URL/modal/layer-editor regression suites) pass
- Align Vue + Cordis function panel `data-wd-key` wrapper hierarchy with React: `function-type`, `function-base`, `function-property` and `function-default` now live on the outer `.mut-function__row` blocks (matching React `Block` wrappers) instead of directly on the select/input/`SpecValueInput`, and removing key fallthrough restores the nested `spec-field:base` / `spec-field-input:base` and `spec-field:<field>` / `spec-field-input:<field>` hooks expected by React tests; `ZoomFunctionPanel` also exposes the React function-type select tooltip; component tests assert the wrapper/nested-key structure and headless Chromium checks verify both zoom and data function DOM nesting plus the full filter/function control flow (52 controls, 58 checks, 12 DOM-key checks, 0 issues)
- Align Vue + Cordis URL inputs and the layer options menu with React: `UrlInput` now keeps a local draft, validates protocol/CORS warnings while typing and emits an `input` event for live listeners, and only commits `update:modelValue` on blur or Enter (matching React `InputString`), so the Open Style URL field can be submitted with Enter without blurring first while settings/source URL fields still commit on blur/Enter; `LayerEditorMenu` now highlights the last enabled action when ArrowUp opens a closed menu; added component tests for `UrlInput` and a new `LayerEditorMenu` suite, plus headless Chromium checks for live validation, Enter-to-open, and menu keyboard navigation
- Align Vue + Cordis field documentation buttons and layer-list interaction/accessibility with React: every `FieldBlock` doc toggle now exposes `data-wd-key="field-doc-button-<label>"` and switches its `aria-label` between `open property documentation` / `close property documentation` (alongside `aria-expanded`); `LayerList` adds the `role="navigation"` / localized `aria-label` container (including the empty state), stable `layers-list-<id>-<occurrence>` row ids, natural-order `aria-controls` on group toggles, row `title` on the name button, and React-style whole-row click selection for clicks on the drag handle or row background while keeping copy/delete actions from bubbling; component tests plus headless Chromium regression (46 layer-editor/list checks) cover the new hooks and behavior
- Align remaining Vue + Cordis `data-wd-key` wrapper/input placement with React: layer editor basic fields now use `layer-editor.layer-id` / `layer-editor.layer-id.input`, `layer-editor.layer-type` / `layer-editor.layer-type.select`, `layer-editor.layer-source` and `layer-source-layer` on the field blocks (with no duplicate key on the inner combobox inputs) and the editor root exposes `role="main"` + localized `aria-label`; Style Settings moves `modal:settings.sprite` and `modal:settings.font-faces` onto their field blocks, and Vector source Feature ID mapping moves `source-promote-id-mapping` onto its field block wrapping `json-editor`; component tests verify the exact block/input nesting, and headless Chromium regressions cover 36 layer-editor field checks plus updated modal/source selectors
- Align the Vue + Cordis layer editor, layer list, Add Layer modal and global-state documentation with React: `LayerEditor` now uses a React-style "Layer options" listbox menu (`skip-target-layer-editor` trigger with `aria-haspopup`/`aria-expanded`/`aria-activedescendant`, `menu-delete-layer` / `menu-duplicate-layer` / `menu-hide-layer` / `menu-move-layer-up` / `menu-move-layer-down` items, disabled boundary items, Arrow/Home/End/Enter/Space/Escape/Tab/outside-click behavior) instead of separate header buttons, and editor group headers expose `layer-editor-group:<title>`; layer list rows/actions and groups use React-compatible `layer-list-item:<id>`, `:name`, `:copy`, `:delete`, `:toggle-visibility` and `layer-list-group:<prefix>-<startIndex>` keys; `ModalAddLayer` reorders ID/Type fields, renders layer type labels in startCase, and replaces source/source-layer `<select>`s with filtered `AutocompleteInput` comboboxes (free text allowed) with React-compatible `add-layer.layer-id[.input]`, `add-layer.layer-type[.select]`, `add-layer.layer-source-block` and `layer-source-layer` keys plus field docs; the new `SpecDoc` renderer adds inline Markdown links/code/bold, enum value docs, SDK support tables and learn-more links to field docs and to the `ModalGlobalState` empty state (`latest.$root.state` doc + sdk-support table); component tests cover menu keyboard/disabled/outside behavior, list/modal keys, combobox filtering/free input and SpecDoc/global-state docs, and headless Chromium regression covers 58 checks across the menu, modal, docs and selectors
- Align the remaining Vue + Cordis field interactions with React: `AutocompleteInput` is now a filtered combobox (typing filters case-insensitively, commits live, ArrowUp/Down moves the highlight, Enter selects, Escape/Tab/outside click closes, and the menu flips above when space is tight), used by layer source/source-layer autocomplete, filter property hints and `FontListInput`; `NumberInput` adds the React `allowRange` / `rangeStep` mode with range slider snapping, fixed keyboard step increments and min/max clamping, now used by layer min/max zoom and function stop zoom/input fields; all remaining native number inputs in Style Settings (including center and light position `ArrayInput`s), Source Type editor (min/max zoom, tile size, image/video coordinates) and Debug max zoom use `NumberInput` with draft editing and spec defaults; `ArrayInput` preserves in-progress slots after emitting an incomplete `undefined`; component tests and headless Chromium regressions cover the combobox, range inputs, modal/source/function fields and coordinate edits
- Align Vue + Cordis field controls with the React editor's interaction detail: number inputs (opacity, function stop offsets, padding arrays, variable anchor offsets, min/max zoom) keep in-progress drafts such as `"0."` or out-of-range text while typing, commit only valid values and normalize or restore on blur; boolean fields without an explicit value show their spec default (for example `fill-antialias` stays checked) and spec fields expose React-compatible `spec-field:` / `spec-field-input:` `data-wd-key` hooks; `ColorInput` opens a color-picker panel with saturation/value/hue/alpha controls, RGBA/hex channel fields, outside-click dismissal plus viewport clamping and RTL placement; `SpritePicker` supports keyboard navigation, viewport-flipping menus and DPR-aware 36px previews; and the Open dialog remembers the last style URL until a local file replaces it. Unit/component tests and headless Chromium regressions cover each change
- Fix issues found during deep browser interaction testing of the Vue + Cordis editor: layer group expansion state is now preserved when duplicating/inserting layers shifts group index keys (`LayerList` initializes the previous-layers snapshot instead of skipping the first transition); in inspect mode clicking a feature now pins the property popup so hovering/moving to the close button no longer drags it away (mirrors `blockHoverPopupOnClick`), and closing / switching view clears the pin; submitting an empty map search now clears stale results/empty-state messages instead of returning early; unit tests cover all three fixes, and browser regressions pass with 0 issues across layer/editor/validation/URL/layout/map popup/search/engine-switch scenarios
- Fix issues found while testing every Vue + Cordis editor control and dropdown in the browser: Mapbox GL JS v3 style loads no longer throw on the style-spec v8 `projection.type` root property (the Vue map service rewrites it to the installed Mapbox `projection.name` form, omits projection for unsupported types and the 1.13 fork engines, without mutating the shared style); the Add Layer modal now lists only layer types supported by the bundled style spec (drops `sky`), still requires a source for every non-background type, and shows `source-layer` only for source-backed types; the visual filter editor keeps legacy `has` / `!has` filters instead of jumping to the expression editor; and switching source types in the Sources modal now inherits only same-category fields (URL, tiles/zoom/scheme, cluster) so new sources no longer contain both `url` and `tiles` or stale zoom/tileSize keys (which also made PMTiles cards fall back to the Tile URL editor); unit/component tests cover each fix, plus `ModalAddLayer` source validation
- Keep source catalog metadata (`layers` / `fields` / `catalogLoaded`) out of the saved style when editing an existing vector or PMTiles source in the Vue editor: `ModalSources` now passes the raw style source to `SourceTypeEditor` instead of the merged source catalog entry, so changing min/max zoom no longer pollutes the exported style
- Jump the mounted map viewport when `center`/`zoom` are changed in Style Settings for a still-empty style (no sources or layers) in the Vue editor, matching the React editor's `mapView._from = "app"` behavior so the URL hash and reloaded map stay at the configured location; non-empty styles and the inspect mode keep their viewport unchanged

### ✨ Features and improvements
- Fix layer paint properties (such as `fill-color` and `background-color`) being written into `layout` when editing a newly added layer that has no `paint` block in the Vue + Cordis editor: `getPropertyValue` now determines paint/layout from the style spec by layer type, so UI-authored styles pass validation and render with the selected colors
- Add PMTiles source support across every renderer and engine version in the Vue + Cordis editor: `@maputnik/core` recognizes both `pmtiles://` URLs and raw `.pmtiles` URLs in source editing and source catalog loading; `ctx.map` normalizes PMTiles sources per engine (MapLibre native `addProtocol("pmtiles")`, Mapbox GL JS v3 raw `.pmtiles` URLs through its built-in tile provider, OpenLayers via `ol-mapbox-style` `transformRequest` synthetic responses), and adds a Mapbox GL JS 1.13 / 1.13-webgl2 sourceType wrapper that reads PMTiles archives on the main thread and feeds MVT bytes to the worker via preloaded `params.data` plus a Blob URL fallback; unit/component/browser coverage on MapLibre, Mapbox GL JS v3, Mapbox GL JS 1.13, Mapbox GL JS 1.13 WebGL2 and OpenLayers
- Align runtime vector layer detection with the React editor's `LayerWatcher` in the Vue + Cordis editor: `@maputnik/map` listens to GL map `data` events, discovers vector layer ids from MapLibre `tileManagers` / Mapbox `sourceCaches`, collects property names from `querySourceFeatures` with 5000ms throttling, exposes `querySourceFeatures` / `getSourceAnalysis` and emits `map/vectorlayers` (cleared on source change or detach); `@maputnik/cordis` merges runtime fields with TileJSON `vector_layers` in `sourceCatalog` via `setMapSourceCatalog`, wiring `layerWatcherPlugin` in the Vue app for source-layer and filter-property autocomplete even when TileJSON omits `fields`; unit/component/browser coverage on MapLibre and the Mapbox GL JS 1.13 fork
- Add selectable engine versions to the Vue + Cordis editor: `@maputnik/core` ships an engine catalog and version resolver (`MAP_ENGINE_CATALOG`, `engineFromMetadata`, `enginesForRenderer`, `normalizeEngineVersion`), Style Settings exposes `maputnik:renderer_version` for Mapbox GL JS v3 (npm, token required) and the local Mapbox GL JS 1.13.3 fork (no token required), and `ctx.map` lazily loads the 1.13 UMD build from `engines/mapbox-gl-1.13/*` (script cache/failure cleanup, dynamic fork CSS lifecycle, version switching with automatic remount/recovery, `mapboxgl@1.13` legacy suffix). The Vue app's Vite plugin serves and emits the fork's `dist/mapbox-gl.js` and `mapbox-gl.css` from the sibling `mapboxgl1.13/dist` (override with `MAPUTNIK_MAPBOXGL_1_13_DIR`) and wires `VITE_RENDERER_VERSION`, `VITE_MAPBOXGL_113_URL`, and `VITE_MAPBOXGL_113_CSS_URL`; includes unit/component/browser coverage
- Expand selectable Mapbox GL JS engine versions with the local Mapbox GL JS 1.13.3 WebGL2 fork (`1.13-webgl2`, aliases `1.13.3-webgl2` / `webgl2` / `mapboxgl@1.13-webgl2`): `@maputnik/map` passes `{ useWebGL2: true }` by default, caches/serializes multiple UMD script runtimes per URL, switches fork stylesheets per active engine, and exposes per-engine overrides via `mapboxGlEngines` (`scriptUrl` / `cssUrl` / `loader` / `mapOptions`); Vite serves/emits both `engines/mapbox-gl-1.13*` asset sets (`MAPUTNIK_MAPBOXGL_1_13_DIR`, `MAPUTNIK_MAPBOXGL_WEBGL2_DIR`); app env adds `VITE_MAPBOXGL_113_WEBGL2_URL` / `VITE_MAPBOXGL_113_WEBGL2_CSS_URL` and Style Settings shows all three Mapbox engine options; unit/component/browser coverage verifies WebGL2 context, switching, and reload persistence
- Add the Mapbox GL JS renderer to the Vue + Cordis editor: `@maputnik/map` lazily loads `mapbox-gl/esm` when `metadata["maputnik:renderer"]` is `mapboxgl`, reuses the same `ctx.map` lifecycle/camera/controls/debug/query/inspect/events chain, honors `maputnik:mapbox_access_token` then `VITE_MAPBOX_ACCESS_TOKEN`, degrades gracefully with a localized hint when the token is missing (and remounts when a token is entered or the renderer changes), and adds Style Settings token input, Mapbox zoom/navigation controls, debug modal support, skip-link focus and unit/component/browser coverage
- Align the Vue + Cordis editor shell with the React editor: resizable three-column layout with persisted widths (default 200px layer list / 370px editor), pointer, keyboard and double-click reset handles, React-compatible `sidebar-panel` / `layer-list-panel` / `inner-resize-handle` / `sidebar-resize-handle` selectors, React-style message panel (hidden when clean, localized layer errors with switch-to-layer action), and localized modal titles with React `.close-modal` keys
- Align the Vue + Cordis toolbar and remaining selectors with React: Maputnik logo link and version, priority-based responsive overflow menu (`nav:menu` / `nav:menu-dropdown`), `nav:*` keys placed directly on interactive controls, localized view/language selectors, complete zero-gap Chinese dictionary (331 keys), and React-compatible data-wd-key coverage for layer list/editor headers, zoom/comment fields, sources forms, global state, open dialog, map container and feature popups; also fixes the hidden accessibility SVG filters taking up layout height above the app
- Add the experimental OpenLayers renderer to the Vue + Cordis editor: `@maputnik/map` now ships `OpenLayersBackend` (`ol` + `ol-mapbox-style`) behind the same `ctx.map` service, switches renderers from `metadata["maputnik:renderer"]`, supports styles/camera/queries/projection/click/hover events, the `.maputnik-ol-zoom` readout and the debug modal's `debugToolbox` overlay, and remounts MapLibre when switching back
- Finish Vue editor i18n and toolbar parity: full React `zh` translation dictionary plus reactive `locale`/`setLanguage` with `nav:language` / `maputnik-lang-select`, keyboard skip links (`root:skip:*`), React `nav:*` toolbar key wrappers, and the OpenLayers/MapLibre debug modal split
- Align the experimental Vue + Cordis editor with the React editor's interaction granularity: short-enum radio/select inputs, color picker + text input, fixed/dynamic arrays (`DynamicArrayInput`, padding capped at 4), variable anchor offset rows, URL protocol/CORS validation, source/source-layer autocomplete, layer min/max zoom range sliders, textarea comments, field docs and `role="alert"` errors, React-compatible source type editor (PMTiles zooms, GeoJSON/vector Feature ID fields, line metrics, image/video coordinates) and default-collapsed layer groups with preserved expansion state plus a header Add Layer modal
- Add Vue editor parity for workspace behavior: multi-modal state (`modal=a,b,c`), style-hash-validated `layer=<hash>~<index>` URL sync, `?style=` initial loading, File System Access handle reuse between Open/Export, undo/redo diff infos via `style/infos`, MapLibre `hash: true` / `localIdeographFontFamily: false` / root-relative `transformRequest`, custom `ZoomControl`, and 500ms-debounced debug maxZoom
- Add an experimental Vue 3 + Cordis workspace: `@maputnik/core` (framework-agnostic style logic), `@maputnik/cordis` (`ctx.style` / `ctx.spec` services, `sourceCatalogPlugin`, `assetCatalogPlugin`), `@maputnik/map` (`ctx.map` Cordis map service wrapping the MapLibre lifecycle, style sync, inspect mode, camera/controls, debug options, search, feature queries and `map/*` interaction events), `@maputnik/vue-ui` (expression/property/filter/layer components, all editor modals, `ctx.ui` extension points and Cordis panel plugins with Vitest + happy-dom component tests) and `@maputnik/vue-app` (runnable editor covering all React editor features: toolbar, modals, layer groups/drag reorder/inline copy/delete, map search and popups, inspect/color-filter views, keyboard shortcuts, URL state and example plugins), started with `npm run vue:dev`
- Keep the last loaded style URL in the Open dialog, so a style edited elsewhere can be reloaded with one click.
- Edit generated or promoted feature IDs for GeoJSON sources and promoted feature IDs for vector sources.
- Add Polish to the language selector
- Preview sprites in all sprite-backed dropdowns, including icon-image and pattern properties, with searchable names and keyboard selection
- Replace Cypress with Playwright for end-to-end tests and Vitest browser mode (Playwright provider) for component tests; drop the `@shellygo/cypress-test-utils` helper in favour of a `MaputnikDriver` page object
- Upgrade to MapLibre GL JS 6 and Vite 8, and update the remaining dependencies
- Remove the RTL text plugin, since MapLibre GL JS now renders right-to-left text natively
- Exported HTML now loads MapLibre GL JS as an ES module, since v6 no longer ships a UMD bundle
- Add `font-faces`, `sky`, `roll` and `centerAltitude` to the style settings modal
- The sidebar can now be resized, both as a whole and in the split between the layer list and the layer editor
- Allow viewing and changing the map's max zoom in the debug modal
- Edit `text-variable-anchor-offset` as a list of anchors, each with an x and y offset; it previously showed no input
- Set the min and max zoom of a PMTiles source, for example to overzoom past the last zoom level in the file
- Change a layer's type from the layer editor; properties the new type doesn't support are removed
- Add a "Line metrics" checkbox to GeoJSON sources, which `line-gradient` needs to render
- Add a "Use current map view" button to the style settings modal that fills center, zoom, bearing and pitch from the map
- Build the layer options menu with `downshift` instead of `react-aria-menubutton`; the menu now closes after an action, and "Move layer up" and "Move layer down" are now disabled for the first and last layer
- The debug modal is now called "Maplibre Settings" and is accessible from a responsive toolbar overflow menu next to the Maputnik logo that moves lower-priority buttons into the top bar as screen width increases
- Layer names in the layer list use the full width of the list, so widening it shows more of a long name, and show the full name on hover
- _...Add new stuff here..._

### 🐞 Bug fixes
- List the fonts in `text-font` for a glyph URL without a file extension, such as `/font/{fontstack}/{range}`, by reading `/font.json`.
- Write a hex color from the color picker when the color is fully opaque, so setting alpha back to 1 returns to hex instead of `rgba(…, 1)`.
- Connect Maputnik Desktop's editor to the host it was opened from instead of `localhost`, so `--watch` and saving work when the desktop server runs on another machine.
- Keep the color picker within the viewport when opening it near an edge, scrolling, or resizing.
- Open the color picker when clicking a color field's swatch, not only its text input.
- Apply layer renames when pressing Enter or leaving the ID field to avoid validating and saving the style on every keystroke.
- Add distinct screen reader labels for the anchor, X offset, and Y offset in each variable anchor offset row.
- Open `icon-padding` expressions in the expression editor so they can be viewed and edited.
- Fix `icon-padding` showing four inputs and only saving once all four were filled; it now uses the same add/remove list as other number arrays, up to four values
- Make small sprites easier to recognize in the sprite picker with fixed-size previews and high-resolution sprite assets
- Prevent a crash when converting a function to an expression
- Prevent a crash when deleting either stop from a function with two stops
- Preserve expanded layer groups when deleting layers, including the first layer of a group
- The map's data listener now fires on tile loads again, so source and vector layer field autocompletion is populated
- The `maputnik` desktop binary now opens the default browser automatically on startup (opt out with `--no-browser`)
- Keyboard shortcuts now keep working while the map has focus, instead of going dead until the map is blurred
- The map no longer stays blank on load until it is moved, when the style loads before the map is ready
- The debug modal now shows the MapLibre options for any renderer other than OpenLayers (e.g. `mbgljs`)
- Checkboxes for properties that default to `true` (e.g. `fill-antialias`, `text-keep-upright`) are now shown checked when the property is unset
- Global state values are now saved as JSON (numbers, booleans, arrays, objects) instead of always as strings
- Translate the variable anchor offset row labels, the feature ID fields and the "Use current map view" button in every language, and add a unit test that fails when a translation is missing
- _...Add new stuff here..._

## 3.1.0

### ✨ Features and improvements
- Added translation to "Links" in debug modal
- Add support for hillshade's color arrays and relief-color elevation expression
- Change layers icons to make them a bit more distinct
- Remove `@mdi` packages in favor of `react-icons`
- Add ability to control the projection of the map - either globe or mercator
- Add markdown support for doc related to the style-spec fields
- Added global state modal to allow editing the global state
- Added color highlight for problematic properties
- Upgraded codemirror from version 5 to version 6
- Add code editor to allow editing the entire style
- Add support for sprite object in setting modal
- Set the correct map view when opening a new style on an empty map
- Allow root-relative urls in the stylefile

### 🐞 Bug fixes

- Improved the local style open modal and local file upload.
- Fixed the Expression editor (for long expressions) being able to be float under other components further down
- Fixed an issue when clicking on a popup and then clicking on the map again
- Fix modal close button position
- Fixed an issue with the generation of translations
- Fix missing spec info when clicking next to a property
- Fix Firefox open file that stopped working due to react upgrade
- Fix issue with missing bottom error panel
- Fixed headers in left panes (Layers list and Layer editor) to remain visible when scrolling
- Fix error when using a source from localhost
- Fix an issue with scrolling when using the code editor

## 3.0.0

### ✨ Features and improvements
- Fix radio/delete filter buttons styling regression
- Add german translation
- Use same version number for web and desktop versions
- Add scheme type options for vector/raster tile
- Add `tileSize` field for raster and raster-dem tile sources
- Update Protomaps Light gallery style to v4
- Add support to edit local files on the file system if supported by the browser
- Upgrade to MapLibre LG JS v5
- Upgrade Vite 6 and Cypress 14 ([#970](https://github.com/maplibre/maputnik/pull/970))
- Upgrade OpenLayers from v6 to v10
- When loading a style into localStorage that causes a QuotaExceededError, purge localStorage and retry
- Remove react-autobind dependency
- Remove usage of legacy `childContextTypes` API
- Refactor Field components to use arrow function syntax
- Replace react-autocomplete with Downshift in the autocomplete component
- Add LocationIQ as supported map provider with access token field and gallery style
- Use maputnik go binary for the docker image to allow file watching
- Revmove support for `debug` and `localport` url parameters
- Replace react-sortable-hoc with dnd-kit to avoid react console warnings and also use a maintained library

### 🐞 Bug fixes

- Fix incorrect handing of network error response (#944)
- Show an error when adding a layer with a duplicate ID
- Replace deprecated `ReactDOM.render` usage with `createRoot` and drop the
  `DOMNodeRemoved` cleanup hack

## 2.1.1

### ✨ Features and improvements

- Add GitHub workflows for releasing new versions
- Update desktop build to pull from this repo (#922)

## 2.0.0

- Update MapLibre to version 4 (#872)
- Start continuous deployment of maputnik website

## 1.7.0

- See release notes at https://maputnik.github.io/blog/2020/04/23/release-v1.7.0
