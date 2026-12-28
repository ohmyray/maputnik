import type { StyleSpecificationWithId } from "./types";

/**
 * 撤销 / 重做历史（与 React 版 libs/revisions.ts 相同的语义，
 * 额外提供 canUndo / canRedo / reset 便于 UI 与 Cordis 服务使用）。
 */
export class RevisionStore {
  revisions: StyleSpecificationWithId[];
  currentIdx: number;

  constructor(initialRevisions: StyleSpecificationWithId[] = []) {
    this.revisions = initialRevisions;
    this.currentIdx = initialRevisions.length - 1;
  }

  get latest(): StyleSpecificationWithId {
    return this.revisions[this.revisions.length - 1];
  }

  get current(): StyleSpecificationWithId {
    return this.revisions[this.currentIdx];
  }

  get canUndo(): boolean {
    return this.currentIdx > 0;
  }

  get canRedo(): boolean {
    return this.currentIdx < this.revisions.length - 1;
  }

  /** 添加新版本；会丢弃当前位置之后的 redo 分支。 */
  addRevision(revision: StyleSpecificationWithId): void {
    this.revisions = this.revisions.slice(0, this.currentIdx + 1);
    this.revisions.push(revision);
    this.currentIdx++;
  }

  undo(): StyleSpecificationWithId {
    if (this.currentIdx > 0) {
      this.currentIdx--;
    }
    return this.current;
  }

  redo(): StyleSpecificationWithId {
    if (this.currentIdx < this.revisions.length - 1) {
      this.currentIdx++;
    }
    return this.current;
  }

  /** 用单个版本重置历史（例如打开一份新样式）。 */
  reset(revision: StyleSpecificationWithId): void {
    this.revisions = [revision];
    this.currentIdx = 0;
  }
}