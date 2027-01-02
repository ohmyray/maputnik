<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { TransactionSpec } from "@codemirror/state";
import { EditorState, Compartment } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { json, jsonParseLinter } from "@codemirror/lang-json";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { oneDark } from "@codemirror/theme-one-dark";
import { formatJsonForEditor, lintByType } from "@maputnik/core";
import type { FieldSpec, LintType, TextDiagnostic } from "@maputnik/core";
import { codeEditorPhrases } from "../code-editor-phrases";
import { formatJsonSyntaxError, formatStyleErrorMessage } from "../style-error";

/**
 * JSON / 表达式代码编辑器（CodeMirror 6 封装，对应 React 版 InputJson.tsx）。
 * 语义校验（lintByType）来自 @maputnik/core，本组件只负责把它接到 CodeMirror 的诊断上。
 */
const props = withDefaults(defineProps<{
  modelValue?: unknown;
  lintType?: LintType;
  fieldSpec?: FieldSpec;
  optional?: boolean;
  ariaLabel?: string;
}>(), {
  lintType: "json",
  optional: false,
  ariaLabel: "JSON editor",
});

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
  (e: "focus"): void;
  (e: "blur"): void;
}>();

const host = ref<HTMLDivElement | null>(null);
let view: EditorView | undefined;
let prevValue = "";
let editing = false;
let cancelNextChange = false;
const highlightCompartment = new Compartment();
const ariaLabelCompartment = new Compartment();
let themeObserver: MutationObserver | undefined;

function isDarkTheme(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
}

function syncHighlightTheme() {
  if (!view) return;
  view.dispatch({
    effects: highlightCompartment.reconfigure(isDarkTheme() ? oneDark : []),
  });
}

function toDiagnostics(list: TextDiagnostic[]): Diagnostic[] {
  return list.map(item => ({
    from: item.from,
    to: Math.max(item.to, item.from),
    severity: item.severity,
    message: formatStyleErrorMessage(item.message),
  }));
}

function runLinter(target: EditorView): Diagnostic[] {
  const text = target.state.doc.toString();
  if (props.optional && text.trim() === "") return [];
  const jsonErrors = jsonParseLinter()(target);
  if (jsonErrors.length > 0) {
    return jsonErrors.map(error => ({ ...error, message: formatJsonSyntaxError(error.message) }));
  }
  return toDiagnostics(lintByType(text, props.lintType, props.fieldSpec));
}

function handleDocChanged(text: string) {
  if (cancelNextChange) {
    cancelNextChange = false;
    prevValue = text;
    return;
  }
  if (prevValue === text) return;
  prevValue = text;

  if (props.optional && text.trim() === "") {
    emit("update:modelValue", undefined);
    return;
  }
  try {
    emit("update:modelValue", JSON.parse(text));
  } catch {
    // JSON 语法错误由 CodeMirror 的 JSON linter 展示，等用户修正后再提交
  }
}

onMounted(() => {
  if (!host.value) return;
  prevValue = formatJsonForEditor(props.modelValue);
  view = new EditorView({
    doc: prevValue,
    extensions: [
      basicSetup,
      json(),
      EditorState.tabSize.of(2),
      EditorState.phrases.of(codeEditorPhrases()),
      EditorView.theme({
        "&": { fontSize: "12px", backgroundColor: "var(--mut-bg)", color: "var(--mut-text)" },
        ".cm-editor": { height: "100%" },
        ".cm-gutters": {
          backgroundColor: "var(--mut-bg-subtle)",
          color: "var(--mut-text-faint)",
          border: "none",
          borderRight: "1px solid var(--mut-border)",
        },
        ".cm-activeLine": { backgroundColor: "var(--mut-bg-muted)" },
        ".cm-activeLineGutter": { backgroundColor: "var(--mut-bg-muted)" },
        ".cm-content": { caretColor: "var(--mut-accent-fg)" },
        "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
          backgroundColor: "var(--mut-selection)",
        },
        "&.cm-focused": { outline: "none" },
      }),
      highlightCompartment.of(isDarkTheme() ? oneDark : []),
      ariaLabelCompartment.of(EditorView.contentAttributes.of({ "aria-label": props.ariaLabel })),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          handleDocChanged(update.state.doc.toString());
        }
        if (update.focusChanged) {
          editing = update.view.hasFocus;
          if (editing) emit("focus");
          else emit("blur");
        }
      }),
      lintGutter(),
      linter(runLinter),
    ],
    parent: host.value,
  });
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    themeObserver = new MutationObserver(() => syncHighlightTheme());
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }
});

watch(() => props.ariaLabel, (label) => {
  view?.dispatch({
    effects: ariaLabelCompartment.reconfigure(EditorView.contentAttributes.of({ "aria-label": label })),
  });
});

watch(() => props.modelValue, (next) => {
  if (!view || editing) return;
  const text = formatJsonForEditor(next);
  if (view.state.doc.toString() === text) {
    prevValue = text;
    return;
  }
  cancelNextChange = true;
  prevValue = text;
  const transaction: TransactionSpec = {
    changes: { from: 0, to: view.state.doc.length, insert: text },
  };
  view.dispatch(transaction);
});

onBeforeUnmount(() => {
  themeObserver?.disconnect();
  themeObserver = undefined;
  view?.destroy();
  view = undefined;
});
</script>

<template>
  <div class="mut-json-editor" data-wd-key="json-editor">
    <div
      ref="host"
      class="mut-json-editor__host"
      role="group"
      :aria-label="ariaLabel"
    ></div>
  </div>
</template>