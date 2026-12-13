import { useCallback, useRef, useState } from 'react';

const HISTORY_LIMIT = 60;

export interface GraphHistory<T> {
  canUndo: boolean;
  canRedo: boolean;
  /** Snapshot the current value before mutating it. */
  push: (value: T) => void;
  undo: (current: T) => T | null;
  redo: (current: T) => T | null;
  clear: () => void;
}

/**
 * Undo/redo over immutable snapshots of a single value (the workflow graph).
 * The caller owns the live value; this hook only stores past and future ones.
 */
export function useGraphHistory<T>(): GraphHistory<T> {
  const undoStack = useRef<T[]>([]);
  const redoStack = useRef<T[]>([]);
  const [, forceRender] = useState(0);

  const push = useCallback((value: T) => {
    undoStack.current.push(value);
    if (undoStack.current.length > HISTORY_LIMIT) undoStack.current.shift();
    redoStack.current = [];
    forceRender((tick) => tick + 1);
  }, []);

  const undo = useCallback((current: T): T | null => {
    const previous = undoStack.current.pop();
    if (previous === undefined) return null;
    redoStack.current.push(current);
    forceRender((tick) => tick + 1);
    return previous;
  }, []);

  const redo = useCallback((current: T): T | null => {
    const next = redoStack.current.pop();
    if (next === undefined) return null;
    undoStack.current.push(current);
    forceRender((tick) => tick + 1);
    return next;
  }, []);

  const clear = useCallback(() => {
    undoStack.current = [];
    redoStack.current = [];
    forceRender((tick) => tick + 1);
  }, []);

  return {
    canUndo: undoStack.current.length > 0,
    canRedo: redoStack.current.length > 0,
    push,
    undo,
    redo,
    clear,
  };
}
