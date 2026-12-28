import type { MappedError, StyleSpecificationWithId } from "@maputnik/core";
import type { SpecService } from "./spec-service";
import type { StyleService } from "./style-service";

export interface StyleChangedEvent {
  style: StyleSpecificationWithId;
  /** 剔除非法属性后可直接交给地图渲染的样式；无校验错误时为 undefined */
  dirtyStyle: StyleSpecificationWithId | undefined;
  errors: MappedError[];
  selectedLayerIndex: number;
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * 向 Cordis 注册 Maputnik 的服务与事件类型：
 * `ctx.style` 负责样式状态与图层命令，`ctx.spec` 负责样式规范与动态字体/图标列表。
 */
declare module "@cordisjs/core" {
  interface Context {
    style: StyleService;
    spec: SpecService;
  }

  // Cordis 的 Events 声明带 `in C` 泛型参数，这里按同样签名扩展（C 仅用于类型参数约束）
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface Events<in C extends Context = Context> {
    /** 样式、校验结果或选中图层发生变化 */
    "style/changed"(payload: StyleChangedEvent): void;
    /** 选中的图层索引变化（-1 表示未选中） */
    "style/selection"(index: number): void;
    /** 撤销/重做可用状态变化 */
    "style/history"(state: HistoryState): void;
    /** 撤销/重做时生成的 diff 说明信息（对应 React AppMessagePanel infos） */
    "style/infos"(messages: string[]): void;
    /** 源的 vector_layers 目录（用于 source-layer 与过滤器补全）更新 */
    "style/sources"(): void;
    /** 样式规范里的字体 / 图标列表变化 */
    "spec/changed"(): void;
  }
}