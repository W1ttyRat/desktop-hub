// Phase 69: which folders the renderer may run git or a shell in: listed projects and their hub worktrees.
import { existsSync } from 'node:fs'
import { listKnownProjectPaths } from '../projects/service'
import { pathKey } from '../projects/scanner'
import { worktreeOwner } from './worktrees'

export async function knownWorkDir(raw: unknown): Promise<string> {
  if (typeof raw !== 'string' || !raw || !existsSync(raw)) throw new Error('Unknown project')
  const projects = await listKnownProjectPaths()
  if (projects.some((p) => pathKey(p) === pathKey(raw))) return raw
  if (await worktreeOwner(raw, projects)) return raw
  throw new Error('Unknown project')
}
