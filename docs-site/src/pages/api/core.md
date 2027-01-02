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
| 工具函数 | `helpers.ts` | `capitalize`、`labelFromFieldName`、`sortNumerically`、`formatLayerId`、`isDeepEqual`、`cloneJson`、`isPlainObject`、`stringHash`、`hashStyle`、`generateUid` |
| 样式规范 | `spec.ts` | `styleSpec`、`ICON_PROPERTIES`、`getFieldSpec`、`getGroupName`、`getPropertyValue`、`updateRootSpec`、`getLayoutGroupsForType`、`getLayerEditorGroups`、`getLayerTypes`、`getFilterOperators` |
| 图层操作 | `layer.ts` | `NON_SOURCE_LAYERS`、`changeType`、`changeProperty`、`layerPrefix`、`findClosestCommonPrefix`、`moveLayer`、`removeLayer`、`duplicateLayer`、`toggleLayerVisibility`、`renameLayer`、`getSourcesForLayerType`、`nextLayerId`、`createLayer` |

图层操作中，`NON_SOURCE_LAYERS` 为 `background` / `raster` / `hillshade` / `color-relief`（`heatmap` 在 vector 源上需要 `source-layer`，因此不在列表中）；`duplicateLayer` 通过 `nextLayerId` 生成不冲突的 `-copy` 系列副本 ID，对非对象/缺失 id 的畸形条目安全跳过，缺失或非字符串 id 的副本使用 `new-layer` 前缀；`toggleLayerVisibility`、`renameLayer`、`nextLayerId` 同样对畸形条目安全防护；`formatLayerId` 对字符串/数字/布尔/空串/未知 id 返回友好且可预期的展示文本。

第三十二轮起，`changeType`、`changeProperty` 与 `toggleLayerVisibility` 通过内部 `copyPropertyGroup` 复制 `paint` / `layout` / `metadata` 等属性分组：只有纯对象会被展开复制，字符串、数组、数字、布尔值、`null` 等畸形分组在写入、删除属性、显隐切换与类型切换时从空对象重新建立，避免产生 `"0"`、`"1"` 等数组/字符串下标键污染样式；加载阶段仍保留原始畸形分组供校验与用户修复。
| 样式与 token | `style.ts` | `ensureStyleValidity`、`createEmptyStyle`、`emptyStyle`、`getStyleLayers`、`getAccessToken`、`replaceAccessTokens`、`stripAccessTokens`、`setFetchAccessToken`、`applyFetchAccessTokens`、`setDefaultValues`、`generateId`（`getStyleLayers` 对缺失或非数组根 `layers` 返回空数组供界面/服务安全读取；`ensureStyleValidity` 保留畸形根 `layers` 原始值与畸形条目；`replaceAccessTokens` 对 Stadia URL 追加/替换 `api_key`：已有查询串用 `&`、旧值替换、重复调用幂等；`applyFetchAccessTokens` 仅在 `sources` 为纯对象时浅拷贝注入令牌，畸形根字段与原始值/数组/`null` 条目原样保留；`replaceAccessTokens` / `stripAccessTokens` 对畸形 `sources` / `glyphs` / `metadata` 安全跳过或原样保留；第三十三轮起 `setDefaultValues` 与 `getAccessToken` 仅在 `metadata` 为纯对象（或缺失）时补默认渲染器/读取令牌，字符串、数组、数字、`null` 等畸形 `metadata` 原样保留且不会被展开成数字下标键；第三十四轮起 `getAccessToken` 只接受字符串令牌值，对象/数组/数字令牌回退 `undefined` 且 `allowFallback` 仍可回退内置令牌，避免 `[object Object]` 拼入 URL） |
| 规范辅助 | `spec-helper.ts` | `VariableAnchorOffsetCollection`、`isVariableAnchorOffsetCollection`、`findDefaultFromSpec` |
| 属性函数 | `field-function.ts` | `isLiteralExpression`、`isGetExpression`、`isZoomField`、`isIdentityProperty`、`isDataStopProperty`、`isDataField`、`getDataType`、`getFieldFunctionType`、`getDataFunctionTypes`、`getZoomFunctionTypes`、`canUndoExpression`、`undoExpression`、`deleteExpression`、`makeExpression`、`makeElevationFunction`、`addStop`、`deleteStop`、`makeZoomFunction`、`makeDataFunction`、`normalizeDataFunction`、`changeDataFunctionType`、`changeFunctionBase`、`changeDataProperty`、`sortDataStops`、`sortZoomStops`、`setDataStop`、`setZoomStop` |
| 过滤器 | `filter.ts` | `StyleFilter`、`combiningFilterOps`、`setFilterOps`、`otherFilterOps`、`defaultFilter`、`combiningFilter`、`migrateFilter`、`checkIfSimpleFilter`、`hasCombiningFilter`、`hasNestedCombiningFilter`、`setFilterPart`、`deleteFilterItem`、`addFilterItem`、`parseFilterValue`、`buildSingleFilter` |
| 校验 | `validate.ts` | `ValidationErrorLike`、`mapValidationErrors`、`validateStyle`、`unsetPath`、`buildDirtyStyle`、`collectLayerErrors` |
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
export type StyleSource = StyleSourceSpecification;
export type PropertyGroupName = "paint" | "layout";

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

/** 样式提交时是否持久化 / 记录历史（供底层提交选项复用） */
export type OnStyleChangedOpts = {
  save?: boolean;
  addRevision?: boolean;
  initialLoad?: boolean;
};

/** 图层编辑器内置分组类型与定义（字段列表由 LayerEditor / getLayerEditorGroups 消费） */
export type LayerEditorGroupType = "layer" | "filter" | "properties" | "jsoneditor";
export type LayerEditorGroupDef = {
  id: string;
  /** i18n key，与 React 版 zh 文案的 key 保持一致 */
  titleKey: string;
  type: LayerEditorGroupType;
  fields?: string[];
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
type ValidationErrorLike = { message: string };

validateStyle(style: StyleSpecification): {
  errors: MappedError[];
  validationErrors: ValidationErrorLike[];
};
mapValidationErrors(
  style: Pick<StyleSpecification, "layers"> | undefined,
  errors: ValidationErrorLike[],
): MappedError[];
buildDirtyStyle(
  style: StyleSpecificationWithId,
  validationErrors: ValidationErrorLike[],
): StyleSpecificationWithId | undefined;
collectLayerErrors(errors: MappedError[], layerIndex: number): MappedLayerErrors;
```

`validateStyle` 返回两层结果：`validationErrors` 是 style-spec 的原始错误消息，`errors` 是按图层/属性映射后的界面错误（另补充空字符串重复图层 id）。针对 style-spec `isObjectLiteral()` 只检查 `value.constructor === Object` 的误判，`validateStyle` 校验前会把根级 `state` 与 `font-faces` 映射自身的 `constructor` 键改名为临时安全键，校验后再将错误消息中的路径还原为 `constructor`，非对象 `state` 等真实错误仍照常返回。`validateStyle` 与 `mapValidationErrors` 容忍畸形图层条目（`null`、原始值、缺 `id`、缺 `type`、非字符串 `id/type`）：重复 id 扫描跳过非对象条目；`layers[i]: ...` 根级错误会映射到对应字段 key（缺少必填 `id` → `id`、`either "type" or "ref" is required` → `type`、缺少必填 `source` → `source`），其他根级错误映射到 key `""` 以便底部错误栏定位并切换选中图层。`buildDirtyStyle` 接收原始 `validationErrors`，按错误路径剔除导致校验失败的属性并剔除结构性无效图层（对象类型错误、缺少 `id`、缺少 `type`/`ref`、`layers[i].type` 非法），返回可交给地图渲染的样式；`validationErrors` 为空时返回 `undefined`。`mapValidationErrors` 会把嵌套错误路径归一化到可匹配字段的 key：`layers[i].(paint|layout).<prop>.stops[0][0]` / `<prop>[3][1]` 归一为 `paint.<prop>` / `layout.<prop>` 并把剩余子路径（如 `stops[0][0]: `、`[3][1]: `）保留在消息前缀；`layers[i].filter[2][2][0]` 归一为 `filter[2]` 并保留 `[2][0]: `；`collectLayerErrors` 对同一字段的多条错误按换行合并并去重，供字段/函数面板内联展示。`StyleService` 用这些函数生成 `dirtyStyle`。`ensureStyleValidity` 在 `derefLayers` 遇到畸形图层抛错时保留原 `layers` 数组，不因结构异常导致本地存储或 `?style=` 恢复回退演示样式。第二十八轮补充畸形 `sources` 根字段与条目容错：`validateStyle` 保留 style-spec 原始校验错误（`sources` 为 `null`/数组/字符串或缺失、source 条目为原始值/`null`/数组、缺少或未知 `type`），供界面中文化展示；`buildDirtyStyle` 识别根级 `sources` 错误（预览副本回退 `sources: {}`）与 `sources.<id>[.<field>]` 错误，按最长 source key 匹配剔除对应无效 source（支持 id 含点号），并过滤引用无效 source、非对象、缺少字符串 `type` 或非 `background` 却缺少字符串 `source` 的图层；`isPlainObject` 守卫贯穿 `@maputnik/core`、`@maputnik/cordis`、`@maputnik/map` 与 `@maputnik/vue-ui`，确保目录抓取、令牌替换、样式增删改、预览/检查器/PMTiles 改写不会在畸形结构上抛错。第二十九轮补充根级 `layers` 畸形容错：`ensureStyleValidity` 不再把非数组 `layers`（`null`/对象/字符串/数字/缺失）静默改写为 `[]`，而是保留原始畸形值供 style-spec 报告 `layers: array expected, ...` 或 `missing required property "layers"`；`getStyleLayers` 为 `StyleService`、`useStyleState` 与预览/检查器提供空数组兜底；`buildDirtyStyle` 识别根级 `layers` 错误后将预览副本 `layers` 回退为空数组（保留 `sources`），使地图预览以背景占位层继续渲染；`LocalStorageStyleStore.getStoredStyle` 在 `version: 8` 前提下接受任意根 `layers` 形态并保留原值，同时让主入口区分“合法空白样式（`layers: []`）”与“从未保存/数据损坏”，空白样式刷新后不再回退演示样式。第三十轮补充根级 `version` 与根字段容错：`buildDirtyStyle` 对缺失/非法根 `version` 将预览副本统一归一为 `8`，并剔除校验失败的根级字段（`center`/`zoom`/`bearing`/`pitch`/`name`/`glyphs`/`sprite`/`state`/`font-faces` 等）与根级子对象（`light`/`terrain`/`sky`/`transition`/`projection`，同时通过根子对象自有属性定位 style-spec 省略容器前缀的 `position`/`source`/`exaggeration`/`sky-color`/`horizon-color`/`duration`/`delay` 等错误路径），保留合法图层、数据源与未出错子对象，原样式和校验错误列表不被改写；`LocalStorageStyleStore.getStoredStyle` 放宽为保留根 `version` 缺失/`null`/字符串/非 8 数字/对象（且含 `version`/`layers`/`sources` 关键字段）的样式，仍对 `{}`/无关键字段对象/数组/原始值返回 `null`，刷新后显示中文校验错误而不是静默回退演示样式。

## 历史记录

```ts
class RevisionStore {
  revisions: StyleSpecificationWithId[];
  currentIdx: number;
  constructor(initialRevisions?: StyleSpecificationWithId[]);
  get latest(): StyleSpecificationWithId;
  get current(): StyleSpecificationWithId;
  get canUndo(): boolean;
  get canRedo(): boolean;
  addRevision(revision: StyleSpecificationWithId): void;
  undo(): StyleSpecificationWithId;
  redo(): StyleSpecificationWithId;
  reset(revision: StyleSpecificationWithId): void;
}
```

`RevisionStore` 保存整份样式快照；`addRevision` 会丢弃当前位置之后的 redo 分支，`reset` 用单个版本重置历史。`undoMessages(beforeStyle, afterStyle)` 与 `redoMessages(beforeStyle, afterStyle)` 用 style-spec 的 diff 生成可读提示，供 `StyleService.infos` 与底部消息面板展示：`addLayer` 输出图层 id 与插入位置（如 `addLayer red before green`），`addSource` / `removeSource` / `removeLayer` 输出 id，其余对象参数以 JSON 文本呈现，不再出现 `[object Object]` 或 `null`。

## 属性函数转换

```ts
getDataType(value: any, fieldSpec?: FieldSpec): FieldValueKind; // 推断字面量 / zoom 函数 / 数据函数 / 表达式
getFieldFunctionType(fieldSpec: FieldSpec): string;               // 新建数据函数时的默认类型
getZoomFunctionTypes(fieldSpec: FieldSpec): string[];
getDataFunctionTypes(fieldSpec: FieldSpec): string[];

makeZoomFunction(value: any, fieldSpec: FieldSpec): ZoomFunctionValue;
makeDataFunction(value: any, fieldSpec: FieldSpec): DataFunctionValue;
makeExpression(value: any, fieldSpec: FieldSpec): any[];
makeElevationFunction(): any[];
undoExpression(value: any): any;          // 无法还原时返回 undefined
deleteExpression(fieldSpec: FieldSpec): any; // 返回 fieldSpec.default
canUndoExpression(value: any, fieldSpec: FieldSpec): boolean;

addStop(value: any): any;
deleteStop(value: any, stopIdx: number): any;
setZoomStop(value: ZoomFunctionValue, changeIdx: number, zoom: number | undefined, output: any): ZoomFunctionValue;
setDataStop(
  value: DataFunctionValue,
  fieldSpec: FieldSpec,
  changeIdx: number,
  stopData: { zoom?: number; value: any },
  output: any,
): DataFunctionValue;
changeDataFunctionType(value: DataFunctionValue, type: string, fieldSpec: FieldSpec): DataFunctionValue;
changeDataProperty(value: DataFunctionValue, propName: "property" | "default", propVal: any): DataFunctionValue;
changeFunctionBase<T extends { base?: number }>(value: T, base: number | undefined): T;
```

`addStop` / `deleteStop` 接收整个函数值并返回新值（删除到只剩一个停靠点时退化为该停靠点的输出值）；`setZoomStop` / `setDataStop` 修改单个停靠点后自动排序；`changeDataProperty` 在值为空时删除对应字段。`FieldFunction.vue`、`ZoomFunctionPanel.vue`、`DataFunctionPanel.vue` 与 `ExpressionProperty.vue` 的按钮和面板交互全部调用这些函数。

## 过滤器

```ts
type StyleFilter = LegacyFilterSpecification | ExpressionSpecification;

const combiningFilterOps: string[]; // ["all", "any", "none"]
const setFilterOps: string[];       // ["in", "!in"]
const otherFilterOps: string[];     // 其余规范运算符
const defaultFilter: any[];         // ["all"]

combiningFilter(filter?: any): any[];
migrateFilter(filter: StyleFilter): StyleFilter;
checkIfSimpleFilter(filter: StyleFilter): boolean;
hasCombiningFilter(filter: any): boolean;
hasNestedCombiningFilter(filter: any): boolean;
setFilterPart(filter: any, partIndex: number, newPart: any): any[];
deleteFilterItem(filter: any, idx: number): any[];
addFilterItem(filter: any): any[];
parseFilterValue(v: string | boolean | number): string | boolean | number;
buildSingleFilter(
  filterOp: string,
  propertyName: string,
  filterArgs: Array<string | boolean | number>,
): any[];
```

`buildSingleFilter` 对 `has` / `!has` 生成无参数形式，其余运算符在参数为空时补一个空字符串；`parseFilterValue` 把数字/布尔字符串还原为对应类型。

`checkIfSimpleFilter` 只把结构合法的旧式过滤器判定为可视化过滤器：组合运算符（`all` / `any` / `none`）至少包含一个子项且每个子项都是合法旧式过滤器（属性名为字符串、参数只能是字符串/数字/布尔字面量，不接受 `null` 或表达式数组），单条旧式运算符同样要求属性名为字符串、参数为字面量；以旧式运算符开头但结构非法的过滤器（如 `["==", 123, "x"]`）以及 `style-spec` `convertFilter` 对畸形输入返回布尔 `true` 的情况一律返回 `false`，由 `FilterEditor` 回退到表达式编辑器并保留原始 JSON（合法空组合 `["all"]`、合法嵌套组合与 `has`/`!has` 仍返回 `true`）。

## 源目录与源编辑

```ts
fetchSourceCatalog(style: StyleSpecificationWithId, fetchImpl?: typeof fetch): Promise<Record<string, SourceWithLayers>>;
fetchVectorLayerCatalog(url: string, fetchImpl?: typeof fetch): Promise<VectorLayerCatalog>;
fetchVectorLayerIds(url: string, fetchImpl?: typeof fetch): Promise<string[]>;
getLayerPropertyNames(
  catalog: Record<string, SourceWithLayers> | undefined,
  sourceId: string | undefined,
  sourceLayer?: string,
): string[];

type SourceEditorMode =
  | "tilejson_vector"
  | "tile_vector"
  | "tilejson_raster"
  | "tile_raster"
  | "tilejson_raster-dem"
  | "tilexyz_raster-dem"
  | "pmtiles_vector"
  | "geojson_url"
  | "geojson_json"
  | "image"
  | "video";

isPmtilesSourceUrl(url: unknown): boolean;
sourceEditorMode(source: SourceSpecification): SourceEditorMode | null;
createDefaultSource(
  mode: SourceEditorMode,
  protocol?: string,
  previous?: Record<string, any>,
): SourceSpecification;
addSource(style: StyleSpecificationWithId, sourceId: string, source: SourceSpecification): StyleSpecificationWithId;
changeSource(style: StyleSpecificationWithId, sourceId: string, source: SourceSpecification): StyleSpecificationWithId;
deleteSource(style: StyleSpecificationWithId, sourceId: string): StyleSpecificationWithId;
detachSourceFromLayers(
  layers: StyleSpecificationWithId["layers"],
  sourceId: string,
): StyleSpecificationWithId["layers"];
```

`fetchSourceCatalog` 支持 TileJSON URL、PMTiles URL（`pmtiles://` 与 `.pmtiles`）以及内联 GeoJSON，返回每个源可用的 `layers` 与 `fields`；矢量 TileJSON 读取 `vector_layers`，PMTiles 读取归档的 TileJSON，失败与非矢量源返回空目录并标记 `catalogLoaded`。抓取矢量源前会先用 `replaceAccessTokens(style, { allowFallback: true })` 解析 metadata 中的访问令牌（包括 Stadia 的 `api_key` 查询参数），只影响请求 URL 而不修改传入的样式对象。`sourceEditorMode` 仅在 `type: "geojson"` 的 `data` 为非空字符串时判定为 `geojson_url`，空字符串（新建 `geojson_json` 的默认值）或非字符串均判定为 `geojson_json`。`createDefaultSource` 在切换新建源类型时只复用同类模式的字段（`url`、`tiles`、缩放、`scheme`、`tileSize`、`cluster`），避免把 `url` 与 `tiles` 混在一起；`tilexyz_raster-dem` 默认源不包含 style-spec 不支持的 `scheme` 字段。`detachSourceFromLayers` 只清理图层上的 `source` / `source-layer`，不删除图层。`fetchSourceCatalog`、`sourceEditorMode`、`addSource` / `changeSource` / `deleteSource` 同样对畸形 `sources` 根字段与条目做安全防护：抓取目录仅遍历纯对象条目且不触发无效请求，`sourceEditorMode` 对 `null`/原始值/数组返回 `null`，新增数据源可在 `sources: null` 或数组时重建合法的 sources 对象。

## 存储

```ts
export const LOCAL_STYLE_STORAGE_KEY = "maputnik:vue:latest_style";

class LocalStorageStyleStore implements IStyleStore {
  constructor(storage?: Storage | null, key?: string);
  getStoredStyle(): Promise<StyleSpecificationWithId | null>;
}

class MemoryStyleStore implements IStyleStore {
  constructor(initial?: StyleSpecificationWithId);
}
```

Vue 版使用 `LocalStorageStyleStore` 保存当前样式，与 React 版存储键区分；构造时传入 `storage` 可注入自定义存储（测试用），省略时读取全局 `localStorage`。`getStoredStyle` 只读取 `version: 8` 的纯对象数据并返回规整后的样式，从未保存、数组/原始值或 JSON 损坏时返回 `null`（`getLatestStyle` 此时回退空样式），从而让主入口把“用户保存的空白样式（`layers: []`）”与“首次访问”区分开；根级 `layers` 为 `null`/对象/字符串/数字/缺失时保留原始值交给校验与空列表兜底，不再丢弃整份用户样式。`MemoryStyleStore` 深拷贝读写，适合测试与无 localStorage 环境。

## URL 打开

```ts
enum UrlErrorType {
  None,
  EmptyHttpsProtocol,
  EmptyHttpOrHttpsProtocol,
  CorsError,
}

getStyleUrlFromAddressbarAndRemoveItIfNeeded(): string | null;
validateUrl(url?: string): UrlErrorType;
loadStyleUrl(styleUrl: string, fetchImpl?: typeof fetch): Promise<StyleSpecificationWithId>;
```

`validateUrl` 是同步协议校验（不做网络请求）：空值返回 `None`；以单个 `/` 开头的站内相对路径允许；HTTPS 页面下无协议相对 URL 报 `EmptyHttpsProtocol`，HTTP 页面报 `EmptyHttpOrHttpsProtocol`；HTTPS 页面请求非本机 `http:` 地址报 `CorsError`。打开弹窗的 `UrlInput` 用它即时提示。

`loadStyleUrl` 以 `mode: "cors"`、`credentials: "same-origin"` 请求 URL 并解析 JSON，再经 `ensureStyleValidity` 规整；请求或解析失败时 `console.warn` 并返回安全空样式。启动时 `getStyleUrlFromAddressbarAndRemoveItIfNeeded` 读取 `?style=`，有值时从地址栏移除该参数并返回 URL。

## 设置与导出工具

```ts
setStyleProperty<K extends keyof StyleSpecificationWithId>(
  style: StyleSpecificationWithId,
  key: K,
  value: StyleSpecificationWithId[K] | undefined,
): StyleSpecificationWithId;
setStyleSectionProperty(
  style: StyleSpecificationWithId,
  section: "light" | "terrain" | "sky" | "transition" | "projection",
  property: string,
  value: unknown,
): StyleSpecificationWithId;
setStyleMetadataProperty(style, property: string, value: unknown): StyleSpecificationWithId;

type GlobalStateVariable = { key: string; value: unknown };
getGlobalStateVariables(style: StyleSpecificationWithId): GlobalStateVariable[];
formatGlobalStateValue(value: unknown): string;
parseGlobalStateValue(text: string): unknown;
setGlobalStateVariables(style: StyleSpecificationWithId, variables: GlobalStateVariable[]): StyleSpecificationWithId;

serializeExportStyle(style: StyleSpecificationWithId): string;
exportBaseName(style: StyleSpecificationWithId): string;
type ExportHtmlOptions = { maplibreVersion?: string };
createExportHtml(style: StyleSpecificationWithId, options?: ExportHtmlOptions): string;
```

全局状态保存在样式根级 `state` 字段（`{ [key]: { default: value } }`），`getGlobalStateVariables` / `setGlobalStateVariables` 负责与编辑器变量数组互转，变量为空时会移除根级 `state`；写入使用 `Object.defineProperty`，`__proto__`、`constructor` 等原型属性名也会保留为可枚举自有属性且不改变 `state` 的原型。第三十三轮起，`setStyleSectionProperty`（`light` / `terrain` / `sky` / `transition` / `projection`）与 `setStyleMetadataProperty` 在写入/删除时只展开纯对象，畸形根分区与畸形根 `metadata`（字符串、数组、数字、布尔值、`null`）会从空对象重建为只含新属性的干净对象，不再产生 `"0"`、`"1"`、`"2"` 等下标垃圾键；`getGlobalStateVariables` 对畸形根 `state` 直接返回空数组，不把字符串字符或数组元素展开为伪变量；第三十四轮起进一步跳过非纯对象条目（原始值、`null`、数字、数组），编辑或添加变量重建 `state` 时移除这些畸形条目。`serializeExportStyle` 先把样式中的 token 写回 URL，再剥离 `metadata` 中的 token 并格式化 JSON；`exportBaseName` 在 React slugify 规则基础上移除 Windows / macOS / Linux 文件名非法字符（`< > : " / \ | ? *` 与控制字符），并给 Windows 保留设备名（`CON` / `PRN` / `AUX` / `NUL` / `COM1`… / `LPT1`…）加 `_` 前缀；第三十四轮起仅当 `name` 为字符串时生成名称 slug，对象/数组/数字/`null` 等畸形 `name` 回退到清洗后的字符串或数字 `id`（无有效 `id` 时为 `style`），不再抛 `TypeError`；`createExportHtml` 仅在 `name` 为字符串时用作 `<title>`，否则使用 `Map`，默认引用 `maplibre-gl@6.23.1`，可通过 `maplibreVersion` 覆盖。这些函数供 `ModalExport.vue` 的保存、另存为、导出 HTML 以及 `AppToolbar` 的快速下载 JSON 入口使用。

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
const { errors, validationErrors } = validateStyle(style);
const previewStyle = buildDirtyStyle(style, validationErrors) ?? style;
const engine = engineFromMetadata(style.metadata, "3");
console.log(engine.id, engine.runtimeVersion);
```
