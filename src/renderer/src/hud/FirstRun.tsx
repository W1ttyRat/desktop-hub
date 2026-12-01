// First-run setup: a short guided flow (sign in, projects folder, mascot, voice) shown once on a new install.
import { useState } from 'react'
import type { AuthState } from '@shared/ipc'
import { FIRST_RUN_LINES, FIRST_RUN_STEPS, FIRST_RUN_TITLES, nextStep, type FirstRunStep } from '@shared/ui/firstRun'
import { SectionCard, Toggle } from '../ui/controls'
import { Mascot } from '../mascot/Mascot'
import { CharacterPicker } from '../mascot/page/parts'
import { AuthSetup } from './settings/AuthSetup'
import { ModelDownload } from './voice/ModelDownload'
import { setSpeakReplies, useSpeakReplies } from './voice/voiceSettings'

interface Props {
  auth: AuthState
  onAuth: (s: AuthState) => void
  /** Finished or skipped everything. */
  onDone: () => void
}

export function FirstRun({ auth, onAuth, onDone }: Props): React.JSX.Element {
  const [step, setStep] = useState<FirstRunStep>('signin')
  const [folders, setFolders] = useState(0)
  const speak = useSpeakReplies()
  const next = (): void => setStep(nextStep(step))
  const signedIn = auth.mode !== null

  return (
    <div className="first-run" data-testid="first-run">
      <div className="first-run-mascot">
        <Mascot />
        <div className="speech-bubble" aria-live="polite" data-testid="first-run-line">{FIRST_RUN_LINES[step]}</div>
      </div>
      <div className="first-run-main">
        <ol className="first-run-steps" aria-label="Setup steps">
          {FIRST_RUN_STEPS.map((s) => (
            <li key={s} aria-current={s === step ? 'step' : undefined}>{FIRST_RUN_TITLES[s]}</li>
          ))}
        </ol>

        {step === 'signin' &&
          (signedIn ? (
            <SectionCard title="Signed in" sub="Claude is connected.">
              <button className="btn primary" onClick={next}>Continue</button>
            </SectionCard>
          ) : (
            <>
              <AuthSetup state={auth} onDone={onAuth} />
              <div className="row"><button className="btn" onClick={next}>Skip for now</button></div>
            </>
          ))}

        {step === 'projects' && (
          <SectionCard title="Projects folder" sub="Folders in Documents show up as projects. Add another folder if your projects live elsewhere.">
            <div className="row">
              <button className="btn" onClick={() => void window.hub.projects.addManual().then(() => setFolders((n) => n + 1))}>
                Add a folder
              </button>
              {folders > 0 && <span className="dim">Added {folders}</span>}
            </div>
            <div className="row"><button className="btn primary" onClick={next}>{folders > 0 ? 'Continue' : 'Skip'}</button></div>
          </SectionCard>
        )}

        {step === 'mascot' && (
          <SectionCard title="Pick a mascot" sub="You can change this later on the mascot page.">
            <CharacterPicker />
            <div className="row"><button className="btn primary" onClick={next}>Continue</button></div>
          </SectionCard>
        )}

        {step === 'voice' && (
          <SectionCard title="Try voice (optional)" sub="Hold the mic button in a chat to talk. Replies can be read aloud.">
            <Toggle label="Speak replies" checked={speak} onChange={setSpeakReplies} />
            <div className="row"><ModelDownload model="voices" /></div>
            <div className="row"><button className="btn primary" onClick={next}>Continue</button></div>
          </SectionCard>
        )}

        {step === 'done' && (
          <SectionCard title="All set" sub="You can run this setup again from Home > Link status.">
            <button className="btn primary" onClick={onDone}>Open the hub</button>
          </SectionCard>
        )}

        {step !== 'done' && (
          <div className="row"><button className="btn" onClick={onDone} data-testid="first-run-skip-all">Skip setup</button></div>
        )}
      </div>
    </div>
  )
}
