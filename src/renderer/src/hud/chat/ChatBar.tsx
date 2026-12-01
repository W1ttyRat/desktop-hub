// The bar above a chat: session switcher, model and permission mode pickers, terminal toggle, cost and status.
import { PERMISSION_MODE_IDS, type PermissionModeId } from "@shared/ipc";
import type { ChatState } from "./chatState";
import { PresetSelect } from "../common/PresetSelect";
import { LimitMeters } from "../home/LimitMeters";
import { SessionSwitcher } from "../sessions/SessionSwitcher";
import type { Sessions, TabInfo } from "../sessions/useSessions";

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
  dead: boolean;
  termOpen: boolean;
  onToggleTerm(): void;
  /** Runs a session call and shows its error in the chat. */
  attempt(op: Promise<void>): void;
}

export function ChatBar({
  tab,
  sessions,
  tabId,
  chat,
  visible,
  dead,
  termOpen,
  onToggleTerm,
  attempt,
}: Props): React.JSX.Element {
  return (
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
        <span className="dim">Preset</span>
        <PresetSelect
          value={chat.preset?.id ?? null}
          custom={chat.preset?.custom}
          disabled={dead}
          onPick={(p) => attempt(window.hub.sessions.setPreset(tabId, p))}
        />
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
        onClick={onToggleTerm}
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
  );
}
