import { createEmptyStyle, ensureStyleValidity } from "./style";
import { cloneJson, isPlainObject } from "./helpers";
import type { IStyleStore, StyleSpecificationWithId } from "./types";

export const LOCAL_STYLE_STORAGE_KEY = "maputnik:vue:latest_style";

function isStoredStyleCandidate(value: Record<string, unknown>): boolean {
  return ["version", "layers", "sources"].some(key => Object.prototype.hasOwnProperty.call(value, key));
}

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

  /**
   * 读取并规整本地持久化的样式。根级 `version`（缺失 / null / 字符串 / 非 8 数字 / 对象）
   * 与 `layers` / `sources` 畸形也按原样保留，让校验错误与界面兜底接管，
   * 而不是回退演示样式丢弃用户数据；明显的非样式对象（如空对象 / 无关键字段）仍返回 null。
   */
  private readStoredStyle(): StyleSpecificationWithId | null {
    try {
      const raw = this.storage?.getItem(this.key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (isPlainObject(parsed) && isStoredStyleCandidate(parsed)) {
        return ensureStyleValidity(parsed as StyleSpecificationWithId);
      }
    } catch (err) {
      console.warn("Failed to restore style from localStorage:", err);
    }
    return null;
  }

  /** 读取已保存样式；从未保存或数据损坏时返回 null（调用方可据此决定是否回退演示样式）。 */
  async getStoredStyle(): Promise<StyleSpecificationWithId | null> {
    return this.readStoredStyle();
  }

  async getLatestStyle(): Promise<StyleSpecificationWithId> {
    return (await this.getStoredStyle()) ?? createEmptyStyle();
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