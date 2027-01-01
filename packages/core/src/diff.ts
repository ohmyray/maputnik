import { diff } from "@maplibre/maplibre-gl-style-spec";

function formatDiffValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatDiffCommand(command: string, args: unknown[]): string {
  if (command === "addLayer") {
    const layer = args[0] as { id?: unknown } | null | undefined;
    const id = layer && typeof layer === "object" && typeof layer.id === "string"
      ? layer.id
      : formatDiffValue(layer);
    const beforeId = typeof args[1] === "string" && args[1] ? ` before ${args[1]}` : "";
    return id ? `${command} ${id}${beforeId}` : command;
  }
  if (command === "addSource" || command === "removeSource" || command === "removeLayer") {
    const id = formatDiffValue(args[0]);
    return id ? `${command} ${id}` : command;
  }
  const formatted = args.map(formatDiffValue).filter(part => part !== "");
  return formatted.length === 0 ? command : `${command} ${formatted.join(" ")}`;
}

function diffMessages(beforeStyle: any, afterStyle: any): string[] {
  try {
    const changes = diff(beforeStyle, afterStyle);
    return changes.map(cmd => formatDiffCommand(cmd.command, cmd.args ?? []));
  } catch {
    return [];
  }
}

/** 撤销时的样式差异说明（对应 React libs/diffmessage.ts）。 */
export function undoMessages(beforeStyle: any, afterStyle: any): string[] {
  return diffMessages(beforeStyle, afterStyle).map(message => "Undo " + message);
}

/** 重做时的样式差异说明。 */
export function redoMessages(beforeStyle: any, afterStyle: any): string[] {
  return diffMessages(beforeStyle, afterStyle).map(message => "Redo " + message);
}