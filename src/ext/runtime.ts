/**
 * Bridge to the desktop host.
 *
 * The host serves this page from its own origin (mygo://localhost or
 * http://mygo.localhost), where unknown paths fall back to index.html, so the
 * API cannot live there. Instead the host opens the window with
 * `?api=<base>&token=<token>` pointing at a loopback server.
 */

export type DesktopRuntime = {
  apiBase: string,
  token: string,
};

/** Raised when the loopback API answers with a non-2xx status. */
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let runtime: DesktopRuntime | null = null;

/** Parses the credentials out of a `location.search`, without touching the DOM. */
export function parseDesktopParams(search: string): DesktopRuntime | null {
  const params = new URLSearchParams(search);
  const apiBase = params.get("api");
  const token = params.get("token");
  if (!apiBase || !token) {
    return null;
  }
  return { apiBase: apiBase.replace(/\/+$/, ""), token };
}

/** Where the credentials live between reloads of the same window. */
const SESSION_KEY = "maputnik:desktop";

/**
 * Reads the host credentials from the window URL and drops them from the
 * address bar, so copying the link does not leak the session token. They are
 * kept in sessionStorage instead, so reloading the page keeps working.
 */
export function initDesktopRuntime(): DesktopRuntime | null {
  if (typeof window === "undefined") {
    return null;
  }
  const fromUrl = parseDesktopParams(window.location.search);
  if (!fromUrl) {
    runtime = readSession();
    return runtime;
  }

  runtime = fromUrl;
  writeSession(fromUrl);

  const remaining = new URLSearchParams(window.location.search);
  remaining.delete("api");
  remaining.delete("token");
  const search = remaining.toString();
  const url = `${window.location.pathname}${search ? `?${search}` : ""}${window.location.hash}`;
  window.history.replaceState(window.history.state, "", url);
  return runtime;
}

function writeSession(credentials: DesktopRuntime): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(credentials));
  } catch {
    // Storage can be unavailable; the URL credentials still work for this load.
  }
}

function readSession(): DesktopRuntime | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<DesktopRuntime>;
    if (typeof parsed.apiBase !== "string" || typeof parsed.token !== "string") {
      return null;
    }
    return { apiBase: parsed.apiBase, token: parsed.token };
  } catch {
    return null;
  }
}

/** Returns the host credentials, or null when running as a plain web app. */
export function desktopRuntime(): DesktopRuntime | null {
  return runtime;
}

export function isDesktopHost(): boolean {
  return runtime !== null;
}

/** Calls the loopback API with the session token attached. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const current = runtime;
  if (!current) {
    throw new ApiError("not running in the desktop host", 0);
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${current.token}`);
  const response = await fetch(`${current.apiBase}${path}`, { ...init, headers });
  const body = await response.json().catch(() => null) as unknown;
  if (!response.ok) {
    const code = readErrorCode(body);
    throw new ApiError(code ?? response.statusText, response.status);
  }
  return body as T;
}

function readErrorCode(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return undefined;
  }
  const error = (body as { error?: { code?: string } }).error;
  return error?.code;
}
