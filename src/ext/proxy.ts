/**
 * Proxy rules: the editor asks the host's engine which requests to route, then
 * rewrites those URLs to the loopback proxy.
 *
 * Matching mirrors `mygo/internal/proxy`: ordered, first match wins, so the
 * page and the host agree on which rule applies.
 */

import { apiFetch, desktopRuntime } from "./runtime";

export type MatchType = "prefix" | "host" | "glob" | "regex";

/** How a request is used, so a rule can apply to tiles only, for instance. */
export type ResourceKind = "style" | "tiles" | "sprites" | "glyphs" | "";

export type ProxyRule = {
  id: string,
  name: string,
  enabled: boolean,
  scope: string,
  match: { type: MatchType, value: string },
  target: { kind?: string, baseURL: string, stripPrefix?: boolean, replacePrefix?: string },
  headers?: { set?: Record<string, string>, remove?: string[] },
  query?: { set?: Record<string, string>, remove?: string[] },
  timeoutMs?: number,
};

let rules: ProxyRule[] = [];
let loaded = false;

/** Fetches the rules once, so matching can happen synchronously per request. */
export async function ensureProxyRules(): Promise<void> {
  if (loaded || !desktopRuntime()) {
    return;
  }
  try {
    const body = await apiFetch<{ rules?: ProxyRule[] }>("/api/proxy/rules");
    rules = body.rules ?? [];
    loaded = true;
  } catch {
    // No rules reachable: the editor keeps loading everything directly.
  }
}

/** Replaces the cached rules after the settings page saved them. */
export function setProxyRules(next: ProxyRule[]): void {
  rules = next;
  loaded = true;
}

export function currentProxyRules(): ProxyRule[] {
  return rules;
}

/** Maps MapLibre's resource type onto the scope names the rules use. */
export function resourceKind(resourceType?: string): ResourceKind {
  switch (resourceType) {
    case "Style":
      return "style";
    case "Source":
    case "Tiles":
      return "tiles";
    case "Glyphs":
      return "glyphs";
    case "SpriteImage":
    case "SpriteJSON":
      return "sprites";
    default:
      return "";
  }
}

export function matchProxyRule(url: string, resource: ResourceKind = ""): ProxyRule | null {
  for (const rule of rules) {
    if (!rule.enabled || !scopeMatches(rule.scope, resource)) {
      continue;
    }
    if (urlMatches(rule.match, url)) {
      return rule;
    }
  }
  return null;
}

/**
 * Returns the loopback URL to fetch instead, or null when no rule applies. The
 * session token travels in the query so tile requests need no preflight.
 */
export function proxyURLFor(url: string, resource: ResourceKind = ""): string | null {
  const rule = matchProxyRule(url, resource);
  const runtime = desktopRuntime();
  if (!rule || !runtime) {
    return null;
  }
  const query = new URLSearchParams({ rule: rule.id, url, token: runtime.token });
  return `${runtime.apiBase}/proxy?${query.toString()}`;
}

function scopeMatches(scope: string, resource: ResourceKind): boolean {
  const value = (scope || "").toLowerCase();
  if (value === "" || value === "all" || resource === "") {
    return true;
  }
  return value === resource;
}

function urlMatches(match: ProxyRule["match"], url: string): boolean {
  switch (match.type) {
    case "prefix":
      return url.startsWith(match.value);
    case "host": {
      try {
        return new URL(url).host.toLowerCase() === match.value.toLowerCase();
      } catch {
        return false;
      }
    }
    case "glob":
      return globToRegExp(match.value).test(url);
    case "regex":
      try {
        return new RegExp(match.value).test(url);
      } catch {
        return false;
      }
    default:
      return false;
  }
}

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}
