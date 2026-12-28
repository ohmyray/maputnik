<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { TransactionSpec } from "@codemirror/state";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { json, jsonParseLinter } from "@codemirror/lang-json";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { formatJsonForEditor, lintByType } from "@maputnik/core";
import type { FieldSpec, LintType, TextDiagnostic } from "@maputnik/core";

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

function toDiagnostics(list: TextDiagnostic[]): Diagnostic[] {
  return list.map(item => ({
    from: item.from,
    to: Math.max(item.to, item.from),
    severity: item.severity,
    message: item.message,
  }));
}

function runLinter(target: EditorView): Diagnostic[] {
  const text = target.state.doc.toString();
  if (props.optional && text.trim() === "") return [];
  const jsonErrors = jsonParseLinter()(target);
  if (jsonErrors.length > 0) return jsonErrors;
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
      EditorView.theme({
        "&": { fontSize: "12px", backgroundColor: "#ffffff", color: "#1f2933" },
        ".cm-editor": { height: "100%" },
        ".cm-gutters": { backgroundColor: "#f6f8fa", color: "#8c959f", border: "none" },
        ".cm-activeLine": { backgroundColor: "#f2f6ff" },
        ".cm-activeLineGutter": { backgroundColor: "#e8efff" },
        "&.cm-focused": { outline: "none" },
      }),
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