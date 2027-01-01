import { ref } from "vue";
import zhLocale from "./locales/zh.json";

/**
 * Vue 版多语言状态与词典。
 * 词典完整复用 React 版 src/locales/zh/translation.json（外加 Vue 版新增文案），
 * 与 React 版 src/i18n.ts 一样通过 supportedLanguages 暴露可选语言，当前内置简体中文。
 */
export const supportedLanguages = {
  zh: "简体中文",
} as const;

export type SupportedLanguage = keyof typeof supportedLanguages;

/** 简体中文词典（与 React 版 translation.json 保持同 key / 同译文，并保留 Vue 新增文案）。 */
export const zh: Record<string, string> = zhLocale as Record<string, string>;

const locales: Record<SupportedLanguage, Record<string, string>> = { zh };

/** 当前界面语言（响应式 ref，切换后依赖 t() 的模板会重新渲染）。 */
export const locale = ref<SupportedLanguage>("zh");

/** 当前语言代码。 */
export function getLanguage(): SupportedLanguage {
  return locale.value;
}

/** 切换界面语言；仅接受 supportedLanguages 中登记的语言。 */
export function setLanguage(language: string): boolean {
  if (!(language in supportedLanguages)) return false;
  locale.value = language as SupportedLanguage;
  return true;
}

/**
 * 按当前语言读取文案；缺省回退为 key 本身（与 React 版 i18next fallback 行为一致）。
 * 可选 params 会把文案中的 `{name}` 占位符替换为对应值（用于计数类动态文案）。
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const template = locales[locale.value]?.[key] ?? zh[key] ?? key;
  if (!params) return template;
  return template.replace(/\{\{?(\w+)\}\}?/g, (placeholder, name: string) => (
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : placeholder
  ));
}
