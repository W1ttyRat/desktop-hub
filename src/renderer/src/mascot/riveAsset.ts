import { RuntimeLoader } from '@rive-app/react-canvas'
import wasmUrl from '@rive-app/canvas/rive.wasm?url'

/** `resources/mascot.riv` if it exists (glob = no build error when the art isn't made yet). */
const found = import.meta.glob('../../../../resources/mascot.riv', {
  query: '?url',
  import: 'default',
  eager: true
}) as Record<string, string>

export const mascotRivUrl: string | null = Object.values(found)[0] ?? null

/** Bundled wasm: the strict CSP forbids the runtime's default CDN fetch. */
RuntimeLoader.setWasmUrl(wasmUrl)

/** State machine + input names the .riv must expose (see mascot/README.md). */
export const RIVE_STATE_MACHINE = 'Wisp'
export const RIVE_INPUTS = {
  state: 'state',
  emotion: 'emotion',
  isTalking: 'isTalking',
  lookX: 'lookX',
  lookY: 'lookY',
  blink: 'blink',
  poke: 'poke',
  visemeIndex: 'visemeIndex'
} as const
