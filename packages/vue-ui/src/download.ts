/** 在浏览器中触发文本文件下载（Blob + 临时 `<a download>`）。 */
export function downloadText(filename: string, content: string, mimeType = "text/plain"): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const urlAPI = typeof URL !== "undefined" ? URL : undefined;
  if (!urlAPI || typeof urlAPI.createObjectURL !== "function") return;
  const href = urlAPI.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    // 延迟释放 object URL，避免 Safari/Firefox 在下载真正开始前就撤销 URL 导致下载失败。
    const revoke = () => {
      if (typeof urlAPI.revokeObjectURL === "function") urlAPI.revokeObjectURL(href);
    };
    if (typeof setTimeout === "function") setTimeout(revoke, 0);
    else revoke();
  }
}