import { ref } from "vue";

/**
 * 地图编辑器界面主题（浅色 / 深色）。
 * 主题保存在 localStorage（与布局、文档站主题一致的持久化体验），
 * 通过 <html data-theme="..."> 驱动 @maputnik/vue-ui 与应用外壳的 CSS 变量。
 */
export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "maputnik:vue:theme";
export const theme = ref<ThemeMode>("light");

let initialized = false;

function storedTheme(): ThemeMode | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === "dark" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): ThemeMode {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

function currentDocumentTheme(): ThemeMode | null {
  if (typeof document === "undefined") return null;
  const value = document.documentElement.dataset.theme;
  return value === "dark" || value === "light" ? value : null;
}

/** 把主题应用到 <html>，并同步 color-scheme 供原生控件使用。 */
export function applyTheme(mode: ThemeMode): void {
  theme.value = mode;
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
  }
}

/** 惰性初始化：优先读取持久化偏好，其次沿用 index.html 预置主题，最后跟随系统。 */
export function initTheme(): ThemeMode {
  if (!initialized) {
    initialized = true;
    applyTheme(storedTheme() ?? currentDocumentTheme() ?? systemTheme());
  }
  return theme.value;
}

export function setTheme(mode: ThemeMode): void {
  applyTheme(mode);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // 隐私模式等禁用 localStorage 时仍然可以切换当前会话主题
  }
}

export function toggleTheme(): void {
  setTheme(theme.value === "dark" ? "light" : "dark");
}

/** 仅测试使用：重置初始化状态。 */
export function resetThemeForTests(): void {
  initialized = false;
  theme.value = "light";
  if (typeof document !== "undefined") {
    delete document.documentElement.dataset.theme;
    document.documentElement.style.colorScheme = "";
  }
}

export function useTheme() {
  initTheme();
  return { theme, toggleTheme, setTheme };
}
