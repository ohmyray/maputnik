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
    if (typeof urlAPI.revokeObjectURL === "function") urlAPI.revokeObjectURL(href);
  }
}