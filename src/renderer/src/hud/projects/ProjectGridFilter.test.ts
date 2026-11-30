import { describe, expect, it } from 'vitest'
import type { Project } from '@shared/ipc'
import { filterProjects } from './ProjectGridFilter'

const p = (name: string): Project => ({
  path: `C:\\Users\\me\\Documents\\${name}`,
  name,
  source: 'documents',
  missing: false,
  pinned: false,
  hidden: false,
  activity: null
})

describe('filterProjects', () => {
  const list = [p('desktop-hub'), p('GodotGame')]

  it('matches name case-insensitively and requires every term', () => {
    expect(filterProjects(list, 'godot').map((x) => x.name)).toEqual(['GodotGame'])
    expect(filterProjects(list, 'desk hub').map((x) => x.name)).toEqual(['desktop-hub'])
    expect(filterProjects(list, 'desk zzz')).toEqual([])
    expect(filterProjects(list, '  ')).toHaveLength(2)
  })
})
