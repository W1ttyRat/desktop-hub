// Claude's AskUserQuestion tool: typed questions, the answer payload, input parsing and the readable summary.

export interface AskOption {
  label: string
  description: string
  /** Markdown shown beside the option while it is focused. */
  preview?: string
}

export interface AskQuestion {
  question: string
  /** Short chip text. */
  header: string
  options: AskOption[]
  multiSelect: boolean
}

/** The user's reply: question text -> label (multi-select: labels joined with ", "; own answer: typed text). */
export interface QuestionAnswer {
  answers: Record<string, string>
}

export const ASK_TOOL = 'AskUserQuestion'
export const PLAN_TOOL = 'ExitPlanMode'

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

/** Validates the tool input; null when it is not a usable question set. */
export function parseQuestions(input: unknown): AskQuestion[] | null {
  const raw = (input as { questions?: unknown } | null)?.questions
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 4) return null
  const out: AskQuestion[] = []
  for (const q of raw as Record<string, unknown>[]) {
    const question = str(q?.question)
    if (!question || out.some((x) => x.question === question) || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) return null
    const options: AskOption[] = []
    for (const o of q.options as Record<string, unknown>[]) {
      const label = str(o?.label)
      if (!label) return null
      const preview = str(o.preview)
      options.push({ label, description: typeof o.description === 'string' ? o.description : '', ...(preview ? { preview } : {}) })
    }
    out.push({ question, header: typeof q.header === 'string' ? q.header : '', options, multiSelect: q.multiSelect === true })
  }
  return out
}

/** Answers must be non-empty text for exactly the asked questions. */
export function validAnswer(questions: AskQuestion[], a: unknown): a is QuestionAnswer {
  const answers = (a as QuestionAnswer | null)?.answers
  if (!answers || typeof answers !== 'object') return false
  return questions.every((q) => typeof answers[q.question] === 'string' && answers[q.question].trim() !== '')
}

/** Readable lines for a transcript: "Header: question -> answer". `result` is the tool result text, if any. */
export function summarizeQuestions(input: string, result?: string): string[] | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(input)
  } catch {
    return null
  }
  const qs = parseQuestions(parsed)
  if (!qs) return null
  const answers: Record<string, string> = {}
  for (const m of (result ?? '').matchAll(/"([^"]+)"="([^"]*)"/g)) answers[m[1]] = m[2]
  return qs.map((q) => {
    const a = answers[q.question]
    return `${q.header ? `${q.header}: ` : ''}${q.question}${a !== undefined ? ` -> ${a}` : ''}`
  })
}
