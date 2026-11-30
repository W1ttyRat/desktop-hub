// Open state of a chat tab's terminal drawer, including the keyboard shortcut event.
import { useEffect, useRef, useState } from "react";
import { TOGGLE_TERMINAL_EVENT } from "./ChatTerminal";

export function useTerminalDrawer(
  visible: boolean,
  /** Runs after the drawer closes, to give focus back. */
  onClose: () => void,
): { termOpen: boolean; focusTerm: boolean; toggleTerm(): void } {
  // The drawer is per tab. Closing it (or hiding the tab) only unmounts the view; the shell keeps running.
  const [termOpen, setTermOpen] = useState(false);
  // Focus the terminal only right after it was opened, not on every return to the tab.
  const [focusTerm, setFocusTerm] = useState(false);
  const toggleTerm = (): void => {
    setTermOpen(!termOpen);
    setFocusTerm(!termOpen);
    if (termOpen) onClose();
  };
  const toggleRef = useRef(toggleTerm);
  toggleRef.current = toggleTerm;
  useEffect(() => {
    if (!visible) {
      setFocusTerm(false);
      return;
    }
    const onToggle = (): void => toggleRef.current();
    window.addEventListener(TOGGLE_TERMINAL_EVENT, onToggle);
    return () => window.removeEventListener(TOGGLE_TERMINAL_EVENT, onToggle);
  }, [visible]);
  return { termOpen, focusTerm, toggleTerm };
}
