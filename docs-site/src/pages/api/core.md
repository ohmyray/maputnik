---
title: "@maputnik/core"
description: "框架无关逻辑层导出、类型、函数模块与常用 API 签名。"
---

# @maputnik/core

`@maputnik/core` 是零框架依赖的逻辑层，导出全部样式编辑所需的纯函数、类型与少量状态类。包入口 `packages/core/src/index.ts` 以 `export * from "./<module>"` 的形式重导出以下模块。

```ts
import {
  MAP_ENGINE_CATALOG,
  engineFromMetadata,
  validateStyle,
  buildDirtyStyle,
  createEmptyStyle,
  LocalStorageStyleStore,
} from "@maputnik/core";
```

> 该包以 TypeScript 源码直出（`main` / `exports` 指向 `./src/index.ts`），由 Vite / Vitest / vue-tsc 直接消费。

## 模块总览

| 模块 | 文件 | 导出内容 |
| --- | --- | --- |
| 类型 | `types.ts` | `StyleSpecificationWithId`、`StyleLayer`、`SourceSpecification`、`SourceWithLayers`、`IStyleStore`、`FieldSpec`、`FieldValueKind`、`ZoomFunctionValue`、`DataFunctionValue`、`MappedError`、`MappedLayerErrors`、`TextDiagnostic`、`LintType`、`LinterError` 等 |
| 工具函数 | `helpers.ts` | `capitalize`、`labelFromFieldName`、`sortNumerically`、`formatLayerId`、`isDeepEqual`、`cloneJson`、`stringHash`、`hashStyle`、`generateUid` |
| 样式规范 | `spec.ts` | `styleSpec`、`ICON_PROPERTIES`、`getFieldSpec`、`getGroupName`、`getPropertyValue`、`updateRootSpec`、`getLayoutGroupsForType`、`getLayerEditorGroups`、`getLayerTypes`、`getFilterOperators` |
| 图层操作 | `layer.ts` | `NON_SOURCE_LAYERS`、`changeType`、`changeProperty`、`layerPrefix`、`findClosestCommonPrefix`、`moveLayer`、`removeLayer`、`duplicateLayer`、`toggleLayerVisibility`、`renameLayer`、`getSourcesForLayerType`、`nextLayerId`、`createLayer` |
| 样式与 token | `style.ts` | `ensureStyleValidity`、`createEmptyStyle`、`emptyStyle`、`getAccessToken`、`replaceAccessTokens`、`stripAccessTokens`、`setFetchAccessToken`、`applyFetchAccessTokens`、`setDefaultValues`、`generateId` |
| 规范辅助 | `spec-helper.ts` | `VariableAnchorOffsetCollection`、`isVariableAnchorOffsetCollection`、`findDefaultFromSpec` |
| 属性函数 | `field-function.ts` | `isLiteralExpression`、`isGetExpression`、`isZoomField`、`isIdentityProperty`、`isDataStopProperty`、`isDataField`、`getDataType`、`getFieldFunctionType`、`getDataFunctionTypes`、`getZoomFunctionTypes`、`canUndoExpression`、`undoExpression`、`deleteExpression`、`makeExpression`、`makeElevationFunction`、`addStop`、`deleteStop`、`makeZoomFunction`、`makeDataFunction`、`normalizeDataFunction`、`changeDataFunctionType`、`changeFunctionBase`、`changeDataProperty`、`sortDataStops`、`sortZoomStops`、`setDataStop`、`setZoomStop` |
| 过滤器 | `filter.ts` | `StyleFilter`、`combiningFilterOps`、`setFilterOps`、`otherFilterOps`、`defaultFilter`、`combiningFilter`、`migrateFilter`、`checkIfSimpleFilter`、`hasCombiningFilter`、`hasNestedCombiningFilter`、`setFilterPart`、`deleteFilterItem`、`addFilterItem`、`parseFilterValue`、`buildSingleFilter` |
| 校验 | `validate.ts` | `mapValidationErrors`、`validateStyle`、`unsetPath`、`buildDirtyStyle`、`collectLayerErrors` |
| 表达式 lint | `expression-lint.ts` | `jsonPathToPosition`、`getDiagnosticsFromExpressionErrors`、`lintLayer`、`lintStyle`、`lintExpression`、`lintByType`、`formatJsonForEditor` |
| 历史 | `revisions.ts` | `RevisionStore` |
| 源目录 | `sources.ts` | `VectorLayerCatalog`、`fetchVectorLayerCatalog`、`fetchVectorLayerIds`、`fetchSourceCatalog`、`getLayerPropertyNames` |
| 源编辑 | `source.ts` | `SourceEditorMode`、`SOURCE_EDITOR_MODES`、`isPmtilesSourceUrl`、`deleteSource`、`addSource`、`changeSource`、`sourceEditorMode`、`createDefaultSource`、`detachSourceFromLayers` |
| 资源元数据 | `metadata.ts` | `SpriteInfo`、`SpriteSource`、`spriteSources`、`spriteURL`、`glyphsMetadataUrl`、`downloadGlyphsMetadata`、`downloadSpriteMetadata`、`SPRITE_PREVIEW_SIZE`、`decodeSdf`、`drawSprite` |
| 设置与全局状态 | `settings.ts` | `setStyleProperty`、`setStyleSectionProperty`、`setStyleMetadataProperty`、`GlobalStateVariable`、`getGlobalStateVariables`、`formatGlobalStateValue`、`parseGlobalStateValue`、`setGlobalStateVariables`、`serializeExportStyle`、`exportBaseName`、`ExportHtmlOptions`、`createExportHtml` |
| 样式目录 | `catalog.ts` | `PublicStyle`、`PUBLIC_STYLES`、`PublicSource`、`PUBLIC_SOURCES` |
| 存储 | `store.ts` | `LOCAL_STYLE_STORAGE_KEY`、`MemoryStyleStore`、`LocalStorageStyleStore` |
| URL 打开 | `urlopen.ts` | `getStyleUrlFromAddressbarAndRemoveItIfNeeded`、`loadStyleUrl`、`UrlErrorType`、`validateUrl` |
| 差异说明 | `diff.ts` | `undoMessages`、`redoMessages` |
| 引擎目录 | `engines.ts` | `MapRendererFamily`、`MapEngineOption`、`MAP_ENGINE_CATALOG`、`MAPBOXGL_3_ENGINE_ID`、`MAPBOXGL_1_13_ENGINE_ID`、`MAPBOXGL_1_13_WEBGL2_ENGINE_ID`、`rendererFromMetadata`、`normalizeEngineVersion`、`enginesForRenderer`、`engineFromMetadata` |

## 常用类型

```ts
export type StyleSpecificationWithId = StyleSpecification & { id: string };
export type StyleLayer = LayerSpecification;

export type SourceWithLayers = SourceSpecification & {
  layers: string[];
  fields?: Record<string, string[]>;
  catalogLoaded?: boolean;
};

export interface IStyleStore {
  getLatestStyle(): Promise<StyleSpecificationWithId>;
  save(mapStyle: StyleSpecificationWithId): StyleSpecificationWithId;
}

export type MappedError = {
  message: string;
  parsed?: {
    type: "layer";
    data: { index: number; key: string; message: string };
  };
};

export type FieldValueKind = "value" | "zoom_function" | "data_function" | "expression";

export type ZoomFunctionValue = { base?: number; stops: ZoomStop[] };
export type DataFunctionValue = {
  type?: string;
  property?: string;
  default?: any;
  base?: number;
  stops: DataStop[];
  [key: string]: any;
};
```

## 引擎目录 API

```ts
export type MapRendererFamily = "mlgljs" | "mapboxgl" | "ol";

export interface MapEngineOption {
  id: string;
  renderer: MapRendererFamily;
  version: string;
  runtimeVersion: string;
  label: string;
  requiresAccessToken: boolean;
}

rendererFromMetadata(metadata: unknown): MapRendererFamily;
normalizeEngineVersion(renderer: MapRendererFamily, rawVersion?: unknown): string;
enginesForRenderer(renderer: unknown): readonly MapEngineOption[];
engineFromMetadata(metadata: unknown, fallbackVersion?: string): MapEngineOption;
```

`MAP_ENGINE_CATALOG` 当前包含：`mlgljs`（6 / 6.23.1）、`mapboxgl`（3 / 3.37.1）、`mapboxgl-1.13`（1.13 / 1.13.3）、`mapboxgl-1.13-webgl2`（1.13-webgl2 / 1.13.3）、`ol`（10 / 10.11.0）。`engineFromMetadata` 的版本优先级：`maputnik:renderer` 内联后缀 > `maputnik:renderer_version` > `fallbackVersion` > 默认版本。

## 样式校验与 dirtyStyle

```ts
validateStyle(style: StyleSpecificationWithId): MappedError[];
buildDirtyStyle(style: StyleSpecificationWithId, errors?: MappedError[]): StyleSpecificationWithId | undefined;
mapValidationErrors(errors: ValidationErrorLike[], style: StyleSpecificationWithId): MappedError[];
collectLayerErrors(errors: MappedError[], layerIndex: number): MappedLayerErrors;
```

`buildDirtyStyle` 会剔除导致校验错误的非法属性，输出可直接交给地图渲染的样式；无错误时返回 `undefined`。`StyleService` 用这些函数生成 `dirtyStyle`。

## 历史记录

```ts
class RevisionStore {
  revisions: StyleSpecificationWithId[];
  // 常用成员：addRevision(style)、canUndo、canRedo、undo()、redo()
}
```

`RevisionStore` 保存整份样式快照；`undoMessages(previous, current)` 与 `redoMessages(previous, current)` 用 style-spec 的 diff 生成可读提示，供 `StyleService.infos` 与底部消息面板展示。

## 属性函数转换

```ts
getFieldFunctionType(value: any): FieldValueKind; // 推断字面量 / zoom 函数 / 数据函数 / 表达式
getDataType(fieldSpec: FieldSpec): string;         // number / color / string / boolean / array 等
getZoomFunctionTypes(fieldSpec): string[];
getDataFunctionTypes(fieldSpec): string[];

makeZoomFunction(baseValue, fieldSpec, minZoom?, maxZoom?): ZoomFunctionValue;
makeDataFunction(baseValue, fieldSpec): DataFunctionValue;
makeExpression(baseValue, fieldSpec): any[];
makeElevationFunction(baseValue): any[];
undoExpression(value): any;
deleteExpression(value): any;
canUndoExpression(value): boolean;

addStop(stops, stop);
deleteStop(stops, index);
setZoomStop(stops, index, zoom, value);
setDataStop(stops, index, zoom, value);
changeDataFunctionType(value, type, fieldSpec);
changeDataProperty(value, property);
changeFunctionBase(value, base);
```

`FieldFunction.vue`、`ZoomFunctionPanel.vue`、`DataFunctionPanel.vue` 与 `ExpressionProperty.vue` 的按钮和面板交互全部调用这些函数。

## 过滤器

```ts
type StyleFilter = any[] | undefined;

const combiningFilterOps: string[]; // all / any / none
const setFilterOps: string[];       // in / !in 等集合操作
const otherFilterOps: string[];
const defaultFilter: any[];

combiningFilter(filter, operator, index): any;
migrateFilter(filter): any;
checkIfSimpleFilter(filter): boolean;
hasCombiningFilter(filter): boolean;
hasNestedCombiningFilter(filter): boolean;
setFilterPart(filter, index, part): any;
deleteFilterItem(filter, index): any;
addFilterItem(filter, operator): any;
parseFilterValue(value: string): any;
buildSingleFilter(filter): any;
```

## 源目录与源编辑

```ts
fetchSourceCatalog(style): Promise<Record<string, SourceWithLayers>>;
fetchVectorLayerCatalog(source): Promise<VectorLayerCatalog>;
fetchVectorLayerIds(source): Promise<string[]>;
getLayerPropertyNames(source): string[];

type SourceEditorMode =
  | "tilejson"
  | "tile"
  | "pmtiles"
  | "geojson"
  | "geojson_json"
  | "image"
  | "video"
  | string;

isPmtilesSourceUrl(url: unknown): boolean;
sourceEditorMode(source): SourceEditorMode;
createDefaultSource(mode, existing?): SourceSpecification;
addSource(style, sourceId, source): StyleSpecificationWithId;
changeSource(style, sourceId, source): StyleSpecificationWithId;
deleteSource(style, sourceId): StyleSpecificationWithId;
detachSourceFromLayers(style, sourceId): StyleSpecificationWithId;
```

`fetchSourceCatalog` 支持 TileJSON URL、PMTiles URL（`pmtiles://` 与 `.pmtiles`）以及内联 GeoJSON，返回每个源可用的 `layers` 与 `fields`。`createDefaultSource` 在切换新建源类型时只复用同类模式的字段，避免把 `url` 与 `tiles` 混在一起。

## 存储

```ts
export const LOCAL_STYLE_STORAGE_KEY = "maputnik:vue:latest_style"; // 以源码常量为准

class LocalStorageStyleStore implements IStyleStore {
  constructor(key?: string);
}

class MemoryStyleStore implements IStyleStore;
```

Vue 版使用 `LocalStorageStyleStore` 保存当前样式，与 React 版存储键区分；`MemoryStyleStore` 适合测试与无 localStorage 环境。

## URL 打开

```ts
enum UrlErrorType {
  InvalidUrl,
  UnsupportedProtocol,
  FetchFailed,
  InvalidStyle,
  // 以源码定义为准
}

getStyleUrlFromAddressbarAndRemoveItIfNeeded(): string | null;
validateUrl(url: string): Promise<{ valid: boolean; error?: UrlErrorType }> | ...;
loadStyleUrl(url: string): Promise<StyleSpecificationWithId>;
```

`validateUrl` 校验协议、可访问性（CORS / HTTP）与 JSON 可解析性，被打开弹窗的 `UrlInput` 实时调用；`loadStyleUrl` 在加载成功后确保样式结构合法。启动时 `getStyleUrlFromAddressbarAndRemoveItIfNeeded` 读取 `?style=` 并移除查询参数。

## 导出工具

```ts
serializeExportStyle(style): string;   // 美化格式化后的样式 JSON
exportBaseName(style): string;         // 导出文件名（不含扩展名）
createExportHtml(style, options?: ExportHtmlOptions): string; // 独立 HTML 预览
```

这些函数供 `ModalExport.vue` 的保存、另存为与导出 HTML 使用。

## 使用示例

```ts
import {
  engineFromMetadata,
  ensureStyleValidity,
  buildDirtyStyle,
  validateStyle,
  cloneJson,
} from "@maputnik/core";

const style = ensureStyleValidity(cloneJson(inputStyle));
const errors = validateStyle(style);
const previewStyle = buildDirtyStyle(style, errors) ?? style;
const engine = engineFromMetadata(style.metadata, "3");
console.log(engine.id, engine.runtimeVersion);
```
