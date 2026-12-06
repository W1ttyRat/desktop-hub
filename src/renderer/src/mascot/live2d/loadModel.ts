/**
 * Phase 40: loads Cubism Core, pixi and one model, and renders it to an offscreen WebGL canvas. Imported on demand only.
 * `@pixi/unsafe-eval` replaces pixi's `new Function` uniform code, so the CSP stays without `unsafe-eval`.
 */
import type { Renderer as PixiRenderer } from '@pixi/core'
import { ADDED_AFTER_PHYSICS, PHYSICS_INPUTS, type Live2dModelId } from '@shared/mascot/live2d'
import { modelSource } from './modelSource'

const coreUrls = import.meta.glob('../../../../../resources/live2d/core/*.js', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>

let corePromise: Promise<void> | null = null
/** pixi-live2d-display throws at import when Core is not there yet, so Core comes first as a plain script. */
function loadCore(): Promise<void> {
  corePromise ??= (async () => {
    const load = Object.values(coreUrls)[0]
    if (!load) throw new Error('Cubism Core is not in resources/live2d/core')
    const src = await load()
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement('script')
      s.src = src
      s.onload = () => resolve()
      s.onerror = () => reject(new Error('Cubism Core did not load'))
      document.head.append(s)
    })
  })()
  return corePromise
}

export interface ModelView {
  canvas: HTMLCanvasElement
  /** Model canvas size in model px. */
  modelW: number
  modelH: number
  /** Draws the model with these parameters; `scale`, `x`, `y` are in canvas px. */
  render(params: Record<string, number>, at: { scale: number; x: number; y: number }, dtMs: number): void
  resize(w: number, h: number): void
  /** The part (art mesh) that reaches highest in the pose last rendered. */
  topPart(): number
  /** A part's bounds in model px, in the pose last rendered. */
  partBounds(index: number): { left: number; right: number; top: number; bottom: number }
  destroy(): void
}

/** One per window: the Cubism shaders are a singleton of the library and only work in the context that made them. */
let shared: PixiRenderer | null = null

export async function loadModel(id: Live2dModelId, onLost: () => void): Promise<ModelView> {
  await loadCore()
  const [{ Renderer, ShaderSystem }, { install }, { Live2DModel, Cubism4ModelSettings }] = await Promise.all([
    import('@pixi/core'),
    import('@pixi/unsafe-eval'),
    import('pixi-live2d-display/cubism4')
  ])
  install({ ShaderSystem })
  // Settings are built here: Vite renames the files, so the relative paths of a model3.json would not resolve.
  const source = await modelSource(id)
  const settings = new Cubism4ModelSettings({ url: document.baseURI, Version: 3, FileReferences: { Moc: source.moc, Textures: source.textures, Physics: source.physics } })
  // Every path is a whole URL already; the library's own resolving would mangle a pack's blob URLs.
  settings.resolveURL = (path: string) => path
  const model = await Live2DModel.from(settings, { autoInteract: false, autoUpdate: false }).finally(() => source.release())
  const renderer = (shared ??= new Renderer({ width: 64, height: 64, backgroundAlpha: 0, antialias: true }))
  const canvas = renderer.view
  canvas.addEventListener('webglcontextlost', onLost)
  let params: Record<string, number> = {}
  const core = model.internalModel.coreModel as unknown as { setParameterValueById(id: string, v: number): void; addParameterValueById(id: string, v: number): void }
  // Physics runs before `beforeModelUpdate` and the library restores saved values afterwards, so its inputs are written
  // earlier, in `afterMotionUpdate`, where the saved values are taken after them.
  const hasPhysics = !!source.physics
  const write = (inputs: boolean): void => {
    for (const [id, v] of Object.entries(params)) {
      if (PHYSICS_INPUTS.has(id) !== inputs) continue
      if (!inputs && hasPhysics && ADDED_AFTER_PHYSICS.has(id)) core.addParameterValueById(id, v)
      else core.setParameterValueById(id, v)
    }
  }
  model.internalModel.on('afterMotionUpdate', () => write(true))
  model.internalModel.on('beforeModelUpdate', () => write(false))
  const partBounds: ModelView['partBounds'] = (index) => {
    const v = model.internalModel.getDrawableVertices(index)
    const out = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
    for (let i = 0; i < v.length; i += 2) {
      out.left = Math.min(out.left, v[i])
      out.right = Math.max(out.right, v[i])
      out.top = Math.min(out.top, v[i + 1])
      out.bottom = Math.max(out.bottom, v[i + 1])
    }
    return out
  }
  return {
    canvas,
    partBounds,
    topPart() {
      const ids = (model.internalModel as unknown as { getDrawableIDs(): string[] }).getDrawableIDs()
      const tops = ids.map((_, i) => partBounds(i).top)
      return tops.indexOf(Math.min(...tops))
    },
    modelW: model.internalModel.width,
    modelH: model.internalModel.height,
    render(p, at, dtMs) {
      params = p
      model.scale.set(at.scale)
      model.position.set(at.x, at.y)
      model.update(Math.max(1, dtMs))
      renderer.render(model)
    },
    resize: (w, h) => renderer.resize(w, h),
    destroy() {
      canvas.removeEventListener('webglcontextlost', onLost)
      model.destroy()
    }
  }
}
