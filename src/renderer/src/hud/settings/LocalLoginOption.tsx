// Auth mode (b). Only bundled when the compile-time flag ALLOW_LOCAL_LOGIN is on (dev, build:personal).
// Remove this file (or ship only build:public) before the repo goes public.
import { useState } from 'react'
import type { AuthState } from '@shared/ipc'

interface Props {
  onDone: (s: AuthState) => void
  onError: (msg: string) => void
}

export function LocalLoginOption({ onDone, onError }: Props): React.JSX.Element {
  const [ack, setAck] = useState(false)
  return (
    <div className="auth-option warn">
      <h2>Use this PC's Claude Code login</h2>
      <p className="warning-text">
        PERSONAL USE ONLY. Anthropic's Agent SDK terms don't allow third-party apps to offer claude.ai login.
        This option reuses the login Claude Code already has on this machine and must never ship in a public build.
      </p>
      <label className="row check">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I understand this is for my
        own use on this PC only.
      </label>
      <button
        className="btn"
        disabled={!ack}
        onClick={() =>
          void window.hub.auth
            .choose({ mode: 'local-login', acknowledgeWarning: true })
            .then(onDone, (e: unknown) => onError(String(e)))
        }
      >
        Use local login
      </button>
    </div>
  )
}
