import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChatImage } from "@shared/chat/images";
import type { ChatState } from "./chatState";
import { ChatBanners } from "./ChatBanners";
import { ChatBar } from "./ChatBar";
import { ChatComposer } from "./ChatComposer";
import { ChatLog } from "./ChatLog";
import { ChatTerminal } from "../terminal/ChatTerminal";
import { LimitNote } from "../home/LimitMeters";
import { PermissionPanel } from "./PermissionPanel";
import { RewindPanel } from "./RewindPanel";
import { toUpload } from "./prepareImage";
import { useComposerRows } from "./useComposerRows";
import { useImageDrafts } from "./useImageDrafts";
import type { Sessions, TabInfo } from "../sessions/useSessions";
import { useTerminalDrawer } from "../terminal/useTerminalDrawer";
import { VoiceControls } from "../voice/VoiceControls";

interface Props {
  tab: TabInfo;
  sessions: Sessions;
  tabId: string;
  chat: ChatState;
  visible: boolean;
  /** Prefilled composer text (from a note or todo); never sent automatically. */
  initialDraft?: string;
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
  const [rewindTo, setRewindTo] = useState<{
    id: string;
    text: string;
    images: ChatImage[];
  } | null>(null);
  const pinned = useRef(true);
  const { termOpen, focusTerm, toggleTerm } = useTerminalDrawer(visible, () =>
    composer.current?.focus(),
  );
  const dead = chat.status === "closed" || chat.status === "error";

  const drafts = useImageDrafts(dead, setError);

  // A message sent while the panel is open closes it, so it does not come back after the reply.
  useEffect(() => {
    if (chat.status !== "idle") setRewindTo(null);
  }, [chat.status]);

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

  const size = useComposerRows(composer, text, visible);

  // Growing the box shrinks the transcript: keep it pinned to the bottom if it was.
  useLayoutEffect(() => {
    if (visible && pinned.current)
      endRef.current?.scrollIntoView({ block: "end" });
  }, [size.rows, visible, termOpen]);

  const attempt = (op: Promise<void>): void => {
    setError(null);
    op.catch((e: unknown) =>
      setError(e instanceof Error ? e.message : String(e)),
    );
  };

  const send = (): void => {
    if ((!text.trim() && !drafts.images.length) || dead) return;
    attempt(
      window.hub.sessions.send(tabId, text, drafts.images.map(toUpload)),
    );
    setText("");
    drafts.clear();
  };

  return (
    <section
      className={drafts.over ? "chat drop-over" : "chat"}
      hidden={!visible}
      {...drafts.dropProps}
    >
      <ChatBar
        tab={tab}
        sessions={sessions}
        tabId={tabId}
        chat={chat}
        visible={visible}
        dead={dead}
        termOpen={termOpen}
        onToggleTerm={toggleTerm}
        attempt={attempt}
      />

      <ChatBanners
        path={tab.path}
        bypass={chat.mode === "bypassPermissions"}
        attempt={attempt}
      />

      <ChatLog
        chat={chat}
        endRef={endRef}
        onRewind={
          chat.status === "idle"
            ? (id, message, images) =>
                setRewindTo({ id, text: message, images })
            : undefined
        }
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      />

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
      {rewindTo && chat.status === "idle" && (
        <RewindPanel
          key={rewindTo.id}
          tabId={tabId}
          messageId={rewindTo.id}
          onCancel={() => setRewindTo(null)}
          onConfirm={(scope) => {
            const { id, text: message, images } = rewindTo;
            setRewindTo(null);
            attempt(
              window.hub.sessions.rewind(tabId, id, scope).then(() => {
                // The removed message goes back to the composer, unless something is being typed.
                if (scope === "files") return;
                setText((t) => t || message);
                drafts.restore(images);
              }),
            );
          }}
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
      <ChatComposer
        composer={composer}
        text={text}
        setText={setText}
        size={size}
        chat={chat}
        dead={dead}
        drafts={drafts}
        onSend={send}
        onStop={() => attempt(window.hub.sessions.interrupt(tabId))}
      />
      {termOpen && visible && (
        <ChatTerminal path={tab.worktree?.path ?? tab.path} autoFocus={focusTerm} />
      )}
    </section>
  );
}
