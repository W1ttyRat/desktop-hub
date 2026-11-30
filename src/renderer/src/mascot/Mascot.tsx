import type { MascotController } from './MascotController'
import { SpriteMascot } from './SpriteMascot'
import type { MascotPlace } from '@shared/mascot/rig'
import type { ZapSource } from './zapPaint'

/** The mascot: Shard from sprite strips, or a picture character (see `characters.ts`). Reads the MascotController. */
export function Mascot(props: { controller?: MascotController; size?: number; place?: MascotPlace; pet?: boolean; fps?: number; zap?: ZapSource }): React.JSX.Element {
  return <SpriteMascot {...props} />
}
