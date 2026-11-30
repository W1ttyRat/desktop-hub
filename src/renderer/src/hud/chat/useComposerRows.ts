// Height of the prompt box in rows: grows with the text, can be dragged, and the dragged size is remembered.
import { useEffect, useLayoutEffect, useState } from "react";
import {
  COMPOSER_STORAGE_KEY,
  clampRows,
  composerRows,
  parseStoredRows,
} from "./composerRows";
import { LAYOUT_RESET_EVENT } from "../shell/shellStore";

function readStoredRows(): number | null {
  try {
    return parseStoredRows(localStorage.getItem(COMPOSER_STORAGE_KEY));
  } catch {
    return null;
  }
}

export interface ComposerSize {
  rows: number;
  /** `null` = back to the default height. */
  rememberRows(next: number | null): void;
  startResize(e: React.PointerEvent<HTMLDivElement>): void;
  /** Up / Down resize by a row, Enter resets. */
  onGripKey(e: React.KeyboardEvent): void;
}

export function useComposerRows(
  composer: React.RefObject<HTMLTextAreaElement | null>,
  text: string,
  visible: boolean,
): ComposerSize {
  const [remembered, setRemembered] = useState<number | null>(readStoredRows);
  const [wrapped, setWrapped] = useState(0);

  // Count wrapped lines by measuring the content height at one row.
  useLayoutEffect(() => {
    const el = composer.current;
    if (!el) return;
    const prev = el.rows;
    el.rows = 1;
    const cs = getComputedStyle(el);
    const line = parseFloat(cs.lineHeight) || 21;
    const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    const lines = Math.ceil((el.scrollHeight - pad) / line);
    el.rows = prev;
    setWrapped((w) => (w === lines ? w : lines));
  }, [text, visible]);

  const rows = composerRows(text, remembered, wrapped);

  const rememberRows = (next: number | null): void => {
    setRemembered(next);
    try {
      if (next === null) localStorage.removeItem(COMPOSER_STORAGE_KEY);
      else localStorage.setItem(COMPOSER_STORAGE_KEY, String(next));
    } catch {
      /* storage unavailable: the size is just not remembered */
    }
  };

  const startResize = (e: React.PointerEvent<HTMLDivElement>): void => {
    const el = composer.current;
    if (!el) return;
    e.preventDefault();
    const line = parseFloat(getComputedStyle(el).lineHeight) || 21;
    const startY = e.clientY;
    const startRows = rows;
    const rowsAt = (y: number): number =>
      clampRows(startRows + (startY - y) / line);
    const move = (ev: PointerEvent): void => setRemembered(rowsAt(ev.clientY));
    const stop = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
    };
    const up = (ev: PointerEvent): void => {
      stop();
      if (ev.clientY !== startY) rememberRows(rowsAt(ev.clientY));
    };
    e.currentTarget.focus();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
  };

  const onGripKey = (e: React.KeyboardEvent): void => {
    const step = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (e.key === "Enter") rememberRows(null);
    else if (step) rememberRows(clampRows((remembered ?? rows) + step));
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    const onReset = (): void => setRemembered(null);
    window.addEventListener(LAYOUT_RESET_EVENT, onReset);
    return () => window.removeEventListener(LAYOUT_RESET_EVENT, onReset);
  }, []);

  return { rows, rememberRows, startResize, onGripKey };
}
