---
title: "数据流与状态同步"
description: "一次编辑从 UI 事件到 core、Cordis 服务、地图预览、持久化、URL 状态与撤销重做的完整链路。"
---

# 数据流与状态同步

本页用几条典型链路说明 Vue 版编辑器内部的数据如何流动，帮助定位问题与安全地扩展功能。

## 一次属性编辑的完整链路

以在图层编辑器里把一个图层的 `paint.fill-color` 从红色改成蓝色为例：

```text
用户输入新颜色
  │
  ▼
ColorInput.vue / SpecValueInput.vue
  │ emit("update:modelValue", "#0000ff")
  ▼
LayerEditor.vue → FieldFunction.vue → PropertyGroup.vue
  │ 调用 ctx.style.changeLayerProperty(index, "paint", "fill-color", value)
  ▼
StyleService（packages/cordis）
  │ changeLayerProperty(index, "paint", "fill-color", value)
  │ 委托 core: changeProperty(layer, "paint", "fill-color", value) → 新图层
  │ setLayers → updateStyle({ ...style, layers })
  │   ├─ applyFetchAccessTokens + 修正选中索引
  │   ├─ validateStyle → errors
  │   ├─ buildDirtyStyle → dirtyStyle（无错误时 undefined）
  │   ├─ RevisionStore.addRevision(style)
  │   ├─ store.save(style) （LocalStorageStyleStore）
  │   └─ emit("style/changed", { style, dirtyStyle, errors, selectedLayerIndex })
  │      emit("style/history", { canUndo, canRedo })
  │      （选中索引变化时）emit("style/selection", index)
  ▼
多个订阅者并行响应：
  ├─ useStyleState → shallowRef 更新 → Vue 重新渲染依赖组件
  ├─ MapService（监听 style/changed）→ refreshStyle()
  │     └─ getActiveStyle() → 应用到当前后端（MapLibre/Mapbox/OL）
  ├─ sourceCatalogPlugin → sources 的 [id, type, url] 未变则跳过
  ├─ assetCatalogPlugin → glyphs/sprite 未变则跳过
  └─ App.vue → URL 同步（layer 参数、选中索引）
```

关键点：

- **不可变更新**：core 函数返回新的样式对象，旧对象保留给历史记录；组件永远拿到完整的新引用，`shallowRef` 足以触发更新。
- **统一提交**：组件不直接改 `ctx.style.style`，所有修改经过命令方法与 `updateStyle`，因此撤销、持久化、校验与事件保持一致。
- **地图不读组件状态**：`MapService` 只监听 `style/changed` 并自己计算 `getActiveStyle()`，不依赖 UI 是否挂载。

## 一次图层选择

```text
LayerList.vue 点击图层行
  │ ctx.style.selectLayer(index)
  ▼
StyleService.selectLayer(index)
  │ 忽略越界索引；若索引变化：
  │   selectedLayerIndex = index
  │   selectionRevision += 1
  │   emit("style/selection", index)
  ▼
useStyleState → selectedLayerIndex / selectionRevision 更新
  │
  ├─ LayerEditor 根据 selectedLayer 重新渲染
  └─ 监听 selectionRevision：重置所有折叠分组为展开
  ▼
App.vue watch(selectedLayerIndex) → syncUrl() 写入 layer=<hash>~<index>
```

- `selectLayerById(id)`（例如点击地图要素触发）内部也会调用 `selectLayer`，因此 `selectionRevision` 递增。
- 移动或重命名当前选中图层时，`updateStyle` 只修正选中索引而不递增 `selectionRevision`，所以图层编辑器的折叠状态保持不变（对齐 React 以 `selectedLayerOriginalId` 作为编辑器 key 的行为）。

## 撤销 / 重做

```text
Cmd/Ctrl+Z（非编辑控件聚焦）
  ▼
App.vue → ctx.style.undo()
  ▼
StyleService.undo()
  │ 从 RevisionStore 取上一份快照
  │ 更新 style / errors / dirtyStyle / 选中索引
  │ 计算 undoMessages(previous, current) → infos
  │ 持久化 + emit("style/changed") + emit("style/history") + emit("style/infos")
  ▼
底部消息面板显示 diff 说明；地图与组件同步刷新
```

`redo` 同理。`load(style)` 默认重置历史（仅保留新样式作为初始快照）。在输入框、文本域、下拉框、`contenteditable` 或 CodeMirror 聚焦时，全局快捷键不会拦截 `Cmd/Ctrl+Z`，由控件自身的撤销栈处理。

## 打开样式与启动恢复

```text
应用启动 main.ts
  ├─ getStyleUrlFromAddressbarAndRemoveItIfNeeded()：有 ?style= 时先移除参数
  ├─ 若存在 URL 且用户确认 → loadStyleUrl(url)
  │    成功 → initialStyle = 规整后的远端样式
  │    失败 → loadStyleUrl 返回安全空样式（不会回退演示样式）
  │    取消 → 走本地恢复分支
  ├─ 否则 store.getLatestStyle()
  │    有图层 → initialStyle = 本地最新样式
  │    空/读取失败或数据损坏 → 保持 createDemoStyle()
  ▼
new StyleService(ctx, { initialStyle, store })
  │ ensureStyleValidity(cloneJson(initialStyle)) → applyFetchAccessTokens
  │ 初始化 RevisionStore（addRevision 初始快照）
  │ 默认选中第 0 层（空样式为 -1）→ revalidate → store.save()
  ▼
ctx.plugin(...) 全部注册后 await ctx.start()
  ▼
mount App → 读取 URL 的 modal/view/layer 参数恢复弹窗与选中图层
```

打开弹窗成功调用 `ctx.style.load(style)`，同时更新 `fileHandle`（用于导出写回）。

## URL 状态同步

`App.vue` 维护一个 `syncUrl()`，通过 `history.replaceState` 把以下状态写入地址栏：

- `modal=a,b,c`：当前打开的所有弹窗；
- `view=<mode>`：仅当不是默认 `map` 时写入；
- `layer=<hashStyle(style)>~<selectedLayerIndex>`：样式哈希 + 选中索引。

触发时机：弹窗列表变化、`selectedLayerIndex` 变化、`style` 对象变化、地图视图变化。哈希校验保证旧链接不会在新样式上选中错误的图层。地图视图变化还会调用 `ctx.map.setInspectMode(view === "inspect")`；渲染器切换时视图自动回到 `map`。

## 源目录与字段补全

源目录由两条异步链路汇合到 `ctx.style.sourceCatalog`：

```text
（1）TileJSON / PMTiles 目录
style/changed
  └─ sourceCatalogPlugin
       └─ fetchSourceCatalog(style)（识别 URL / PMTiles / vector_layers）
            └─ ctx.style.setSourceCatalog(catalog) → emit("style/sources")

（2）地图运行时探测
MapService 监听地图 data(tile) 事件
  └─ 读取 vectorLayerIds → 节流 querySourceFeatures 汇总字段
       └─ emit("map/vectorlayers", { sources, fields })
            └─ layerWatcherPlugin
                 └─ ctx.style.setMapSourceCatalog(catalog) → emit("style/sources")
```

`StyleService.sourceCatalog` getter 把两条链路的 `layers` 取并集、`fields` 合并去重。`source-layer` 下拉、过滤器属性输入、数据函数 `property` 自动补全都订阅 `useStyleState().sources` 获得最新候选。源定义变化或地图 `detach` 时会清空运行时目录并重新探测。

字体与精灵走类似链路：`assetCatalogPlugin` 监听 `style/changed`，在 `glyphs` / `sprite` 变化时抓取元数据 → `ctx.spec.setFonts` / `setSpriteCatalog` → 派发 `spec/changed` → `useSpecState` 更新 → 字体/图标输入控件刷新候选项。

## 地图引擎切换数据流

```text
样式设置修改 maputnik:renderer / maputnik:renderer_version
  ▼
StyleService.setStyleMetadataProperty → updateStyle → style/changed
  ▼
MapService
  ├─ engineFromStyle(style, config.rendererVersion) 解析新引擎
  ├─ 若挂载引擎不同：
  │    detach 旧后端（移除控件、样式表、监听；清空运行时目录）
  │    attach 新后端到同一容器（懒加载脚本/模块、校验 Mapbox 令牌）
  │    getActiveStyle() 应用当前样式
  │    emit("map/ready") / emit("map/view")
  ▼
MapPreview / useMapState 更新 ready / zoom / error 等响应式状态
App.vue watch(renderer) → 非 map 视图时回到 map 视图
```

Mapbox v3 缺少令牌时 `attach` 不会创建地图，而是把错误设为 `MAPBOX_ACCESS_TOKEN_REQUIRED` 并派发 `map/error` / `map/view`；填充令牌或切换到 1.13 引擎会再次触发上述流程并成功挂载。

## 检查器与要素弹窗

- 工具栏视图切换 `inspect` → `ctx.map.setInspectMode(true)` → `map/mode` / `map/view` 事件 → `useMapState` 更新 `ready / zoom / error`，`MapPreview` 显示 `map-inspect-badge`；地图应用 `buildInspectStyle` 高亮样式。
- 点击地图 → `MapService` 查询要素并派发 `map/click` → `MapPreview` 打开 `feature-layer-popup` / `feature-property-popup`。
- 鼠标移动 → `map/hover`（`queryHoverFeatures` 为 true 时）；移出画布派发 `null`。

## 调试建议

- 想看每次提交后的状态：在控制台执行 `ctx` 不可直接访问（`main.ts` 局部变量），可在插件中 `ctx.on("style/changed", console.log)`，或在 Vue Devtools 中观察 `useStyleState` 返回的 ref。
- 地图不刷新时，优先检查 `style/changed` 是否触发、`MapService.renderer/engine` 是否为预期后端、`MapService.error` 是否有错误（常见为 Mapbox 令牌缺失或本地 fork 资源 500）。
- 源字段不补全时，检查 `ctx.style.sourceCatalog` 是否包含目标 source 的 `layers/fields`，以及网络请求是否被 CORS 拦截。
