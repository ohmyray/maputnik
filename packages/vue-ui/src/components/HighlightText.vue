<script setup lang="ts">
import { computed } from "vue";

/**
 * 将文本按查询词切分为普通片段与高亮片段（大小写不敏感），
 * 用于图层/属性/数据源筛选结果的命中提示；不改变 textContent。
 */
const props = withDefaults(defineProps<{
  text?: string | number;
  query?: string;
}>(), {
  text: "",
  query: "",
});

const parts = computed<Array<{ text: string; match: boolean }>>(() => {
  const text = String(props.text ?? "");
  const query = (props.query ?? "").trim();
  if (!text || !query) return [{ text, match: false }];
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const result: Array<{ text: string; match: boolean }> = [];
  let cursor = 0;
  let index = lowerText.indexOf(lowerQuery, cursor);
  while (index !== -1) {
    if (index > cursor) result.push({ text: text.slice(cursor, index), match: false });
    result.push({ text: text.slice(index, index + query.length), match: true });
    cursor = index + query.length;
    index = lowerText.indexOf(lowerQuery, cursor);
  }
  if (cursor < text.length) result.push({ text: text.slice(cursor), match: false });
  return result.length ? result : [{ text, match: false }];
});
</script>

<template>
  <span class="mut-highlight"><template v-for="(part, index) in parts" :key="index"><mark v-if="part.match" class="mut-highlight__match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></span>
</template>
