<script lang="ts">
import { defineComponent, h } from "vue";

/**
 * 将文本按查询词切分为普通文本与高亮 mark 节点（大小写不敏感），
 * 用于图层/属性/数据源筛选结果的命中提示。
 * 使用无包裹节点的渲染函数，避免额外 span 改变原有 DOM 结构与 textContent。
 */
export default defineComponent({
  name: "HighlightText",
  props: {
    text: { type: [String, Number], default: "" },
    query: { type: String, default: "" },
  },
  setup(props) {
    return () => {
      const text = String(props.text ?? "");
      const query = (props.query ?? "").trim();
      if (!text || !query) return text;
      const lowerText = text.toLowerCase();
      const lowerQuery = query.toLowerCase();
      const nodes: Array<string | ReturnType<typeof h>> = [];
      let cursor = 0;
      let index = lowerText.indexOf(lowerQuery, cursor);
      while (index !== -1) {
        if (index > cursor) nodes.push(text.slice(cursor, index));
        nodes.push(h("mark", { key: `mark-${index}`, class: "mut-highlight__match" }, text.slice(index, index + query.length)));
        cursor = index + query.length;
        index = lowerText.indexOf(lowerQuery, cursor);
      }
      if (cursor < text.length) nodes.push(text.slice(cursor));
      return nodes.length ? nodes : text;
    };
  },
});
</script>
