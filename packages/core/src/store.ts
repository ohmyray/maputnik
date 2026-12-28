import { createEmptyStyle, ensureStyleValidity } from "./style";
import { cloneJson } from "./helpers";
import type { IStyleStore, StyleSpecificationWithId } from "./types";

export const LOCAL_STYLE_STORAGE_KEY = "maputnik:vue:latest_style";

/** 内存样式存储（测试或非持久化场景使用）。 */
export class MemoryStyleStore implements IStyleStore {
  private style: StyleSpecificationWithId;

  constructor(initial?: StyleSpecificationWithId) {
    this.style = initial ? cloneJson(initial) : createEmptyStyle();
  }

  async getLatestStyle(): Promise<StyleSpecificationWithId> {
    return cloneJson(this.style);
  }

  save(mapStyle: StyleSpecificationWithId): StyleSpecificationWithId {
    this.style = cloneJson(mapStyle);
    return this.style;
  }
}

/**
 * localStorage 样式存储：刷新页面后仍能恢复上次编辑的样式。
 * 存储不可用或数据损坏时回退到空样式。
 */
export class LocalStorageStyleStore implements IStyleStore {
  private storage: Storage | null;
  private key: string;

  constructor(storage?: Storage | null, key: string = LOCAL_STYLE_STORAGE_KEY) {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      try {
        this.storage = typeof localStorage !== "undefined" ? localStorage : null;
      } catch {
        this.storage = null;
      }
    }
    this.key = key;
  }

  async getLatestStyle(): Promise<StyleSpecificationWithId> {
    try {
      const raw = this.storage?.getItem(this.key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 8 && Array.isArray(parsed.layers)) {
          return ensureStyleValidity(parsed);
        }
      }
    } catch (err) {
      console.warn("Failed to restore style from localStorage:", err);
    }
    return createEmptyStyle();
  }

  save(mapStyle: StyleSpecificationWithId): StyleSpecificationWithId {
    try {
      this.storage?.setItem(this.key, JSON.stringify(mapStyle));
    } catch (err) {
      console.warn("Failed to persist style to localStorage:", err);
    }
    return mapStyle;
  }
}