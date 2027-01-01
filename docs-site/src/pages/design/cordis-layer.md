---
title: "Cordis 服务层设计"
description: "ctx.style / ctx.spec 状态模型、统一提交流程、撤销历史、源目录插件与事件契约。"
---

# Cordis 服务层设计

`@maputnik/cordis` 是整个编辑器的状态核心：它不依赖任何 UI 框架，通过 Cordis 的 `Service` 与事件机制把 `@maputnik/core` 的纯逻辑组合成可观察、可扩展的服务。

## 服务总览

| 服务 | 上下文属性 | 类 | 职责 |
| --- | --- | --- | --- |
| 样式服务 | `ctx.style` | `StyleService` | 样式状态、选中图层、撤销历史、图层/属性/源命令、校验结果、持久化、源目录 |
| 规范服务 | `ctx.spec` | `SpecService` | 样式规范实例、字段定义查询、动态字体与图标（sprite）目录 |

应用级插件：

| 插件 | 注入依赖 | 职责 |
| --- | --- | --- |
| `sourceCatalogPlugin` | `["style"]` | 监听 `style/changed`，在 sources 变化时抓取 TileJSON，把 `vector_layers` 写入 `ctx.style.setSourceCatalog` |
| `assetCatalogPlugin` | `["style", "spec"]` | 监听 `style/changed`，在 glyphs / sprite 变化时抓取字体列表与精灵 metadata，写入 `ctx.spec` |

## StyleService（`ctx.style`）

### 配置

```ts
export interface StyleServiceConfig {
  initialStyle?: StyleSpecificationWithId; // 初始样式；缺省使用安全空样式
  store?: IStyleStore;                     // 可选持久化存储，例如 LocalStorageStyleStore
}
```

构造时会对 `initialStyle` 做 `ensureStyleValidity(cloneJson(...))` 与 `applyFetchAccessTokens`，初始化历史并默认选中第 0 层（没有图层时为 `-1`），随后执行校验并保存一次。

### 可观察状态

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `style` | `StyleSpecificationWithId` | 当前完整样式（含非法属性的原始值） |
| `dirtyStyle` | `StyleSpecificationWithId \| undefined` | 剔除非法属性后可直接交给地图渲染的样式；无校验错误时为 `undefined` |
| `errors` | `MappedError[]` | 当前校验错误列表 |
| `infos` | `string[]` | 最近一次撤销/重做产生的 diff 说明 |
| `selectedLayerIndex` | `number` | 当前选中图层索引，`-1` 表示未选中 |
| `selectionRevision` | `number` | **显式**调用 `selectLayer` 切换选中图层的次数；用于让编辑器重置本地折叠状态 |

只读 getter：

| Getter | 说明 |
| --- | --- |
| `layers` | `style.layers` |
| `selectedLayer` | 当前选中图层对象 |
| `canUndo` / `canRedo` | 撤销 / 重做是否可用 |
| `historySize` | 历史记录数量 |
| `sourceCatalog` | 合并了 TileJSON 抓取结果与地图运行时探测结果的 `Record<string, SourceWithLayers>`（含 `layers` 与 `fields`） |

辅助查询方法：

```ts
getFilterProperties(index = selectedLayerIndex): string[]
getLayerErrors(index = selectedLayerIndex): MappedLayerErrors
getFieldSpec(layerType: string, fieldName: string): FieldSpec
```

### 统一提交流程

所有修改最终都进入 `updateStyle(newStyle, options)`：

```ts
updateStyle(
  newStyle: StyleSpecificationWithId,
  options?: { addRevision?: boolean; save?: boolean; selectedLayerIndex?: number }
): StyleSpecificationWithId
```

顺序为：

1. 调用 `applyFetchAccessTokens` 处理 `newStyle`，并根据选项与当前图层数量把 `selectedLayerIndex` 钳制到合法范围（空样式为 `-1`，越界时修正到首层/末层）；
2. 写入 `style` 并校验，产生新的 `errors` 与 `dirtyStyle`；
3. 默认 `addRevision: true` 时写入 `RevisionStore`（撤销/重做使用整份样式快照 + `undoMessages` / `redoMessages` 生成提示）；
4. 默认 `save: true` 时调用 `config.store?.save(style)`；
5. 派发 `style/changed` 与 `style/history`；若选中索引与提交前不同，再派发 `style/selection`（撤销/重做应用快照后会额外派发 `style/infos`）。

所有图层、属性和源命令都只是“在 core 上算出下一份样式，然后调用 `updateStyle`”，因此校验、历史、持久化和事件不会遗漏。

### 打开与历史

```ts
load(style: StyleSpecificationWithId, options?: { resetHistory?: boolean; save?: boolean }): StyleSpecificationWithId
undo(): boolean
redo(): boolean
```

- `load` 默认 `resetHistory: true`、`save: true`：先经 `ensureStyleValidity` + `setDefaultValues` 规整并克隆样式，重建历史（仅保留新样式作为初始快照），再通过 `applyStyle` 替换样式、保存并默认选中第 0 层（空样式为 `-1`），返回规整后的样式。
- `undo` / `redo` 返回是否发生了切换；切换后用 `core` 的 `undoMessages` / `redoMessages` 计算 diff 说明并写入 `infos`，派发 `style/infos`。

### 选中图层

```ts
selectLayer(index: number | null): void
selectLayerById(id: string): boolean
```

- `selectLayer` 接受 `null`（等价 `-1`）或合法索引，越界索引会被忽略；仅当索引确实发生变化时更新 `selectedLayerIndex`、递增 `selectionRevision` 并派发 `style/selection`。
- `selectLayerById` 按 id 查找后调用 `selectLayer`，找不到返回 `false`。
- 移动或重命名当前选中图层不会改变选中索引，因此不会递增 `selectionRevision`，图层编辑器可以保持折叠状态。

### 图层与属性命令

| 方法 | 说明 |
| --- | --- |
| `addLayer(type, { id?, source?, sourceLayer? })` | 按类型创建图层（默认值来自 spec），返回新图层索引 |
| `removeLayer(index?)` | 删除图层并修正选中索引 |
| `duplicateLayer(index?)` | 复制图层（副本 id 默认追加 `-copy`，已存在时依次使用 `-copy-2`、`-copy-3`…；插入到原图层之前并选中副本），返回新索引 |
| `moveLayer({ oldIndex, newIndex })` | 调整图层顺序并修正选中索引；移动其他图层跨过选中项时保持同一图层被选中（索引按 `oldIndex/newIndex` 相对位置左/右移一位） |
| `toggleLayerVisibility(index?)` | 切换 `layout.visibility`（visible / none） |
| `renameLayer(index, newId)` | 重命名图层 id（由校验捕获重复/非法 id） |
| `changeLayer(index, layer)` | 替换整个图层对象 |
| `changeLayerType(index, type)` | 切换类型并按新类型清理不支持的属性 |
| `changeLayerProperty(index, group, property, value)` | 修改 paint / layout / 基础属性；`group` 可为 `null` |
| `changeLayerFilter(index, filter)` | 替换图层过滤器 |

### 样式根属性与全局状态

| 方法 | 说明 |
| --- | --- |
| `setStyleProperty(key, value)` | 设置 `name` / `glyphs` / `sprite` / `center` / `zoom` / `sources` 等根属性（不包含 metadata）；传 `undefined` 删除该属性 |
| `setStyleSectionProperty(section, property, value)` | 设置 `light` / `terrain` / `sky` / `transition` / `projection` 子属性 |
| `setStyleMetadataProperty(property, value)` | 设置 `metadata` 下的键（例如 `maputnik:renderer`、`maputnik:mapbox_access_token`） |
| `getGlobalStateVariables()` / `setGlobalStateVariables(variables)` | 读写样式根级 `state` 字段（`{ [key]: { default: value } }`）；变量清空时移除 `state` |

### 数据源命令与目录

```ts
addSource(sourceId: string, source: SourceSpecification): void
changeSource(sourceId: string, source: SourceSpecification): void
deleteSource(sourceId: string): void
setSourceCatalog(catalog: Record<string, SourceWithLayers>): void
setMapSourceCatalog(
  catalog: Record<string, { layers?: string[]; fields?: Record<string, string[]> }>
): void
```

- `addSource` / `changeSource` 直接写入或覆盖指定 source，`deleteSource` 移除指定 key；三者都只做纯样式变换后提交，不校验唯一性也不抛异常（source ID 冲突由 `ModalSources` 提交前校验）。
- `sourceCatalog` getter 会把 `setSourceCatalog`（TileJSON 抓取）与 `setMapSourceCatalog`（地图运行时探测）中同一 source 的 `layers` 取并集，`fields` 按 source-layer 合并去重，`catalogLoaded` 取抓取结果。
- `setSourceCatalog` 每次都更新目录并派发 `style/sources`；`setMapSourceCatalog` 在内容未变化时跳过派发，变化时更新并派发 `style/sources`，供 `source-layer` 下拉与过滤器字段补全响应式刷新。

### 事件契约

通过 `declare module "@cordisjs/core"` 扩展模块类型：

| 事件 | 载荷 | 触发时机 |
| --- | --- | --- |
| `style/changed` | `{ style, dirtyStyle, errors, selectedLayerIndex }` | 任意样式提交之后（`applyStyle`） |
| `style/selection` | `number` | 选中图层索引变化 |
| `style/history` | `{ canUndo, canRedo }` | 样式提交或历史重置后 |
| `style/infos` | `string[]` | 撤销 / 重做时派发 diff 变更说明 |
| `style/sources` | 无 | `sourceCatalog` 更新 |
| `spec/changed` | 无 | 字体 / 图标列表变化 |

监听方式：

```ts
const off = ctx.on("style/changed", ({ style, errors }) => {
  console.log(style.name, errors.length);
});
// 组件卸载或插件卸载时调用 off()
```

## SpecService（`ctx.spec`）

配置：

```ts
export interface SpecServiceConfig {
  spec?: Record<string, any>; // 默认使用 @maplibre/maplibre-gl-style-spec 的 latest.json
}
```

状态与方法：

| 成员 | 说明 |
| --- | --- |
| `spec` | 当前样式规范对象；字体/图标更新后由 `updateRootSpec` 写入 `$root.glyphs` / `$root.sprite` 枚举 |
| `fonts: string[]` | 当前字体名列表 |
| `sprites: string[]` | 当前图标 id 列表 |
| `spriteCatalog: SpriteInfo[]` | 带预览信息的精灵目录（来自 sprite metadata） |
| `getFieldSpec(layerType, fieldName)` | 查询字段规范（供属性面板、表达式预设使用） |
| `getGroupName(layerType, fieldName)` | 查询属性分组名（paint / layout 等） |
| `setFonts(fonts)` | 更新字体列表、`$root.glyphs` 并派发 `spec/changed` |
| `setSprites(sprites)` | 更新图标 id 列表并清空 `spriteCatalog` |
| `setSpriteCatalog(catalog)` | 更新图标目录与 id 列表 |

## 内置插件

### sourceCatalogPlugin

```ts
export function sourceCatalogPlugin(ctx: Context): void;
sourceCatalogPlugin.inject = ["style"];
```

- 监听 `style/changed` 与首次启动；
- 用 `JSON.stringify` 比较每个 source 的 `[id, type, url]` 组合，仅在真正变化时调用 `fetchSourceCatalog(style)`；
- 使用自增请求序号丢弃过期响应；
- 结果写入 `ctx.style.setSourceCatalog(catalog)`。

### assetCatalogPlugin

```ts
export interface AssetCatalogConfig {
  fetchImpl?: typeof fetch; // 测试注入
  baseUri?: string;         // 相对 URL 的基准地址
}
export function assetCatalogPlugin(ctx: Context, config?: AssetCatalogConfig): void;
assetCatalogPlugin.inject = ["style", "spec"];
```

- glyphs 变化时抓取字体列表并调用 `ctx.spec.setFonts`；空 glyphs 则清空字体列表。
- sprite 变化时先清空目录（避免显示上一份样式的旧图标），再抓取 sprite metadata 调用 `ctx.spec.setSpriteCatalog`。
- 两者都使用请求序号防过期响应。

## 编写一个服务插件

Cordis 插件可以通过 `inject` 声明依赖，并在 `apply` 中使用 `ctx.effect` 绑定清理函数：

```ts
import type { Context, Plugin } from "cordis";

export const historyLoggerPlugin: Plugin.Object = {
  name: "history-logger",
  inject: ["style"],
  apply(ctx: Context) {
    ctx.effect(() => ctx.on("style/history", ({ canUndo, canRedo }) => {
      console.log({ canUndo, canRedo, size: ctx.style.historySize });
    }));
  },
};
```

插件在 `ctx.style` 尚未注册完成时不会执行；`ctx.effect` 返回的注销函数会在插件卸载时调用，适合注册事件监听、UI 扩展与外部资源清理。

## 在 Vue 中使用服务

`@maputnik/vue-ui` 提供 `vueCordisPlugin` 把 `Context` 注入组件树，组件通过 `useCordis()` 读取 `ctx`，再用 `useStyleState(ctx)` / `useSpecState(ctx)` 把服务状态桥接为 Vue 响应式数据。详见 [UI 组件与插件化设计](/design/ui-layer/) 与 [数据流与状态同步](/design/dataflow/)。
