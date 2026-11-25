/**
 * Phase 40: loads Cubism Core, pixi and one model, and renders it to an offscreen WebGL canvas. Imported on demand only.
 * `@pixi/unsafe-eval` replaces pixi's `new Function` uniform code, so the CSP stays without `unsafe-eval`.
 */
import type { Renderer as PixiRenderer } from '@pixi/core'
import type { Live2dCharacter } from '@shared/live2d'

const coreUrls = import.meta.glob('../../../../../resources/live2d/core/*.js', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>
const files = import.meta.glob('../../../../../resources/live2d/*/*.{moc3,png}', { query: '?url', import: 'default' }) as Record<string, () => Promise<string>>

async function urlOf(end: string): Promise<string> {
  const key = Object.keys(files).find((k) => k.endsWith(end))
  if (!key) throw new Error(`missing ${end}`)
  return new URL(await files[key](), document.baseURI).href
}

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
  destroy(): void
}

/** One per window: the Cubism shaders are a singleton of the library and only work in the context that made them. */
let shared: PixiRenderer | null = null

export async function loadModel(char: Live2dCharacter, onLost: () => void): Promise<ModelView> {
  await loadCore()
  const [{ Renderer, ShaderSystem }, { install }, { Live2DModel }, moc, texture] = await Promise.all([
    import('@pixi/core'),
    import('@pixi/unsafe-eval'),
    import('pixi-live2d-display/cubism4'),
    urlOf(`/live2d/${char}/${char}.moc3`),
    urlOf(`/live2d/${char}/texture_00.png`)
  ])
  install({ ShaderSystem })
  // Settings are built here: Vite renames the files, so the relative paths of a model3.json would not resolve.
  const model = await Live2DModel.from(
    { url: document.baseURI, Version: 3, FileReferences: { Moc: moc, Textures: [texture] } },
    { autoInteract: false, autoUpdate: false }
  )
  const renderer = (shared ??= new Renderer({ width: 64, height: 64, backgroundAlpha: 0, antialias: true }))
  const canvas = renderer.view
  canvas.addEventListener('webglcontextlost', onLost)
  let params: Record<string, number> = {}
  const core = model.internalModel.coreModel as unknown as { setParameterValueById(id: string, v: number): void }
  model.internalModel.on('beforeModelUpdate', () => {
    for (const [id, v] of Object.entries(params)) core.setParameterValueById(id, v)
  })
  return {
    canvas,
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
