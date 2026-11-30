// Warnings above the transcript: folder trust and bypass-permissions mode.
import { useEffect, useState } from "react";

export function ChatBanners({
  path,
  bypass,
  attempt,
}: {
  path: string;
  bypass: boolean;
  /** Runs a session call and shows its error in the chat. */
  attempt(op: Promise<void>): void;
}): React.JSX.Element {
  const [trusted, setTrusted] = useState(true);
  const [justTrusted, setJustTrusted] = useState(false);
  useEffect(() => {
    void window.hub.sessions.trusted(path).then(setTrusted).catch(() => undefined);
  }, [path]);

  return (
    <>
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
                  window.hub.sessions.trust(path).then(() => setJustTrusted(true)),
                )
              }
            >
              Trust this folder
            </button>
          )}
        </div>
      )}

      {bypass && (
        <div className="bypass-banner" role="alert">
          ⚠ Bypass permissions is ON — Claude runs every tool without asking.
        </div>
      )}
    </>
  );
}
