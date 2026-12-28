import { diff } from "@maplibre/maplibre-gl-style-spec";

function diffMessages(beforeStyle: any, afterStyle: any): string[] {
  try {
    const changes = diff(beforeStyle, afterStyle);
    return changes.map(cmd => `${cmd.command} ${cmd.args.join(" ")}`);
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