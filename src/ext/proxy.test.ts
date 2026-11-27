import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("window", {
  location: { port: "", search: "?api=http%3A%2F%2F127.0.0.1%3A5000&token=tok", pathname: "/", hash: "" },
  history: { state: null, replaceState: () => {} },
  sessionStorage: { getItem: () => null, setItem: () => {} },
});

import { initDesktopRuntime } from "./runtime";
import { matchProxyRule, proxyURLFor, resourceKind, setProxyRules, type ProxyRule } from "./proxy";

initDesktopRuntime();

function rule(overrides: Partial<ProxyRule>): ProxyRule {
  return {
    id: "r",
    name: "r",
    enabled: true,
    scope: "all",
    match: { type: "prefix", value: "https://" },
    target: { kind: "remote", baseURL: "https://target.example" },
    ...overrides,
  };
}

describe("proxy rules", () => {
  beforeEach(() => {
    setProxyRules([]);
  });

  it("matches a prefix and returns the loopback proxy URL", () => {
    setProxyRules([rule({ id: "tiles", match: { type: "prefix", value: "https://tiles.example/" } })]);

    expect(proxyURLFor("https://tiles.example/0/0/0.pbf")).toBe(
      "http://127.0.0.1:5000/proxy?rule=tiles&url=https%3A%2F%2Ftiles.example%2F0%2F0%2F0.pbf&token=tok"
    );
  });

  it("returns null when nothing matches", () => {
    setProxyRules([rule({ match: { type: "prefix", value: "https://tiles.example/" } })]);
    expect(proxyURLFor("https://other.example/0/0/0.pbf")).toBeNull();
  });

  it("takes the first enabled rule in order", () => {
    setProxyRules([
      rule({ id: "disabled", enabled: false, match: { type: "prefix", value: "https://tiles.example/" } }),
      rule({ id: "first", match: { type: "prefix", value: "https://tiles.example/" } }),
      rule({ id: "second", match: { type: "prefix", value: "https://tiles.example/" } }),
    ]);

    expect(matchProxyRule("https://tiles.example/a")?.id).toBe("first");
  });

  it("matches hosts, globs and regular expressions like the host does", () => {
    setProxyRules([
      rule({ id: "host", match: { type: "host", value: "cdn.example" } }),
      rule({ id: "glob", match: { type: "glob", value: "https://*.example/tiles/*" } }),
      rule({ id: "regex", match: { type: "regex", value: "/sprites/[a-z]+\\.png" } }),
    ]);

    expect(matchProxyRule("https://cdn.example/x")?.id).toBe("host");
    expect(matchProxyRule("https://a.example/tiles/0/0/0.pbf")?.id).toBe("glob");
    expect(matchProxyRule("https://a.example/sprites/park.png")?.id).toBe("regex");
    expect(matchProxyRule("https://cdn.example:8443/x")).toBeNull();
  });

  it("applies a rule only to its scope", () => {
    setProxyRules([rule({ id: "sprites", scope: "sprites", match: { type: "prefix", value: "https://cdn.example/" } })]);

    expect(matchProxyRule("https://cdn.example/sprite.png", "tiles")).toBeNull();
    expect(matchProxyRule("https://cdn.example/sprite.png", "sprites")?.id).toBe("sprites");
    expect(matchProxyRule("https://cdn.example/sprite.png")?.id).toBe("sprites");
  });

  it("translates MapLibre resource types into scopes", () => {
    expect(resourceKind("Style")).toBe("style");
    expect(resourceKind("Tiles")).toBe("tiles");
    expect(resourceKind("Source")).toBe("tiles");
    expect(resourceKind("SpriteImage")).toBe("sprites");
    expect(resourceKind("Glyphs")).toBe("glyphs");
    expect(resourceKind(undefined)).toBe("");
  });

  it("ignores a rule whose regular expression does not compile", () => {
    setProxyRules([rule({ match: { type: "regex", value: "(" } })]);
    expect(matchProxyRule("https://tiles.example/a")).toBeNull();
  });
});
