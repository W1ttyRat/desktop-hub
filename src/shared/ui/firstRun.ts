// First-run setup: the step list, the mascot's lines and the upgrade rule (pure, tested).

export const FIRST_RUN_STEPS = ['signin', 'projects', 'mascot', 'voice', 'done'] as const
export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number]

export const FIRST_RUN_TITLES: Record<FirstRunStep, string> = {
  signin: 'Sign in',
  projects: 'Projects folder',
  mascot: 'Pick a mascot',
  voice: 'Try voice',
  done: 'All set'
}

/** What the mascot says on each step. */
export const FIRST_RUN_LINES: Record<FirstRunStep, string> = {
  signin: "Hi, I'm your hub mascot. First I need a way to reach Claude.",
  projects: 'I list the folders in Documents as projects. Add another folder if yours live elsewhere.',
  mascot: 'Pick who sits on your desktop. You can swap any time.',
  voice: 'You can talk to me. Voice is optional, so skip it if you like.',
  done: "That's it. Open a project and we start."
}

/** The step after `step`; the last step stays. */
export function nextStep(step: FirstRunStep): FirstRunStep {
  return FIRST_RUN_STEPS[Math.min(FIRST_RUN_STEPS.indexOf(step) + 1, FIRST_RUN_STEPS.length - 1)]
}

/** Existing installs (any saved sign-in or window state) never see the setup: they count as done on upgrade. */
export function isExistingInstall(s: { authMode: unknown; encryptedApiKey: unknown; hudWindow: unknown }): boolean {
  return s.authMode !== null || s.encryptedApiKey !== null || s.hudWindow !== null
}
