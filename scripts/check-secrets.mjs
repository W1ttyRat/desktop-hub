// Pre-commit guard: reject staged additions that look like an Anthropic API key.
// Run by simple-git-hooks (see package.json). Do not bypass with --no-verify.
import { execFileSync } from 'node:child_process'

const KEY = /sk-ant-[A-Za-z0-9_-]{10,}/

const diff = execFileSync('git', ['diff', '--cached', '-U0', '--no-color', '--no-ext-diff'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024
})

let file = ''
const hits = []
for (const line of diff.split('\n')) {
  if (line.startsWith('+++ ')) {
    file = line.slice(4).replace(/^b\//, '')
  } else if (line.startsWith('+') && KEY.test(line)) {
    hits.push(file)
  }
}

if (hits.length > 0) {
  console.error('\n[check-secrets] Commit blocked: staged text looks like an Anthropic API key (sk-ant-...).')
  for (const f of new Set(hits)) console.error(`  - ${f}`)
  console.error('Remove the key (store it with the app\'s safeStorage or in .env, which is git-ignored).\n')
  process.exit(1)
}
