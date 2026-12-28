/**
 * 计算顶部工具栏可完整显示的条目数量（与 React 版 src/libs/toolbarLayout.ts 相同语义）：
 * 空间不足时为溢出菜单按钮预留宽度，并按优先级从高到低保留可见条目。
 */
export function calculateVisibleToolbarCount(
  itemWidths: readonly number[],
  availableWidth: number,
  menuButtonWidth: number,
): number {
  if (itemWidths.length === 0 || availableWidth <= 0) {
    return itemWidths.length;
  }

  let totalWidth = 0;
  for (const width of itemWidths) {
    totalWidth += width;
  }

  // 尚未完成布局测量（如无布局引擎的测试 DOM）时默认全部显示。
  if (totalWidth <= 0) {
    return itemWidths.length;
  }

  if (totalWidth <= availableWidth) {
    return itemWidths.length;
  }

  const budget = Math.max(0, availableWidth - Math.max(0, menuButtonWidth));
  let used = 0;
  let visibleCount = 0;
  for (const width of itemWidths) {
    if (used + width > budget) {
      break;
    }
    used += width;
    visibleCount += 1;
  }

  return visibleCount;
}