import { describe, expect, it } from 'vitest'
import type { Project } from '@shared/ipc'
import { filterProjects } from './ProjectGridFilter'

const p = (name: string, hidden = false): Project => ({
  path: `C:\\Users\\me\\Documents\\${name}`,
  name,
  source: 'documents',
  missing: false,
  pinned: false,
  hidden
})

describe('filterProjects', () => {
  const list = [p('desktop-hub'), p('GodotGame'), p('secret', true)]

  it('matches name case-insensitively and requires every term', () => {
    expect(filterProjects(list, 'godot', false).map((x) => x.name)).toEqual(['GodotGame'])
    expect(filterProjects(list, 'desk hub', false).map((x) => x.name)).toEqual(['desktop-hub'])
    expect(filterProjects(list, 'desk zzz', false)).toEqual([])
  })

  it('hides hidden projects unless asked', () => {
    expect(filterProjects(list, '', false).map((x) => x.name)).toEqual(['desktop-hub', 'GodotGame'])
    expect(filterProjects(list, 'secret', true).map((x) => x.name)).toEqual(['secret'])
  })
})
