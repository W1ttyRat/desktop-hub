// Card for Claude's AskUserQuestion: pick options or type an own answer, step through several questions, submit or skip.
import { useEffect, useRef, useState } from 'react'
import type { AskQuestion, QuestionAnswer } from '@shared/ipc'
import { Frame } from '../common/Frame'
import { Markdown } from '../common/Markdown'

interface Props {
  requestId: string
  questions: AskQuestion[]
  queued: number
  onSubmit: (requestId: string, answer: QuestionAnswer) => void
  onSkip: (requestId: string) => void
}

interface Draft {
  picked: number[]
  other: string
}

/** The answer text for one question; null while nothing is chosen. */
export function answerText(q: AskQuestion, d: Draft): string | null {
  const labels = d.picked.slice().sort().map((i) => q.options[i].label)
  const own = d.other.trim()
  if (!q.multiSelect) return own || labels[0] || null
  const all = own ? [...labels, own] : labels
  return all.length ? all.join(', ') : null
}

/** The draft lives in this component, which stays mounted while its tab is in the background. */
export function QuestionPanel({ requestId, questions, queued, onSubmit, onSkip }: Props): React.JSX.Element {
  const [step, setStep] = useState(0)
  const [focus, setFocus] = useState(0)
  const [drafts, setDrafts] = useState<Draft[]>(() => questions.map(() => ({ picked: [], other: '' })))
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => root.current?.focus(), [])
  const q = questions[step]
  const d = drafts[step]
  const last = step === questions.length - 1
  const answers = questions.map((qq, i) => answerText(qq, drafts[i]))
  const complete = answers.every((a) => a !== null)

  const patch = (next: Draft): void => setDrafts((all) => all.map((x, i) => (i === step ? next : x)))
  const pick = (i: number): void => {
    setFocus(i)
    if (q.multiSelect) patch({ ...d, picked: d.picked.includes(i) ? d.picked.filter((x) => x !== i) : [...d.picked, i] })
    else patch({ picked: [i], other: '' })
  }
  const submit = (): void => {
    if (!complete) return
    onSubmit(requestId, { answers: Object.fromEntries(questions.map((qq, i) => [qq.question, answers[i] as string])) })
  }
  const advance = (): void => {
    if (answers[step] === null) return
    if (last) submit()
    else {
      setStep(step + 1)
      setFocus(0)
    }
  }

  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') return void (e.preventDefault(), onSkip(requestId))
    const target = e.target as HTMLElement
    const typing = target.tagName === 'INPUT'
    // Skip, Back, Submit and the step tabs keep their own Enter and Space.
    if (target.tagName === 'BUTTON' && !target.classList.contains('ask-option') && (e.key === 'Enter' || e.key === ' ')) return
    if (e.key === 'Enter') return void (e.preventDefault(), advance())
    if (typing) return
    const n = Number(e.key)
    if (n >= 1 && n <= q.options.length) return void (e.preventDefault(), pick(n - 1))
    if (e.key === 'ArrowDown') return void (e.preventDefault(), setFocus((focus + 1) % q.options.length))
    if (e.key === 'ArrowUp') return void (e.preventDefault(), setFocus((focus + q.options.length - 1) % q.options.length))
    if (e.key === ' ') return void (e.preventDefault(), pick(focus))
    if (e.key === 'ArrowRight' && step < questions.length - 1) return void (e.preventDefault(), (setStep(step + 1), setFocus(0)))
    if (e.key === 'ArrowLeft' && step > 0) return void (e.preventDefault(), (setStep(step - 1), setFocus(0)))
  }

  const preview = q.options[focus]?.preview

  return (
    <div
      className="perm-panel ask-panel"
      role="alertdialog"
      aria-label="Claude asks a question"
      tabIndex={-1}
      ref={root}
      onKeyDown={onKey}
    >
      <Frame live>
        {questions.length > 1 && (
          <div className="ask-steps" role="tablist">
            {questions.map((qq, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={i === step}
                className={`chip${i === step ? ' active' : ''}${answers[i] !== null ? ' done' : ''}`}
                onClick={() => (setStep(i), setFocus(0))}
              >
                {qq.header || `Question ${i + 1}`}
              </button>
            ))}
          </div>
        )}
        <div className="perm-head">
          {questions.length === 1 && q.header && <span className="chip">{q.header}</span>}{' '}
          <strong>{q.question}</strong>
          {queued > 0 && <span className="dim"> · {queued} more waiting</span>}
        </div>
        <div className="ask-body">
          <div className="ask-options" role={q.multiSelect ? 'group' : 'radiogroup'}>
            {q.options.map((o, i) => (
              <button
                key={i}
                role={q.multiSelect ? 'checkbox' : 'radio'}
                aria-checked={d.picked.includes(i)}
                className={`btn ask-option${d.picked.includes(i) ? ' picked' : ''}${focus === i ? ' focused' : ''}`}
                onClick={() => pick(i)}
                onMouseEnter={() => setFocus(i)}
                onFocus={() => setFocus(i)}
              >
                <span className="ask-key">{i + 1}</span>
                <span>
                  <strong>{o.label}</strong>
                  {o.description && <span className="dim ask-desc">{o.description}</span>}
                </span>
              </button>
            ))}
            <input
              className="ask-other"
              type="text"
              placeholder="Or type your own answer"
              aria-label="Your own answer"
              value={d.other}
              onChange={(e) => patch({ picked: q.multiSelect ? d.picked : [], other: e.target.value })}
            />
          </div>
          {preview && (
            <div className="ask-preview" aria-label="Option preview">
              <Markdown text={preview} />
            </div>
          )}
        </div>
        <div className="perm-actions">
          {step > 0 && (
            <button className="btn" onClick={() => (setStep(step - 1), setFocus(0))}>
              Back
            </button>
          )}
          {last ? (
            <button className="btn primary" disabled={!complete} onClick={submit}>
              Submit
            </button>
          ) : (
            <button className="btn primary" disabled={answers[step] === null} onClick={advance}>
              Next
            </button>
          )}
          <button className="btn danger" onClick={() => onSkip(requestId)} title="Esc">
            Skip
          </button>
        </div>
      </Frame>
    </div>
  )
}
