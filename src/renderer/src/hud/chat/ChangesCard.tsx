// The "Files changed" card after a turn: files with +/- counts, an inline diff each, and a confirmed revert.
import { useState } from "react";
import type { ChatItem } from "./chatState";

function DiffText({ text }: { text: string }): React.JSX.Element {
  return (
    <pre className="tool-body changes-diff">
      {text.split("\n").map((l, i) => (
        <span
          key={i}
          className={
            l.startsWith("+") ? "diff-add" : l.startsWith("-") ? "diff-del" : l.startsWith("@@") ? "dim" : undefined
          }
        >
          {l}
          {"\n"}
        </span>
      ))}
    </pre>
  );
}

export function ChangesCard({
  tabId,
  item,
  canRevert,
}: {
  tabId: string;
  item: Extract<ChatItem, { kind: "changes" }>;
  canRevert: boolean;
}): React.JSX.Element {
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const added = item.files.reduce((n, f) => n + f.added, 0);
  const removed = item.files.reduce((n, f) => n + f.removed, 0);

  const revert = (path: string): void => {
    setAsking(null);
    setError(null);
    window.hub.sessions
      .revertFile(tabId, item.id, path)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <details className="tool changes" data-testid="changes-card">
      <summary>
        <span className="tool-name">Files changed</span>
        <span className="tool-target">
          {item.files.length} {item.files.length === 1 ? "file" : "files"}
        </span>
        {added > 0 && <span className="diff-add">+{added}</span>}
        {removed > 0 && <span className="diff-del">-{removed}</span>}
      </summary>
      {item.files.map((f) => (
        <details key={f.path} className="changes-file">
          <summary>
            <span className="tool-target">{f.path}</span>
            <span className="dim">{f.status}</span>
            {f.added > 0 && <span className="diff-add">+{f.added}</span>}
            {f.removed > 0 && <span className="diff-del">-{f.removed}</span>}
            {f.reverted && <span className="dim">reverted</span>}
          </summary>
          {f.note ? <p className="dim">{f.note}</p> : <DiffText text={f.diff} />}
          {f.revertable && !f.reverted && (
            <div className="changes-actions">
              {asking === f.path ? (
                <>
                  <span className="dim">Put this file back as it was before the turn?</span>
                  <button className="btn danger" onClick={() => revert(f.path)}>
                    Revert
                  </button>
                  <button className="btn" onClick={() => setAsking(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button className="btn" disabled={!canRevert} onClick={() => setAsking(f.path)}>
                  Revert this file
                </button>
              )}
            </div>
          )}
        </details>
      ))}
      {error && <p className="error">{error}</p>}
    </details>
  );
}
