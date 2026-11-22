// Phase 1 packaging spike (throwaway, kept as a regression check): `Desktop Hub.exe --spike[=api-key|local-login]`
// Runs a hello-world query() and a Bash `git --version` turn, writes userData/spike.log, then quits.
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import type { AuthMode } from '@shared/ipc'
import { buildChildEnv } from './childEnv'
import { childEnvForCurrentAuth, LOCAL_LOGIN_AVAILABLE } from './auth'
import { oneShot } from './ping'
import { claudeExecutablePath } from './sdkPaths'

export async function runSpike(arg: string): Promise<number> {
  const log = join(app.getPath('userData'), 'spike.log')
  writeFileSync(log, '')
  const out = (line: string): void => {
    appendFileSync(log, line + '\n')
    console.log(line)
  }

  const requested = arg.includes('=') ? (arg.split('=')[1] as AuthMode) : null
  let env: Record<string, string | undefined>
  let mode: AuthMode
  if (requested === 'local-login') {
    if (!LOCAL_LOGIN_AVAILABLE) {
      out('FAIL local-login is compiled out of this build')
      return 1
    }
    mode = 'local-login'
    env = buildChildEnv('local-login', null)
  } else {
    ;({ mode, env } = childEnvForCurrentAuth())
  }

  out(`packaged=${app.isPackaged} mode=${mode} allowLocalLogin=${LOCAL_LOGIN_AVAILABLE}`)
  out(`parent has ANTHROPIC_API_KEY=${process.env.ANTHROPIC_API_KEY ? 'yes' : 'no'}; child has it=${env.ANTHROPIC_API_KEY ? 'yes' : 'no'}`)
  out(`exe=${claudeExecutablePath()}`)

  const hello = await oneShot('Reply with exactly the single word: pong', env)
  out(`hello ok=${hello.ok} apiKeySource=${hello.apiKeySource} text=${JSON.stringify(hello.text)} error=${hello.error ?? ''}`)

  const bash = await oneShot(
    'Run the shell command `git --version` with the Bash tool and reply with only its output.',
    env,
    { tools: ['Bash'], allowedTools: ['Bash'], maxTurns: 3, cwd: app.getPath('userData') }
  )
  out(`bash ok=${bash.ok} text=${JSON.stringify(bash.text)} error=${bash.error ?? ''}`)

  const pass = hello.ok && /pong/i.test(hello.text) && bash.ok && /git version/i.test(bash.text)
  out(pass ? 'SPIKE PASS' : 'SPIKE FAIL')
  return pass ? 0 : 1
}
