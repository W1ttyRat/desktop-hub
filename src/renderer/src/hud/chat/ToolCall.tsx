// One tool call in the transcript: a collapsible row with its input and result.
import type { ChatItem } from "./chatState";
import { Splitter } from "../shell/Splitter";
import { toolReadout } from "./toolReadout";

export function ToolCall({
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
