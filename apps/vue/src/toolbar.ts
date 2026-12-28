export type ToolbarItemKind = "action" | "link" | "view" | "language";

export interface ToolbarItem {
  id: string;
  kind: ToolbarItemKind;
  /** React 兼容的 data-wd-key（React 版工具栏入口使用 nav:* 键名）。 */
  wdKey: string;
  label?: string;
  title?: string;
  href?: string;
  run?: () => void;
}