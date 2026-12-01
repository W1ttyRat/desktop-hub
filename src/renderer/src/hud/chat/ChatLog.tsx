// The transcript: messages, notices, tool calls and the session state lines.
import type { ChatImage } from "@shared/chat/images";
import type { ChatState } from "./chatState";
import { ImageStrip } from "./ImageStrip";
import { Frame } from "../common/Frame";
import { Markdown } from "../common/Markdown";
import { ChangesCard } from "./ChangesCard";
import { ToolCall } from "./ToolCall";

export function ChatLog({
  chat,
  endRef,
  onScroll,
  onRewind,
  tabId,
}: {
  tabId: string;
  chat: ChatState;
  endRef: React.RefObject<HTMLDivElement | null>;
  onScroll(e: React.UIEvent<HTMLDivElement>): void;
  /** Absent while rewinding isn't possible (Claude busy or gone). */
  onRewind?: (messageId: string, text: string, images: ChatImage[]) => void;
}): React.JSX.Element {
  return (
    <div className="chat-log" onScroll={onScroll}>
      {chat.items.length === 0 && (
        <p className="dim">Say something, or type / for commands.</p>
      )}
      {chat.items.map((i) =>
        i.kind === "user" ? (
          <Frame key={i.id} flip padded={false} className="msg user">
            <div className="frame-in">
              {i.images && <ImageStrip images={i.images} />}
              {i.text}
              {onRewind && (
                <button
                  className="msg-rewind"
                  onClick={() =>
                    onRewind(i.id.split(":")[0]!, i.text, i.images ?? [])
                  }
                >
                  Rewind to here
                </button>
              )}
            </div>
          </Frame>
        ) : i.kind === "text" ? (
          <div key={i.id} className="msg claude">
            <Markdown text={i.text} />
          </div>
        ) : i.kind === "notice" ? (
          <p key={i.id} className="notice">
            {i.text}
          </p>
        ) : i.kind === "changes" ? (
          <ChangesCard
            key={`changes:${i.id}`}
            tabId={tabId}
            item={i}
            canRevert={chat.status === "idle"}
          />
        ) : (
          <ToolCall key={i.id} item={i} />
        ),
      )}
      {chat.status === "running" && (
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
  );
}
