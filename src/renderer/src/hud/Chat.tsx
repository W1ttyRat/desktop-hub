import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Splitter } from "./Splitter";
import { LAYOUT_RESET_EVENT } from "./shellStore";
import type { ChatItem, ChatState } from "./chatState";
import { PERMISSION_MODE_IDS, type PermissionModeId } from "@shared/ipc";
import { Markdown } from "./Markdown";
import { PermissionPanel } from "./PermissionPanel";
import { VoiceControls } from "./VoiceControls";
import { Frame } from "./Frame";
import { SessionSwitcher } from "./SessionSwitcher";
import { ChatTerminal, TOGGLE_TERMINAL_EVENT } from "./ChatTerminal";
import { LimitMeters, LimitNote } from "./LimitMeters";
import type { Sessions, TabInfo } from "./useSessions";
import { toolReadout } from "./toolReadout";
import {
  COMPOSER_MAX_ROWS,
  COMPOSER_MIN_ROWS,
  COMPOSER_STORAGE_KEY,
  clampRows,
  composerRows,
  parseStoredRows,
} from "./composerRows";

function readStoredRows(): number | null {
  try {
    return parseStoredRows(localStorage.getItem(COMPOSER_STORAGE_KEY));
  } catch {
    return null;
  }
}

const STATUS_WORD: Record<string, string> = {
  idle: "Ready",
  running: "Working",
  starting: "Starting",
  error: "Error",
  closed: "Closed",
};

function statusDot(chat: ChatState): string {
  if (chat.pending.length > 0) return "wait";
  if (chat.status === "running" || chat.status === "starting") return "run";
  if (chat.status === "error" || chat.status === "closed") return "err";
  return "";
}

const MODE_LABEL: Record<PermissionModeId, string> = {
  default: "Ask (default)",
  acceptEdits: "Accept edits",
  plan: "Plan (no changes)",
  auto: "Auto (classifier)",
  dontAsk: "Don't ask (deny unless allowed)",
  bypassPermissions: "Bypass permissions",
};

interface Props {
  tab: TabInfo;
  sessions: Sessions;
  tabId: string;
  chat: ChatState;
  visible: boolean;
  /** Prefilled composer text (from a note or todo); never sent automatically. */
  initialDraft?: string;
}

function ToolCall({
  item,
}: {
  item: Extract<ChatItem, { kind: "tool" }>;
}): React.JSX.Element {
  const r = toolReadout(item.name, item.input);
  const state = item.result
    ? item.result.isError
      ? "failed"
      : "done"
    : "running";
  return (
    <details className={`tool${item.result?.isError ? " bad" : ""}`}>
      <summary>
        <span className="tool-name">{item.name}</span>
        {r.target && <span className="tool-target">{r.target}</span>}
        {r.added > 0 && <span className="diff-add">+{r.added}</span>}
        {r.removed > 0 && <span className="diff-del">-{r.removed}</span>}
        <span className={`tool-state ${state}`}>{state}</span>
      </summary>
      <pre className="tool-body">{item.input}</pre>
      {item.result && (
        <pre className="tool-body result">
          {item.result.text || "(no output)"}
        </pre>
      )}
      <Splitter size="toolBody" axis="y" limit label="Height of tool output" />
    </details>
  );
}

export function Chat({
  tab,
  sessions,
  tabId,
  chat,
  visible,
  initialDraft,
}: Props): React.JSX.Element {
  const [text, setText] = useState(initialDraft ?? "");
  const composer = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [remembered, setRemembered] = useState<number | null>(readStoredRows);
  const [wrapped, setWrapped] = useState(0);
  const [trusted, setTrusted] = useState(true);
  const [justTrusted, setJustTrusted] = useState(false);
  useEffect(() => {
    void window.hub.sessions.trusted(tab.path).then(setTrusted).catch(() => undefined);
  }, [tab.path]);
  // The drawer is per tab. Closing it (or hiding the tab) only unmounts the view; the shell keeps running.
  const [termOpen, setTermOpen] = useState(false);
  // Focus the terminal only right after it was opened, not on every return to the tab.
  const [focusTerm, setFocusTerm] = useState(false);
  const toggleTerm = (): void => {
    setTermOpen(!termOpen);
    setFocusTerm(!termOpen);
    if (termOpen) composer.current?.focus();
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
  const busy = chat.status === "running" || chat.status === "starting";
  const dead = chat.status === "closed" || chat.status === "error";

  // A prefilled draft gets focus with the caret at the end, ready to edit and send.
  useEffect(() => {
    const el = composer.current;
    if (!initialDraft || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (visible) endRef.current?.scrollIntoView({ block: "end" });
  }, [chat.items.length, visible]);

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

  // Growing the box shrinks the transcript: keep it pinned to the bottom if it was.
  const rows = composerRows(text, remembered, wrapped);
  const lineCount = text.split("\n").length;
  useLayoutEffect(() => {
    if (visible && pinned.current)
      endRef.current?.scrollIntoView({ block: "end" });
  }, [rows, visible, termOpen]);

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
    const up = (ev: PointerEvent): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (ev.clientY !== startY) rememberRows(rowsAt(ev.clientY));
    };
    e.currentTarget.focus();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  /** `null` = back to the default height. */
  const rememberRows = (next: number | null): void => {
    setRemembered(next);
    try {
      if (next === null) localStorage.removeItem(COMPOSER_STORAGE_KEY);
      else localStorage.setItem(COMPOSER_STORAGE_KEY, String(next));
    } catch {
      /* storage unavailable: the size is just not remembered */
    }
  };
  useEffect(() => {
    const onReset = (): void => setRemembered(null);
    window.addEventListener(LAYOUT_RESET_EVENT, onReset);
    return () => window.removeEventListener(LAYOUT_RESET_EVENT, onReset);
  }, []);

  const suggestions = useMemo(() => {
    const m = /^\/(\S*)$/.exec(text);
    if (!m) return [];
    const q = m[1].toLowerCase();
    return chat.commands
      .filter((c) => c.name.toLowerCase().startsWith(q))
      .slice(0, 8);
  }, [text, chat.commands]);

  const attempt = (op: Promise<void>): void => {
    setError(null);
    op.catch((e: unknown) =>
      setError(e instanceof Error ? e.message : String(e)),
    );
  };

  const send = (): void => {
    if (!text.trim() || dead) return;
    attempt(window.hub.sessions.send(tabId, text));
    setText("");
  };

  return (
    <section className="chat" hidden={!visible}>
      <div className="chat-bar">
        <SessionSwitcher s={sessions} tab={tab} visible={visible} />
        <label className="row">
          <span className="dim">Model</span>
          <select
            className="select"
            value={chat.model ?? ""}
            disabled={chat.models.length === 0}
            onChange={(e) =>
              attempt(window.hub.sessions.setModel(tabId, e.target.value))
            }
          >
            {chat.model && !chat.models.some((m) => m.value === chat.model) && (
              <option value={chat.model}>{chat.model}</option>
            )}
            {chat.models.map((m) => (
              <option key={m.value} value={m.value}>
                {m.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="row">
          <span className="dim">Mode</span>
          <select
            className="select"
            value={chat.mode}
            disabled={dead}
            onChange={(e) => {
              const mode = e.target.value as PermissionModeId;
              if (
                mode === "bypassPermissions" &&
                !window.confirm(
                  "Bypass permissions lets Claude run any tool without asking. Continue?",
                )
              )
                return;
              attempt(window.hub.sessions.setPermissionMode(tabId, mode));
            }}
          >
            {PERMISSION_MODE_IDS.map((m) => (
              <option key={m} value={m}>
                {MODE_LABEL[m]}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn small"
          aria-pressed={termOpen}
          title="Open or close the project terminal (Ctrl+`)"
          onClick={toggleTerm}
        >
          Terminal
        </button>
        <LimitMeters />
        <span
          className="readout"
          title="Cumulative cost of this session (estimate)"
        >
          <span className="dim">Cost</span> ${chat.costUsd.toFixed(4)}
        </span>
        <span className={`status-pill ${chat.status}`}>
          <span className={`dot ${statusDot(chat)}`} aria-hidden />
          {STATUS_WORD[chat.status] ?? chat.status}
        </span>
      </div>

      {(!trusted || justTrusted) && (
        <div className="bypass-banner" role="status">
          {justTrusted
            ? "Folder trusted. Open a new tab for this folder to load its project settings."
            : "This folder's own settings (hooks, MCP servers) are not loaded until you trust it. "}
          {!justTrusted && (
            <button
              className="btn"
              onClick={() =>
                attempt(
                  window.hub.sessions.trust(tab.path).then(() => setJustTrusted(true)),
                )
              }
            >
              Trust this folder
            </button>
          )}
        </div>
      )}

      {chat.mode === "bypassPermissions" && (
        <div className="bypass-banner" role="alert">
          ⚠ Bypass permissions is ON — Claude runs every tool without asking.
        </div>
      )}

      <div
        className="chat-log"
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {chat.items.length === 0 && (
          <p className="dim">Say something, or type / for commands.</p>
        )}
        {chat.items.map((i) =>
          i.kind === "user" ? (
            <Frame key={i.id} flip padded={false} className="msg user">
              <div className="frame-in">{i.text}</div>
            </Frame>
          ) : i.kind === "text" ? (
            <div key={i.id} className="msg claude">
              <Markdown text={i.text} />
            </div>
          ) : i.kind === "notice" ? (
            <p key={i.id} className="notice">
              {i.text}
            </p>
          ) : (
            <ToolCall key={i.id} item={i} />
          ),
        )}
        {busy && chat.status === "running" && (
          <p className="dim thinking">Claude is working…</p>
        )}
        {chat.status === "error" && (
          <p className="error">Session error: {chat.error ?? "unknown"}</p>
        )}
        {chat.status === "closed" && (
          <p className="error">
            {chat.error ?? "The Claude process ended. Close this tab and open a new one."}
          </p>
        )}
        <div ref={endRef} />
      </div>

      <LimitNote />

      {chat.pending[0] && (
        <PermissionPanel
          request={chat.pending[0]}
          queued={chat.pending.length - 1}
          onDecide={(requestId, decision) =>
            attempt(
              window.hub.sessions.respondPermission(tabId, requestId, decision),
            )
          }
        />
      )}
      {error && <p className="error chat-error">{error}</p>}
      <VoiceControls
        disabled={dead}
        onTranscript={(spoken) => {
          setError(null);
          attempt(window.hub.sessions.send(tabId, spoken));
        }}
      />
      <div className="chat-input">
        {suggestions.length > 0 && (
          <ul className="cmd-list" role="listbox">
            {suggestions.map((c) => (
              <li key={c.name}>
                <button className="cmd" onClick={() => setText(`/${c.name} `)}>
                  <strong>/{c.name}</strong>{" "}
                  <span className="dim">{c.argumentHint}</span>
                  <span className="dim cmd-desc">{c.description}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <span className="composer-glyph" aria-hidden>
          &gt;
        </span>
        <div className="composer-wrap">
          <div
            className="composer-grip"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize the prompt box"
            aria-valuemin={COMPOSER_MIN_ROWS}
            aria-valuemax={COMPOSER_MAX_ROWS}
            aria-valuenow={rows}
            tabIndex={0}
            title="Resize the prompt box: drag or use Up and Down, double-click to reset"
            onPointerDown={startResize}
            onDoubleClick={() => rememberRows(null)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
              if (e.key === "Enter") rememberRows(null);
              else if (step) rememberRows(clampRows((remembered ?? rows) + step));
              else return;
              e.preventDefault();
            }}
          />
          <textarea
            ref={composer}
            className="composer"
            rows={rows}
            value={text}
            disabled={dead}
            placeholder="Message Claude, or type / for commands"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="composer-foot">
            <span>Enter sends, Shift+Enter adds a line</span>
            <span>
              {lineCount} {lineCount === 1 ? "line" : "lines"}
            </span>
          </div>
        </div>
        {chat.status === "running" ? (
          <button
            className="btn danger"
            onClick={() => attempt(window.hub.sessions.interrupt(tabId))}
          >
            Stop
          </button>
        ) : (
          <button
            className="btn primary"
            disabled={!text.trim() || dead}
            onClick={send}
          >
            Send
          </button>
        )}
      </div>
      {termOpen && visible && (
        <ChatTerminal path={tab.worktree?.path ?? tab.path} autoFocus={focusTerm} />
      )}
    </section>
  );
}
