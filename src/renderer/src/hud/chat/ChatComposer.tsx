// The prompt box: slash-command suggestions, the resizable textarea and the Send / Stop button.
import { useMemo } from "react";
import type { ChatState } from "./chatState";
import { ImageStrip } from "./ImageStrip";
import type { ImageDrafts } from "./useImageDrafts";
import { COMPOSER_MAX_ROWS, COMPOSER_MIN_ROWS } from "./composerRows";
import type { ComposerSize } from "./useComposerRows";

interface Props {
  composer: React.RefObject<HTMLTextAreaElement | null>;
  text: string;
  setText(text: string): void;
  size: ComposerSize;
  chat: ChatState;
  dead: boolean;
  drafts: ImageDrafts;
  onSend(): void;
  onStop(): void;
}

export function ChatComposer({
  composer,
  text,
  setText,
  size,
  chat,
  dead,
  drafts,
  onSend,
  onStop,
}: Props): React.JSX.Element {
  const suggestions = useMemo(() => {
    const m = /^\/(\S*)$/.exec(text);
    if (!m) return [];
    const q = m[1].toLowerCase();
    return chat.commands
      .filter((c) => c.name.toLowerCase().startsWith(q))
      .slice(0, 8);
  }, [text, chat.commands]);
  const lineCount = text.split("\n").length;

  return (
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
          aria-valuenow={size.rows}
          tabIndex={0}
          title="Resize the prompt box: drag or use Up and Down, double-click to reset"
          onPointerDown={size.startResize}
          onDoubleClick={() => size.rememberRows(null)}
          onKeyDown={size.onGripKey}
        />
        {drafts.images.length > 0 && (
          <ImageStrip images={drafts.images} onRemove={drafts.remove} />
        )}
        <textarea
          ref={composer}
          className="composer"
          rows={size.rows}
          value={text}
          disabled={dead}
          placeholder="Message Claude, or type / for commands"
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const files = [...e.clipboardData.files].filter((f) =>
              f.type.startsWith("image/"),
            );
            // Office apps copy text with a picture of it: the text wins.
            if (!files.length || e.clipboardData.getData("text/plain")) return;
            e.preventDefault();
            drafts.add(files);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              onSend();
            }
          }}
        />
        <div className="composer-foot">
          <span>
            {drafts.pending
              ? "Preparing image..."
              : "Enter sends, Shift+Enter adds a line, images paste or drop"}
          </span>
          <span>
            {lineCount} {lineCount === 1 ? "line" : "lines"}
          </span>
        </div>
      </div>
      {chat.status === "running" ? (
        <button className="btn danger" onClick={onStop}>
          Stop
        </button>
      ) : (
        <button
          className="btn primary"
          disabled={
            (!text.trim() && !drafts.images.length) || drafts.pending || dead
          }
          onClick={onSend}
        >
          Send
        </button>
      )}
    </div>
  );
}
