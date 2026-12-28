import { emptyStyle, ensureStyleValidity } from "./style";
import type { StyleSpecificationWithId } from "./types";

/** 从地址栏 `?style=<url>` 取出初始样式 URL 并移除该参数（对应 React libs/urlopen.ts）。 */
export function getStyleUrlFromAddressbarAndRemoveItIfNeeded(): string | null {
  const initialUrl = new URL(window.location.href);
  const styleUrl = initialUrl.searchParams.get("style");
  if (styleUrl) {
    initialUrl.searchParams.delete("style");
    window.history.replaceState({}, document.title, initialUrl.toString());
  }
  return styleUrl;
}

/** 从 URL 加载样式并规整；失败时返回安全空样式。 */
export async function loadStyleUrl(styleUrl: string, fetchImpl: typeof fetch = fetch): Promise<StyleSpecificationWithId> {
  try {
    const response = await fetchImpl(styleUrl, {
      mode: "cors",
      credentials: "same-origin",
    });
    const body = await response.json();
    return ensureStyleValidity(body);
  } catch {
    console.warn("Could not fetch default style: " + styleUrl);
    return emptyStyle;
  }
}

export enum UrlErrorType {
  None,
  EmptyHttpsProtocol,
  EmptyHttpOrHttpsProtocol,
  CorsError,
}

function getProtocolSafe(url: string): { protocol?: string; isLocal?: boolean } {
  try {
    const urlObj = new URL(url);
    const { protocol, hostname } = urlObj;
    const isLocal = /^(localhost|\[::1\]|127(.[0-9]{1,3}){3})/i.test(hostname);
    return { protocol, isLocal };
  } catch {
    return {};
  }
}

/** 校验输入 URL 的协议可用性（允许以 `/` 开头的站内相对路径，不允许 `//host`）。 */
export function validateUrl(url?: string): UrlErrorType {
  if (!url) return UrlErrorType.None;
  if (url.startsWith("/") && !url.startsWith("//")) return UrlErrorType.None;

  const { protocol, isLocal } = getProtocolSafe(url);
  // SSR / 测试等非浏览器环境没有 location 时按 http 页面处理
  const pageProtocol = typeof window !== "undefined" && window.location ? window.location.protocol : "http:";
  const isSsl = pageProtocol === "https:";

  if (!protocol && isSsl) return UrlErrorType.EmptyHttpsProtocol;
  if (!protocol) return UrlErrorType.EmptyHttpOrHttpsProtocol;
  if (protocol === "http:" && isSsl && !isLocal) return UrlErrorType.CorsError;
  return UrlErrorType.None;
}