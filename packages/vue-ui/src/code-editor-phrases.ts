import { t } from "./i18n";

/**
 * CodeMirror 6 内置 UI 短语（折叠 gutter、搜索面板、诊断栏、补全提示）。
 * 通过 EditorState.phrases 注入，避免中文界面出现英文 aria-label / title。
 */
const EDITOR_PHRASE_KEYS = [
  "Fold line",
  "Unfold line",
  "Folded lines",
  "Unfolded lines",
  "folded code",
  "unfold",
  "to",
  "Control character",
  "close",
  "Diagnostics",
  "No diagnostics",
  "Completions",
  "Go to line",
  "go",
  "current match",
  "on line",
  "replaced $ matches",
  "replaced match on line $",
  "Selection deleted",
  "Find",
  "Replace",
  "next",
  "previous",
  "all",
  "match case",
  "regexp",
  "by word",
  "replace",
  "replace all",
] as const;

export function codeEditorPhrases(): Record<string, string> {
  const phrases: Record<string, string> = {};
  for (const key of EDITOR_PHRASE_KEYS) {
    phrases[key] = t(key);
  }
  return phrases;
}

export { EDITOR_PHRASE_KEYS };
