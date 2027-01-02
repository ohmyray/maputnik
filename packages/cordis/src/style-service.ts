import { Service } from "cordis";
import type { Context } from "cordis";
import {
  RevisionStore,
  NON_SOURCE_LAYERS,
  addSource as addSourceToStyle,
  applyFetchAccessTokens,
  buildDirtyStyle,
  changeProperty,
  changeSource as changeSourceInStyle,
  changeType,
  cloneJson,
  collectLayerErrors,
  createEmptyStyle,
  createLayer,
  deleteSource as deleteSourceFromStyle,
  duplicateLayer,
  ensureStyleValidity,
  getGlobalStateVariables as getGlobalStateVariablesFromStyle,
  getLayerPropertyNames,
  getSourcesForLayerType,
  isPlainObject,
  moveLayer as moveLayerInList,
  nextLayerId,
  removeLayer as removeLayerFromList,
  renameLayer as renameLayerInList,
  setDefaultValues,
  setGlobalStateVariables as setGlobalStateVariablesInStyle,
  setStyleMetadataProperty as setStyleMetadataPropertyInStyle,
  setStyleProperty as setStylePropertyInStyle,
  setStyleSectionProperty as setStyleSectionPropertyInStyle,
  toggleLayerVisibility as toggleVisibility,
  undoMessages,
  redoMessages,
  validateStyle,
} from "@maputnik/core";
import type {
  FieldSpec,
  GlobalStateVariable,
  IStyleStore,
  MappedError,
  MappedLayerErrors,
  SourceSpecification,
  SourceWithLayers,
  StyleLayer,
  StyleSpecificationWithId,
} from "@maputnik/core";
import type { StyleChangedEvent } from "./events";

function setOwnValue<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

export interface StyleServiceConfig {
  /** 初始样式；为空时使用安全空样式 */
  initialStyle?: StyleSpecificationWithId;
  /** 可选的持久化存储（例如 LocalStorageStyleStore） */
  store?: IStyleStore;
}

/**
 * StyleService（`ctx.style`）：把样式与图层相关的全部可变状态封装为一个 Cordis 服务。
 * 所有修改都走 `updateStyle` / `applyStyle`，统一完成校验、历史记录、持久化与事件派发；
 * 具体数据结构变换全部委托给框架无关的 `@maputnik/core`。
 */
export class StyleService extends Service<StyleServiceConfig> {
  style: StyleSpecificationWithId;
  dirtyStyle: StyleSpecificationWithId | undefined = undefined;
  errors: MappedError[] = [];
  infos: string[] = [];
  selectedLayerIndex = -1;
  /** 显式调用 selectLayer 切换选中图层的次数；用于让编辑器在切换图层时重置本地视图状态。 */
  selectionRevision = 0;

  private revisions: RevisionStore;
  private catalog: Record<string, SourceWithLayers> = {};
  private mapCatalog: Record<string, SourceWithLayers> = {};

  constructor(ctx: Context, config: StyleServiceConfig = {}) {
    super(ctx, "style", true);
    this.config = config;

    const initial: StyleSpecificationWithId = config.initialStyle
      ? ensureStyleValidity(cloneJson(config.initialStyle))
      : createEmptyStyle();

    this.style = applyFetchAccessTokens(initial);
    this.revisions = new RevisionStore();
    this.revisions.addRevision(this.style);
    this.selectedLayerIndex = this.style.layers.length > 0 ? 0 : -1;
    this.revalidate();
    config.store?.save(this.style);
  }

  /* ------------------------------ 状态读取 ------------------------------ */

  get layers(): StyleLayer[] {
    return this.style.layers;
  }

  get selectedLayer(): StyleLayer | undefined {
    return this.style.layers[this.selectedLayerIndex];
  }

  get canUndo(): boolean {
    return this.revisions.canUndo;
  }

  get canRedo(): boolean {
    return this.revisions.canRedo;
  }

  get historySize(): number {
    return this.revisions.revisions.length;
  }

  /** 样式中的 source 加上已抓取到的 vector_layers 列表与字段目录（合并 TileJSON 与地图运行时探测结果）。 */
  get sourceCatalog(): Record<string, SourceWithLayers> {
    const catalog: Record<string, SourceWithLayers> = {};
    const sources = isPlainObject(this.style.sources) ? this.style.sources : {};
    for (const [sourceId, source] of Object.entries(sources)) {
      if (!isPlainObject(source)) continue;
      const fetched = Object.prototype.hasOwnProperty.call(this.catalog, sourceId) ? this.catalog[sourceId] : undefined;
      const detected = Object.prototype.hasOwnProperty.call(this.mapCatalog, sourceId) ? this.mapCatalog[sourceId] : undefined;
      const layers = [...new Set([...(fetched?.layers ?? []), ...(detected?.layers ?? [])])];
      const fields: Record<string, string[]> = {};
      for (const sourceFields of [fetched?.fields, detected?.fields]) {
        for (const [layerId, names] of Object.entries(sourceFields ?? {})) {
          const existing = Object.prototype.hasOwnProperty.call(fields, layerId) ? fields[layerId] : [];
          setOwnValue(fields, layerId, [...new Set([...(Array.isArray(existing) ? existing : []), ...names])]);
        }
      }
      setOwnValue(catalog, sourceId, {
        ...(source as any),
        layers,
        fields,
        catalogLoaded: fetched?.catalogLoaded,
      } as SourceWithLayers);
    }
    return catalog;
  }

  /** 当前选中图层可用于过滤器补全的属性名。 */
  getFilterProperties(index: number = this.selectedLayerIndex): string[] {
    const layer = this.style.layers[index] as any;
    if (!layer) return [];
    return getLayerPropertyNames(this.sourceCatalog, layer.source, layer["source-layer"]);
  }

  /** 取当前选中图层的校验错误（key 形如 `paint.fill-color` / `id` / `source`）。 */
  getLayerErrors(index: number = this.selectedLayerIndex): MappedLayerErrors {
    return collectLayerErrors(this.errors, index);
  }

  /** 取某个图层属性的字段定义（会按图层类型和属性名即时推导）。 */
  getFieldSpec(layerType: string, fieldName: string): FieldSpec {
    return this.ctx.spec ? this.ctx.spec.getFieldSpec(layerType, fieldName) : {};
  }

  /* ------------------------------ 核心提交流程 ------------------------------ */

  private emitChanged(): void {
    const payload: StyleChangedEvent = {
      style: this.style,
      dirtyStyle: this.dirtyStyle,
      errors: this.errors,
      selectedLayerIndex: this.selectedLayerIndex,
    };
    this.ctx.emit("style/changed", payload);
    this.ctx.emit("style/history", { canUndo: this.canUndo, canRedo: this.canRedo });
  }

  private revalidate(): void {
    const { errors, validationErrors } = validateStyle(this.style);
    this.errors = errors;
    this.dirtyStyle = buildDirtyStyle(this.style, validationErrors);
  }

  private applyStyle(
    next: StyleSpecificationWithId,
    opts: { addRevision?: boolean; save?: boolean; selectedLayerIndex?: number } = {},
  ): StyleSpecificationWithId {
    const prevSelected = this.selectedLayerIndex;
    const style = applyFetchAccessTokens(next);

    // 保持选中索引合法（允许调用方在提交样式的同时指定新的选中图层）
    let desired = opts.selectedLayerIndex === undefined
      ? this.selectedLayerIndex
      : opts.selectedLayerIndex;
    if (style.layers.length === 0) {
      desired = -1;
    } else if (desired < 0) {
      desired = 0;
    } else if (desired >= style.layers.length) {
      desired = style.layers.length - 1;
    }
    this.selectedLayerIndex = desired;

    this.style = style;
    this.revalidate();

    if (opts.addRevision) {
      this.revisions.addRevision(style);
    }
    if (opts.save !== false) {
      this.config.store?.save(style);
    }

    this.emitChanged();
    if (prevSelected !== this.selectedLayerIndex) {
      this.ctx.emit("style/selection", this.selectedLayerIndex);
    }
    return style;
  }

  /**
   * 打开/替换一份新样式：规整样式（补 id、展开 ref、默认渲染器），默认重置撤销历史。
   */
  load(
    style: StyleSpecificationWithId,
    opts: { resetHistory?: boolean; save?: boolean } = {},
  ): StyleSpecificationWithId {
    const normalized = setDefaultValues(ensureStyleValidity(cloneJson(style)));
    if (opts.resetHistory !== false) {
      this.revisions.reset(applyFetchAccessTokens(normalized));
    }
    return this.applyStyle(normalized, {
      addRevision: false,
      save: opts.save,
      selectedLayerIndex: normalized.layers.length > 0 ? 0 : -1,
    });
  }

  /** 主要修改入口：默认写入撤销历史并保存。 */
  updateStyle(
    newStyle: StyleSpecificationWithId,
    opts: { addRevision?: boolean; save?: boolean; selectedLayerIndex?: number } = {},
  ): StyleSpecificationWithId {
    return this.applyStyle(newStyle, {
      addRevision: opts.addRevision !== false,
      save: opts.save,
      selectedLayerIndex: opts.selectedLayerIndex,
    });
  }

  private setInfos(messages: string[]): void {
    this.infos = messages;
    this.ctx.emit("style/infos", messages);
  }

  undo(): boolean {
    if (!this.revisions.canUndo) return false;
    const before = this.style;
    const target = this.revisions.undo();
    const messages = undoMessages(before, target);
    this.applyStyle(target, { addRevision: false });
    this.setInfos(messages);
    return true;
  }

  redo(): boolean {
    if (!this.revisions.canRedo) return false;
    const before = this.style;
    const target = this.revisions.redo();
    const messages = redoMessages(before, target);
    this.applyStyle(target, { addRevision: false });
    this.setInfos(messages);
    return true;
  }

  /* ------------------------------ 选中状态 ------------------------------ */

  selectLayer(index: number | null): void {
    const next = index === null ? -1 : index;
    if (next !== -1 && (next < 0 || next >= this.style.layers.length)) {
      return;
    }
    if (next === this.selectedLayerIndex) return;
    this.selectedLayerIndex = next;
    this.selectionRevision += 1;
    this.ctx.emit("style/selection", next);
  }

  selectLayerById(id: string): boolean {
    const idx = this.style.layers.findIndex(layer => layer.id === id);
    if (idx < 0) return false;
    this.selectLayer(idx);
    return true;
  }

  /* ------------------------------ 图层命令 ------------------------------ */

  private setLayers(
    layers: StyleLayer[],
    opts: { selectedLayerIndex?: number } = {},
  ): StyleSpecificationWithId {
    return this.updateStyle({ ...this.style, layers }, opts);
  }

  /** 追加一个新图层并选中它，返回新图层索引。 */
  addLayer(type: string, opts: { id?: string; source?: string; sourceLayer?: string } = {}): number {
    const id = opts.id ?? nextLayerId(this.style.layers, `new-${type}`);
    let source = opts.source;
    let sourceLayer = opts.sourceLayer;

    if (type !== "background" && source === undefined) {
      const catalog = this.sourceCatalog;
      const candidates = getSourcesForLayerType(catalog, type);
      source = candidates[0];
      if (source && !NON_SOURCE_LAYERS.includes(type)) {
        sourceLayer = sourceLayer ?? catalog[source]?.layers?.[0];
      }
    }

    const layer = createLayer({ id, type, source, sourceLayer });
    const layers = [...this.style.layers, layer];
    this.setLayers(layers, { selectedLayerIndex: layers.length - 1 });
    return layers.length - 1;
  }

  removeLayer(index: number = this.selectedLayerIndex): void {
    if (index < 0 || index >= this.style.layers.length) return;
    const layers = removeLayerFromList(this.style.layers, index);

    let nextSelected = this.selectedLayerIndex;
    if (layers.length === 0) {
      nextSelected = -1;
    } else if (index < this.selectedLayerIndex) {
      nextSelected = this.selectedLayerIndex - 1;
    } else if (index === this.selectedLayerIndex) {
      nextSelected = Math.min(index, layers.length - 1);
    }
    this.setLayers(layers, { selectedLayerIndex: nextSelected });
  }

  /** 复制图层（副本 id 追加 `-copy`，插入到原图层之前）并选中副本。 */
  duplicateLayer(index: number = this.selectedLayerIndex): number {
    if (index < 0 || index >= this.style.layers.length) return -1;
    const layers = duplicateLayer(this.style.layers, index);
    this.setLayers(layers, { selectedLayerIndex: index });
    return index;
  }

  moveLayer(move: { oldIndex: number; newIndex: number }): void {
    const count = this.style.layers.length;
    if (count === 0) return;
    const oldIndex = Math.min(Math.max(move.oldIndex, 0), count - 1);
    const newIndex = Math.min(Math.max(move.newIndex, 0), count - 1);
    if (oldIndex === newIndex) return;

    let selected = this.selectedLayerIndex;
    if (oldIndex === selected) {
      selected = newIndex;
    } else if (oldIndex < selected && newIndex >= selected) {
      selected -= 1;
    } else if (oldIndex > selected && newIndex <= selected) {
      selected += 1;
    }
    this.setLayers(moveLayerInList(this.style.layers, { oldIndex, newIndex }), {
      selectedLayerIndex: selected,
    });
  }

  toggleLayerVisibility(index: number = this.selectedLayerIndex): void {
    const layer = this.style.layers[index];
    if (!layer) return;
    const layers = this.style.layers.slice();
    layers[index] = toggleVisibility(layer);
    this.setLayers(layers);
  }

  renameLayer(index: number, newId: string): void {
    const layer = this.style.layers[index];
    if (!layer) return;
    const layers = this.style.layers.slice();
    layers[index] = renameLayerInList(layer, newId);
    this.setLayers(layers);
  }

  changeLayer(index: number, layer: StyleLayer): void {
    if (index < 0 || index >= this.style.layers.length) return;
    const layers = this.style.layers.slice();
    layers[index] = layer;
    this.setLayers(layers);
  }

  changeLayerType(index: number, type: string): void {
    const layer = this.style.layers[index];
    if (!layer) return;
    this.changeLayer(index, changeType(layer, type));
  }

  /** 修改图层属性：`group` 为 `paint` / `layout` / `metadata`，或 null 表示顶层字段。 */
  changeLayerProperty(index: number, group: string | null, property: string, value: any): void {
    const layer = this.style.layers[index];
    if (!layer) return;
    this.changeLayer(index, changeProperty(layer, group as any, property, value));
  }

  changeLayerFilter(index: number, filter: any): void {
    this.changeLayerProperty(index, null, "filter", filter);
  }

  /* ------------------------------ 样式根属性 ------------------------------ */

  setStyleProperty(key: keyof StyleSpecificationWithId, value: any): void {
    this.updateStyle(setStylePropertyInStyle(this.style, key, value));
  }

  setStyleSectionProperty(section: "light" | "terrain" | "sky" | "transition" | "projection", property: string, value: any): void {
    this.updateStyle(setStyleSectionPropertyInStyle(this.style, section, property, value));
  }

  setStyleMetadataProperty(property: string, value: any): void {
    this.updateStyle(setStyleMetadataPropertyInStyle(this.style, property, value));
  }

  getGlobalStateVariables(): GlobalStateVariable[] {
    return getGlobalStateVariablesFromStyle(this.style);
  }

  setGlobalStateVariables(variables: GlobalStateVariable[]): void {
    this.updateStyle(setGlobalStateVariablesInStyle(this.style, variables));
  }

  /* ------------------------------ 数据源管理 ------------------------------ */

  addSource(sourceId: string, source: SourceSpecification): void {
    this.updateStyle(addSourceToStyle(this.style, sourceId, source));
  }

  changeSource(sourceId: string, source: SourceSpecification): void {
    this.updateStyle(changeSourceInStyle(this.style, sourceId, source));
  }

  deleteSource(sourceId: string): void {
    this.updateStyle(deleteSourceFromStyle(this.style, sourceId));
  }

  /* ------------------------------ 源目录 ------------------------------ */

  /** 由 sourceCatalogPlugin 在抓到 vector_layers 后调用。 */
  setSourceCatalog(catalog: Record<string, SourceWithLayers>): void {
    const next: Record<string, SourceWithLayers> = {};
    for (const [sourceId, source] of Object.entries(catalog)) {
      setOwnValue(next, sourceId, {
        ...source,
        layers: source.layers ?? [],
        fields: source.fields ?? {},
      });
    }
    this.catalog = next;
    this.ctx.emit("style/sources");
  }

  /** 由 layerWatcherPlugin 在地图运行时探测到 vector layers / 字段后调用（与 TileJSON 目录合并）。 */
  setMapSourceCatalog(catalog: Record<string, { layers?: string[]; fields?: Record<string, string[]> }>): void {
    const next: Record<string, SourceWithLayers> = {};
    for (const [sourceId, entry] of Object.entries(catalog)) {
      setOwnValue(next, sourceId, {
        layers: [...(entry.layers ?? [])],
        fields: { ...(entry.fields ?? {}) },
      } as SourceWithLayers);
    }
    if (JSON.stringify(next) === JSON.stringify(this.mapCatalog)) return;
    this.mapCatalog = next;
    this.ctx.emit("style/sources");
  }
}