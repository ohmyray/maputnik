import { Service } from "cordis";
import type { Context } from "cordis";
import { shallowReactive } from "vue";
import type { Component } from "vue";
import type { FieldSpec, StyleLayer } from "@maputnik/core";

export type PanelArea = "left" | "center" | "right";

export interface PanelContribution {
  id: string;
  area: PanelArea;
  title: string;
  order?: number;
  component: Component;
  props?: Record<string, unknown>;
}

export interface ToolbarItemContribution {
  id: string;
  title: string;
  order?: number;
  component: Component;
}

export interface EditorGroupContribution {
  id: string;
  title: string;
  order?: number;
  /** 仅在返回 true 的图层上显示该扩展分组 */
  when?: (layer: StyleLayer) => boolean;
  component: Component;
  props?: (layer: StyleLayer) => Record<string, unknown>;
}

export interface ExpressionPresetContribution {
  id: string;
  title: string;
  description?: string;
  /** 仅在返回 true 的属性规范上显示该预设（避免给不兼容类型生成非法表达式） */
  supports?: (fieldSpec: FieldSpec) => boolean;
  /** 根据当前属性规范生成一个表达式值 */
  build: (fieldSpec: FieldSpec) => any;
}

declare module "@cordisjs/core" {
  interface Context {
    ui: UiService;
  }
}

function removeById<T extends { id: string }>(list: T[], id: string): () => void {
  return () => {
    const idx = list.findIndex(item => item.id === id);
    if (idx >= 0) list.splice(idx, 1);
  };
}

/**
 * UiService（`ctx.ui`）：Vue 版的 UI 扩展点注册表。
 * 各个面板（图层列表、图层编辑器、地图预览…）、工具栏按钮、图层编辑器扩展分组、
 * 表达式预设都以 Cordis 插件的形式向这里注册，从而做到“装配即插件”。
 */
export class UiService extends Service {
  panels = shallowReactive<PanelContribution[]>([]);
  toolbarItems = shallowReactive<ToolbarItemContribution[]>([]);
  editorGroups = shallowReactive<EditorGroupContribution[]>([]);
  expressionPresets = shallowReactive<ExpressionPresetContribution[]>([]);

  constructor(ctx: Context) {
    super(ctx, "ui", true);
    this.config = {};
  }

  panelsIn(area: PanelArea): PanelContribution[] {
    return this.panels
      .filter(panel => panel.area === area)
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  }

  sortedToolbarItems(): ToolbarItemContribution[] {
    return this.toolbarItems.slice().sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  }

  sortedEditorGroups(layer: StyleLayer): EditorGroupContribution[] {
    return this.editorGroups
      .filter(group => !group.when || group.when(layer))
      .slice()
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  }

  registerPanel(panel: PanelContribution): () => void {
    this.panels.push(panel);
    return removeById(this.panels, panel.id);
  }

  registerToolbarItem(item: ToolbarItemContribution): () => void {
    this.toolbarItems.push(item);
    return removeById(this.toolbarItems, item.id);
  }

  registerEditorGroup(group: EditorGroupContribution): () => void {
    this.editorGroups.push(group);
    return removeById(this.editorGroups, group.id);
  }

  registerExpressionPreset(preset: ExpressionPresetContribution): () => void {
    this.expressionPresets.push(preset);
    return removeById(this.expressionPresets, preset.id);
  }
}