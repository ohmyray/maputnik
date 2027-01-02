<script setup lang="ts">
import { computed } from "vue";
import type { FieldSpec } from "@maputnik/core";
import { t } from "../i18n";

/**
 * 字段文档渲染（对应 React 版 Doc.tsx）：
 * 渲染 doc 说明、枚举值说明、SDK 支持表与 Learn more 链接。
 * 这里只做轻量内联 Markdown 解析（链接/行内代码/加粗），不引入额外 Markdown 依赖。
 */
type PlainToken = { type: "text" | "code" | "strong"; text: string };
type InlineToken = PlainToken | { type: "link"; href: string; children: PlainToken[] };

const props = defineProps<{
  fieldSpec?: FieldSpec;
  /** 本地化文档覆盖（用于空态等不适合直接展示 style-spec 英文原文的场景）。 */
  docOverride?: string;
}>();

const INLINE_PATTERN = /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*/g;
const INLINE_PATTERN_NO_LINKS = /`([^`]+)`|\*\*([^*]+)\*\*/g;

function parseInline(text: string, allowLinks = true): InlineToken[] {
  const tokens: InlineToken[] = [];
  let lastIndex = 0;
  const pattern = allowLinks ? INLINE_PATTERN : INLINE_PATTERN_NO_LINKS;
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) {
      tokens.push({ type: "text", text: text.slice(lastIndex, match.index) });
    }
    if (allowLinks && match[1] !== undefined && match[2] !== undefined) {
      tokens.push({ type: "link", href: match[2], children: parseInline(match[1], false) as PlainToken[] });
    } else if (allowLinks && match[3] !== undefined) {
      tokens.push({ type: "code", text: match[3] });
    } else if (allowLinks && match[4] !== undefined) {
      tokens.push({ type: "strong", text: match[4] });
    } else if (!allowLinks && match[1] !== undefined) {
      tokens.push({ type: "code", text: match[1] });
    } else if (!allowLinks && match[2] !== undefined) {
      tokens.push({ type: "strong", text: match[2] });
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    tokens.push({ type: "text", text: text.slice(lastIndex) });
  }
  return tokens;
}

const doc = computed(() => {
  if (typeof props.docOverride === "string") return props.docOverride;
  return typeof props.fieldSpec?.doc === "string" ? props.fieldSpec.doc : "";
});
const docTokens = computed(() => parseInline(doc.value));

const valueEntries = computed<Array<{ key: string; doc: string }>>(() => {
  const values = props.fieldSpec?.values;
  if (!values || Array.isArray(values) || typeof values !== "object") return [];
  return Object.entries(values).map(([key, value]) => ({
    key,
    doc: typeof (value as any)?.doc === "string" ? (value as any).doc : "",
  }));
});

const SDK_HEADERS = [
  { key: "js", label: "JS" },
  { key: "android", label: "Android" },
  { key: "ios", label: "iOS" },
] as const;

const SDK_STATUS_KEYS = new Set(["no", "supported", "wontfix"]);

const sdkRows = computed<Array<{ key: string; cells: Array<{ text: string; href?: string }> }>>(() => {
  const support = props.fieldSpec?.["sdk-support"];
  if (!support || typeof support !== "object" || Array.isArray(support)) return [];
  return Object.entries(support).map(([key, value]) => ({
    key,
    cells: SDK_HEADERS.map(header => {
      const raw = value && typeof value === "object" && Object.prototype.hasOwnProperty.call(value, header.key)
        ? String((value as Record<string, unknown>)[header.key])
        : "no";
      if (raw.toLowerCase().startsWith("https://")) {
        return { text: `#${raw.split("/").pop()}`, href: raw };
      }
      return { text: SDK_STATUS_KEYS.has(raw) ? t(raw) : raw };
    }),
  }));
});

const learnMore = computed(() => {
  const url = props.fieldSpec?.docUrl;
  const text = props.fieldSpec?.docUrlLinkText;
  return typeof url === "string" && typeof text === "string" && url && text
    ? { url, text }
    : undefined;
});
</script>

<template>
  <div v-if="doc || valueEntries.length || sdkRows.length || learnMore" class="mut-spec-doc">
    <div v-if="doc" class="mut-spec-doc__doc" data-wd-key="spec-field-doc">
      <template v-for="(token, index) in docTokens" :key="index">
        <a v-if="token.type === 'link'" :href="token.href" target="_blank" rel="noreferrer">
          <template v-for="(child, childIndex) in token.children" :key="childIndex">
            <code v-if="child.type === 'code'">{{ child.text }}</code>
            <strong v-else-if="child.type === 'strong'">{{ child.text }}</strong>
            <template v-else>{{ child.text }}</template>
          </template>
        </a>
        <code v-else-if="token.type === 'code'">{{ token.text }}</code>
        <strong v-else-if="token.type === 'strong'">{{ token.text }}</strong>
        <template v-else>{{ token.text }}</template>
      </template>
    </div>
    <ul v-if="valueEntries.length" class="mut-spec-doc__values">
      <li v-for="entry in valueEntries" :key="entry.key">
        <code>{{ JSON.stringify(entry.key) }}</code>
        <div>{{ entry.doc }}</div>
      </li>
    </ul>
    <div v-if="sdkRows.length" class="mut-spec-doc__sdk-support">
      <table class="mut-spec-doc__sdk-support__table">
        <thead>
          <tr>
            <th></th>
            <th v-for="header in SDK_HEADERS" :key="header.key">{{ header.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in sdkRows" :key="row.key">
            <td>{{ t(row.key) }}</td>
            <td v-for="(cell, index) in row.cells" :key="index">
              <a v-if="cell.href" :href="cell.href" target="_blank" rel="noreferrer">{{ cell.text }}</a>
              <template v-else>{{ cell.text }}</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="learnMore" class="mut-spec-doc__learn-more">
      <a :href="learnMore.url" target="_blank" rel="noreferrer">{{ learnMore.text }}</a>
    </div>
  </div>
</template>
