import type { PermissionDecision } from '@shared/ipc'
import type { PermissionRequest } from './chatState'
import { Frame } from '../common/Frame'
import { Splitter } from '../shell/Splitter'

interface Props {
  request: PermissionRequest
  /** More approvals waiting behind this one. */
  queued: number
  onDecide: (requestId: string, decision: PermissionDecision) => void
}

/** The oldest pending tool approval; blocks nothing else in the HUD, but Claude waits for the answer. */
export function PermissionPanel({ request, queued, onDecide }: Props): React.JSX.Element {
  return (
    <div className="perm-panel" role="alertdialog" aria-label="Permission request">
      <Frame live>
        <div className="perm-head">
          <strong>{request.title ?? `Claude wants to use ${request.toolName}`}</strong>
          {queued > 0 && <span className="dim"> · {queued} more waiting</span>}
        </div>
        {request.reason && <p className="dim perm-reason">{request.reason}</p>}
        <Splitter size="permBody" axis="y" grow={-1} label="Height of the request details" />
        <pre className="tool-body">{request.input}</pre>
        <div className="perm-actions">
          <button className="btn primary" onClick={() => onDecide(request.requestId, 'allow')}>
            Allow once
          </button>
          <button
            className="btn"
            disabled={!request.canAlwaysAllow}
            title="Remember for this project (stored by the hub, not in the project folder)"
            onClick={() => onDecide(request.requestId, 'always')}
          >
            Always allow
          </button>
          <button className="btn danger" onClick={() => onDecide(request.requestId, 'deny')}>
            Deny
          </button>
        </div>
      </Frame>
    </div>
  )
}
