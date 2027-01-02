import { formatStyleErrorMessage } from "@maputnik/vue-ui";

type Translate = (key: string, params?: Record<string, string | number>) => string;

const AJAX_ERROR = /^AJAXError:\s*(.*?)\s*\((\d+)\):\s*(.+)$/i;
const FAILED_FETCH = /^Failed to fetch(?:\s+(.+))?$/i;

/**
 * 把 MapLibre / Mapbox GL JS 的常见网络与瓦片加载错误折算为可读中文提示，
 * 同时保留 HTTP 状态码与请求 URL；样式校验类错误复用 vue-ui 的本地化规则；
 * 无法识别的错误原样返回，避免丢失真实诊断信息。
 *
 * 覆盖的原始形态：
 * - `AJAXError: Failed to fetch (0): <url>`（MapLibre 网络失败，状态码 0）
 * - `AJAXError: Not Found (404): <url>` / `Forbidden (403)` / `Internal Server Error (500)` 等
 * - `Failed to fetch`（Mapbox 1.13 裸错误）与 `Failed to fetch <url>`（Mapbox v3）
 */
export function formatMapErrorText(
  message: string | null | undefined,
  translate: Translate,
): string {
  const raw = String(message ?? "").trim();
  if (!raw) return "";

  const ajax = AJAX_ERROR.exec(raw);
  if (ajax) {
    const status = Number(ajax[2]);
    const url = ajax[3].trim();
    if (status === 0) return translate("Network request failed: {url}", { url });
    if (status === 401 || status === 403) {
      return translate("Access denied (HTTP {status}): {url}", { status, url });
    }
    if (status === 404) {
      return translate("Resource not found (HTTP {status}): {url}", { status, url });
    }
    if (status === 429) {
      return translate("Too many requests (HTTP {status}): {url}", { status, url });
    }
    if (status >= 500) {
      return translate("Server error (HTTP {status}): {url}", { status, url });
    }
    return translate("Resource request failed (HTTP {status}): {url}", { status, url });
  }

  const failedFetch = FAILED_FETCH.exec(raw);
  if (failedFetch) {
    const url = failedFetch[1]?.trim();
    return url
      ? translate("Network request failed: {url}", { url })
      : translate("Network request failed");
  }

  return formatStyleErrorMessage(raw, translate);
}
