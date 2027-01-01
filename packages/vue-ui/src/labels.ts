import { capitalize } from "@maputnik/core";
import { t } from "./i18n";

/** 枚举值标签：首字母大写后查词典，未收录时回退原值。 */
export function enumOptionLabel(value: string): string {
  return t(capitalize(value));
}

/** 图层类型标签：按 React 版 startCase 规则格式化后查词典。 */
export function formatLayerType(type: string): string {
  const label = type
    .split("-")
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return t(label);
}
