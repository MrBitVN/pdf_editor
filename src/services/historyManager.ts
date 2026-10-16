import type { ReplaceTextStyle } from '../types/pdfEngine';

export interface TextEditDelta {
  type: 'TEXT_EDIT';
  pageIndex: number;
  blockId: string;
  oldText: string;
  newText: string;
  oldStyle?: ReplaceTextStyle;
  newStyle?: ReplaceTextStyle;
}

export interface ObjectDeleteDelta {
  type: 'OBJECT_DELETE';
  pageIndex: number;
  objectId: string;
  deletedText: string;
}

export type HistoryDelta = TextEditDelta | ObjectDeleteDelta;

export class HistoryManager {
  private undoStack: HistoryDelta[] = [];
  private redoStack: HistoryDelta[] = [];
  private maxHistory = 50;

  public pushDelta(delta: HistoryDelta) {
    this.undoStack.push(delta);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    // Clear redo on new action
    this.redoStack = [];
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public popUndo(): HistoryDelta | undefined {
    const delta = this.undoStack.pop();
    if (delta) {
      this.redoStack.push(delta);
    }
    return delta;
  }

  public popRedo(): HistoryDelta | undefined {
    const delta = this.redoStack.pop();
    if (delta) {
      this.undoStack.push(delta);
    }
    return delta;
  }

  public clear() {
    this.undoStack = [];
    this.redoStack = [];
  }
}

export const historyManager = new HistoryManager();
