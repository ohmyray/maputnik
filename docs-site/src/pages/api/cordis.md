---
title: "@maputnik/cordis"
description: "StyleService 与 SpecService 的方法、属性、事件及 sourceCatalogPlugin / assetCatalogPlugin。"
---

# @maputnik/cordis

`@maputnik/cordis` 在 Cordis 中注册两个服务（`ctx.style`、`ctx.spec`）与六个事件，并提供两个目录抓取插件。

```ts
import {
  StyleService,
  SpecService,
  sourceCatalogPlugin,
  assetCatalogPlugin,
  type StyleServiceConfig,
  type SpecServiceConfig,
  type AssetCatalogConfig,
  type HistoryState,
  type StyleChangedEvent,
} from "@maputnik/cordis";
```

## 模块扩充

导入 `@maputnik/cordis` 后，Cordis 类型系统自动获得：

```ts
declare module "@cordisjs/core" {
  interface Context {
    style: StyleService;
    spec: SpecService;
  }
  interface Events<in C extends Context = Context> {
    "style/changed"(payload: StyleChangedEvent): void;
    "style/selection"(index: number): void;
    "style/history"(state: HistoryState): void;
    "style/infos"(messages: string[]): void;
    "style/sources"(): void;
    "spec/changed"(): void;
  }
}
```

## StyleService（`ctx.style`）

### 配置与注册

```ts
export interface StyleServiceConfig {
  initialStyle?: StyleSpecificationWithId;
  store?: IStyleStore;
}

ctx.plugin(StyleService, { initialStyle, store });
```

### 公开字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `style` | `StyleSpecificationWithId` | 当前完整样式 |
| `dirtyStyle` | `StyleSpecificationWithId \| undefined` | 可安全交给地图渲染的样式（剔除非法属性）；无校验错误时为 `undefined` |
| `errors` | `MappedError[]` | 当前校验错误 |
| `infos` | `string[]` | 最近一次撤销/重做 diff 说明 |
| `selectedLayerIndex` | `number` | 选中图层索引（`-1` 为未选中） |
| `selectionRevision` | `number` | 显式 `selectLayer` 导致选中索引变化的累计次数 |

### 只读 getter

| Getter | 类型 | 说明 |
| --- | --- | --- |
| `layers` | `StyleLayer[]` | `style.layers` |
| `selectedLayer` | `StyleLayer \| undefined` | 当前选中图层 |
| `canUndo` / `canRedo` | `boolean` | 撤销/重做可用状态 |
| `historySize` | `number` | 历史快照数量 |
| `sourceCatalog` | `Record<string, SourceWithLayers>` | 合并 TileJSON 抓取与地图运行时探测结果的源目录（`layers` 并集、`fields` 合并） |

### 查询方法

```ts
getFilterProperties(index?: number): string[];
getLayerErrors(index?: number): MappedLayerErrors;
getFieldSpec(layerType: string, fieldName: string): FieldSpec;
```

默认 `index` 为 `selectedLayerIndex`。`getFilterProperties` 返回当前图层 source 目录中可用的属性名（来自 `sourceCatalog` 的 `fields`，按 `source-layer` 优先，否则合并整个 source），用于过滤器与数据函数属性的自动补全；`getFieldSpec` 委托给 `@maputnik/core` 的规范查询。

### 加载、提交与历史

```ts
load(
  style: StyleSpecificationWithId,
  options?: { resetHistory?: boolean; save?: boolean }
): StyleSpecificationWithId; // 默认 resetHistory: true, save: true

updateStyle(
  newStyle: StyleSpecificationWithId,
  options?: { addRevision?: boolean; save?: boolean; selectedLayerIndex?: number }
): StyleSpecificationWithId; // 默认 addRevision: true, save: true

undo(): boolean;
redo(): boolean;
```

- `load` 先经 `ensureStyleValidity` + `setDefaultValues` 规整样式（补 id、展开 ref、默认渲染器并克隆输入），默认把历史重置为单个版本，然后交给 `applyStyle`（不额外写入历史、按 `options.save` 持久化，索引落在首层或 `-1`），返回规整后的样式。
- `updateStyle` 是统一提交入口：先调用 `applyFetchAccessTokens` 并把选中索引钳制到合法范围，再写入样式、校验生成 `errors` / `dirtyStyle`，按选项写入撤销历史与存储，最后派发 `style/changed` / `style/history`；若选中索引与提交前不同，再派发 `style/selection`。返回实际保存的样式对象。
- `undo` / `redo` 返回是否成功切换；成功时应用目标快照、写入 `infos` 并派发 `style/infos`（同时正常触发 `style/changed` 与 `style/history`）。

### 选中

```ts
selectLayer(index: number | null): void;
selectLayerById(id: string): boolean;
```

`selectLayer` 接受 `null`（等价 `-1`）或合法索引，越界索引会被忽略；仅在索引确实变化时更新 `selectedLayerIndex`、递增 `selectionRevision` 并派发 `style/selection`。`selectLayerById` 查找不到返回 `false`。

### 图层命令

```ts
addLayer(type: string, opts?: { id?: string; source?: string; sourceLayer?: string }): number;
removeLayer(index?: number): void;
duplicateLayer(index?: number): number;
moveLayer(move: { oldIndex: number; newIndex: number }): void;
toggleLayerVisibility(index?: number): void;
renameLayer(index: number, newId: string): void;
changeLayer(index: number, layer: StyleLayer): void;
changeLayerType(index: number, type: string): void;
changeLayerProperty(index: number, group: string | null, property: string, value: any): void;
changeLayerFilter(index: number, filter: any): void;
```

默认 `index` 为 `selectedLayerIndex`。`addLayer` 追加新图层并选中它，返回新图层索引；`removeLayer` 会修正选中索引，`moveLayer` 除移动选中图层本身外，还会在移动其他图层跨过选中项时按位移修正索引以保持同一图层处于选中状态；`duplicateLayer` 把副本 id 默认追加 `-copy`（若目标 id 已存在则由 `nextLayerId` 依次生成 `-copy-2`、`-copy-3`…）并插入到原图层之前，选中副本并返回其索引（索引非法时返回 `-1`）。`addLayer` 为 vector 源自动选择首个 `source-layer` 时同样覆盖 `heatmap`。

### 样式属性 / 元数据 / 全局状态

```ts
setStyleProperty(key: keyof StyleSpecificationWithId, value: any): void;
setStyleSectionProperty(
  section: "light" | "terrain" | "sky" | "transition" | "projection",
  property: string,
  value: any
): void;
setStyleMetadataProperty(property: string, value: any): void;
getGlobalStateVariables(): GlobalStateVariable[];
setGlobalStateVariables(variables: GlobalStateVariable[]): void;
```

`setStyleProperty` 用于根属性（如 `name`、`glyphs`、`sprite`、`center`、`zoom`），传 `undefined` 会删除该属性；metadata 相关键使用 `setStyleMetadataProperty`（如 `maputnik:renderer`、`maputnik:renderer_version`、`maputnik:mapbox_access_token`），删空后移除根级 `metadata`。全局状态变量保存在样式根级 `state` 字段（`{ [key]: { default: value } }`）。

### 数据源与目录

```ts
addSource(sourceId: string, source: SourceSpecification): void; // 同 id 时覆盖
changeSource(sourceId: string, source: SourceSpecification): void; // 同 id 时覆盖
deleteSource(sourceId: string): void; // 移除 source（不存在时无操作）
setSourceCatalog(catalog: Record<string, SourceWithLayers>): void;
setMapSourceCatalog(
  catalog: Record<string, { layers?: string[]; fields?: Record<string, string[]> }>
): void;
```

`addSource` / `changeSource` / `deleteSource` 只做样式变换与提交，不抛异常；source ID 唯一性由 `ModalSources` 在调用前校验。`setSourceCatalog` 写入 TileJSON/PMTiles 抓取结果并派发 `style/sources`；`setMapSourceCatalog` 写入地图运行时探测结果，内容未变化时不重复派发 `style/sources`。两者在 `sourceCatalog` getter 中合并：`layers` 取并集，`fields` 按图层合并去重，`catalogLoaded` 取抓取结果。

### 事件

```ts
export interface StyleChangedEvent {
  style: StyleSpecificationWithId;
  dirtyStyle: StyleSpecificationWithId | undefined;
  errors: MappedError[];
  selectedLayerIndex: number;
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
}
```

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `style/changed` | `StyleChangedEvent` | 每次 `updateStyle` / `load` / `undo` / `redo` 完成后 |
| `style/selection` | `number` | `selectLayer` 导致索引变化 |
| `style/history` | `HistoryState` | 提交或重置历史后 |
| `style/infos` | `string[]` | `undo` / `redo` 后（diff 说明） |
| `style/sources` | 无 | `setSourceCatalog` / `setMapSourceCatalog` |
| `spec/changed` | 无 | `SpecService.setFonts` / `setSprites` / `setSpriteCatalog` |

监听示例：

```ts
const off = ctx.on("style/changed", (event) => {
  console.log(event.style.layers.length, event.errors);
});
const offSelection = ctx.on("style/selection", (index) => {
  console.log("selected layer index", index);
});
```

## SpecService（`ctx.spec`）

```ts
export interface SpecServiceConfig {
  spec?: Record<string, any>;
}

ctx.plugin(SpecService, { spec: customSpec? });
```

### 字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `spec` | `Record<string, any>` | 当前样式规范（默认 `styleSpec`，即 style-spec latest.json） |
| `fonts` | `string[]` | 动态字体名列表 |
| `sprites` | `string[]` | 图标 id 列表 |
| `spriteCatalog` | `SpriteInfo[]` | 带预览信息的精灵目录 |

### 方法

```ts
getFieldSpec(layerType: string, fieldName: string): FieldSpec;
getGroupName(layerType: string, fieldName: string): PropertyGroupName;
setFonts(fonts: string[]): void;
setSprites(sprites: string[]): void;
setSpriteCatalog(catalog: SpriteInfo[]): void;
```

`setFonts` 会通过 `updateRootSpec` 更新 `$root.glyphs` 的枚举并派发 `spec/changed`；`setSprites` / `setSpriteCatalog` 更新 `$root.sprite` 并派发 `spec/changed`（`setSpriteCatalog` 同时从目录推导 `sprites`）。

## 插件

### sourceCatalogPlugin

```ts
export function sourceCatalogPlugin(ctx: Context): void;
sourceCatalogPlugin.inject = ["style"];
ctx.plugin(sourceCatalogPlugin);
```

行为：注册时立即抓取一次，并监听 `style/changed`；按 `[id, type, url]` 生成的 key 判断 sources 是否变化，变化时调用 `fetchSourceCatalog(ctx.style.style)`，用请求序号丢弃过期响应，然后 `ctx.style.setSourceCatalog(catalog)`。只改变内联 GeoJSON 的 `data` 等不在这三个字段内的变更不会触发重新抓取。

### assetCatalogPlugin

```ts
export interface AssetCatalogConfig {
  fetchImpl?: typeof fetch;
  baseUri?: string;
}

ctx.plugin(assetCatalogPlugin, { fetchImpl, baseUri });
```

行为：注册时立即刷新一次，并监听 `style/changed`。glyphs 按解析访问令牌后的 URL 去重，变化时抓取字体列表（空值清空字体列表）；sprite 按 `JSON.stringify(sprite)` 去重，变化时先清空目录再加载元数据，避免旧图标残留。两个请求各自用自增序号丢弃过期响应。

```ts
export function assetCatalogPlugin(ctx: Context, config?: AssetCatalogConfig): void;
assetCatalogPlugin.inject = ["style", "spec"];
```

## 完整装配示例

```ts
import { Context } from "cordis";
import {
  SpecService,
  StyleService,
  assetCatalogPlugin,
  sourceCatalogPlugin,
} from "@maputnik/cordis";
import { LocalStorageStyleStore } from "@maputnik/core";

const ctx = new Context();
ctx.plugin(SpecService);
ctx.plugin(StyleService, { initialStyle, store: new LocalStorageStyleStore() });
ctx.plugin(sourceCatalogPlugin);
ctx.plugin(assetCatalogPlugin);
await ctx.start();

ctx.style.changeLayerProperty(0, "paint", "fill-color", "#3b82f6");
```
