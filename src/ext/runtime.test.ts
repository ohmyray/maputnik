import { describe, expect, it, vi } from "vitest";
import { initDesktopRuntime, parseDesktopParams } from "./runtime";

describe("parseDesktopParams", () => {
  it("reads the loopback base and token", () => {
    expect(parseDesktopParams("?api=http%3A%2F%2F127.0.0.1%3A50368&token=abc")).toEqual({
      apiBase: "http://127.0.0.1:50368",
      token: "abc",
    });
  });

  it("keeps the app's own query parameters out of the result", () => {
    expect(parseDesktopParams("?layer=1~0&api=http%3A%2F%2F127.0.0.1%3A1&token=t")).toEqual({
      apiBase: "http://127.0.0.1:1",
      token: "t",
    });
  });

  it("drops a trailing slash from the base", () => {
    expect(parseDesktopParams("?api=http%3A%2F%2F127.0.0.1%3A1%2F&token=t")?.apiBase).toBe(
      "http://127.0.0.1:1"
    );
  });

  it("returns null outside the desktop host", () => {
    expect(parseDesktopParams("")).toBeNull();
    expect(parseDesktopParams("?layer=1~0")).toBeNull();
    expect(parseDesktopParams("?api=http%3A%2F%2F127.0.0.1%3A1")).toBeNull();
  });
});

describe("initDesktopRuntime", () => {
  it("keeps working after a reload, once the URL credentials are gone", () => {
    const session = new Map<string, string>();
    const location = { search: "?api=http%3A%2F%2F127.0.0.1%3A1&token=t", pathname: "/", hash: "" };
    vi.stubGlobal("window", {
      location,
      history: { state: null, replaceState: () => {} },
      sessionStorage: {
        getItem: (key: string) => session.get(key) ?? null,
        setItem: (key: string, value: string) => session.set(key, value),
      },
    });

    expect(initDesktopRuntime()).toEqual({ apiBase: "http://127.0.0.1:1", token: "t" });

    // The host opens the window once; a reload finds the credentials in storage.
    location.search = "";
    expect(initDesktopRuntime()).toEqual({ apiBase: "http://127.0.0.1:1", token: "t" });

    vi.unstubAllGlobals();
  });

  it("stays a plain web app when there is nothing to restore", () => {
    vi.stubGlobal("window", {
      location: { search: "", pathname: "/", hash: "" },
      sessionStorage: {
        getItem: () => null,
        setItem: () => {},
      },
    });

    expect(initDesktopRuntime()).toBeNull();
    vi.unstubAllGlobals();
  });
});
