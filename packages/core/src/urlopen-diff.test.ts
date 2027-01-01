import { describe, expect, it, vi } from "vitest";
import {
  UrlErrorType,
  getStyleUrlFromAddressbarAndRemoveItIfNeeded,
  hashStyle,
  loadStyleUrl,
  redoMessages,
  stringHash,
  undoMessages,
  validateUrl,
} from "./index";

describe("urlopen / hashStyle / diff", () => {
  it("stringHash 与 hashStyle 对同一对象稳定，内容变化时改变", () => {
    expect(stringHash("maputnik")).toBe(stringHash("maputnik"));
    expect(stringHash("maputnik")).not.toBe(stringHash("maputnik!"));
    const style = { version: 8, layers: [] };
    expect(hashStyle(style)).toBe(hashStyle({ version: 8, layers: [] }));
    expect(hashStyle(style)).not.toBe(hashStyle({ version: 8, layers: [{ id: "a" }] }));
  });

  it("validateUrl 区分空协议、http/https 与 CORS 风险", () => {
    expect(validateUrl("")).toBe(UrlErrorType.None);
    expect(validateUrl("/local/style.json")).toBe(UrlErrorType.None);
    expect(validateUrl("//cdn.example.com/style.json")).not.toBe(UrlErrorType.None);
    expect(validateUrl("https://example.com/style.json")).toBe(UrlErrorType.None);
    expect(validateUrl("example.com/style.json")).toBe(UrlErrorType.EmptyHttpOrHttpsProtocol);
    expect(validateUrl("http://example.com/style.json")).toBe(UrlErrorType.None);

    vi.stubGlobal("window", { location: { protocol: "https:" } });
    try {
      expect(validateUrl("example.com/style.json")).toBe(UrlErrorType.EmptyHttpsProtocol);
      expect(validateUrl("http://example.com/style.json")).toBe(UrlErrorType.CorsError);
      expect(validateUrl("http://localhost:8080/style.json")).toBe(UrlErrorType.None);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("从地址栏读取并移除 ?style= 参数", () => {
    const replaceState = vi.fn();
    vi.stubGlobal("window", {
      location: { href: "https://example.com/?style=https%3A%2F%2Fx%2Fstyle.json&layer=1" },
      history: { replaceState },
    });
    vi.stubGlobal("document", { title: "Maputnik" });
    try {
      expect(getStyleUrlFromAddressbarAndRemoveItIfNeeded()).toBe("https://x/style.json");
      expect(replaceState).toHaveBeenCalledWith({}, "Maputnik", "https://example.com/?layer=1");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("loadStyleUrl 请求并规整样式，失败回退空样式", async () => {
    const fetchImpl = vi.fn(async () => ({ json: async () => ({ version: 8, sources: {}, layers: [] }) })) as unknown as typeof fetch;
    const style = await loadStyleUrl("https://example.com/style.json", fetchImpl);
    expect(style.layers).toEqual([]);
    const badFetch = vi.fn(async () => { throw new Error("network"); }) as unknown as typeof fetch;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fallback = await loadStyleUrl("https://example.com/bad.json", badFetch);
    expect(fallback.version).toBe(8);
    warn.mockRestore();
  });

  it("undoMessages / redoMessages 生成带前缀的变更说明", () => {
    const before = { version: 8, sources: {}, layers: [{ id: "a", type: "background" }] };
    const after = { version: 8, sources: {}, layers: [{ id: "a", type: "background" }, { id: "b", type: "background" }] };
    const undo = undoMessages(after, before);
    const redo = redoMessages(before, after);
    expect(undo.length).toBeGreaterThan(0);
    expect(undo.every(message => message.startsWith("Undo "))).toBe(true);
    expect(redo.length).toBeGreaterThan(0);
    expect(redo.every(message => message.startsWith("Redo "))).toBe(true);
  });

  it("undoMessages 对 addLayer / addSource 参数输出可读标识，不出现 [object Object] / null", () => {
    const base = {
      version: 8,
      sources: {},
      layers: [{ id: "green", type: "background" }],
    };
    const addedLayer = {
      ...base,
      layers: [{ id: "red", type: "background" }, { id: "green", type: "background" }],
    };
    const layerUndo = undoMessages(base, addedLayer);
    expect(layerUndo).toContain("Undo addLayer red before green");
    expect(layerUndo.join("\n")).not.toContain("[object Object]");
    expect(layerUndo.join("\n")).not.toContain("null");

    const addedSource = {
      ...base,
      sources: { src: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    };
    const sourceUndo = undoMessages(base, addedSource);
    expect(sourceUndo).toContain("Undo addSource src");
    expect(sourceUndo.join("\n")).not.toContain("[object Object]");

    const stateChanged = {
      ...base,
      state: { constructor: { default: 2 } },
    };
    const stateUndo = undoMessages(base, stateChanged);
    expect(stateUndo.some(message => message.startsWith("Undo setGlobalState "))).toBe(true);
    expect(stateUndo.join("\n")).not.toContain("[object Object]");
    expect(stateUndo.join("\n")).toContain("constructor");
  });
});
