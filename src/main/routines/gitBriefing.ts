// Read-only git activity scan for the morning briefing. Never writes; one `git log` per project.
import { execFile } from 'node:child_process'
import type { Project } from '@shared/ipc'
import { buildBriefing, buildProject, parseCommits, type Briefing, type BriefingProject } from '@shared/notifications/routines'
import { readGitInfo } from '../projects/gitInfo'

function gitLog(cwd: string, sinceMs: number): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['--no-optional-locks', '-c', 'core.fsmonitor=false', 'log', '--all', `--since=${new Date(sinceMs).toISOString()}`, '--format=%h%x09%s'],
      { cwd, timeout: 8000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => resolve(err ? '' : stdout) // not a repo / no commits yet / git missing: nothing to report
    )
  })
}

async function scan(p: Project, since: number): Promise<BriefingProject> {
  const info = await readGitInfo(p.path)
  if (!info.isRepo) return buildProject(p.name, p.path, [], 0)
  return buildProject(p.name, p.path, parseCommits(await gitLog(p.path, since)), info.dirtyCount)
}

/** Scans projects a few at a time so a big Documents folder does not spawn dozens of git processes at once. */
export async function runGitBriefing(projects: Project[], since: number, now: number): Promise<Briefing> {
  const out: BriefingProject[] = []
  for (let i = 0; i < projects.length; i += 4) {
    out.push(...(await Promise.all(projects.slice(i, i + 4).map((p) => scan(p, since)))))
  }
  return buildBriefing(now, since, out)
}
