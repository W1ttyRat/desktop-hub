/** Phase 67: appearance, size per place and movement inside the app. */
import { useState, useSyncExternalStore } from 'react'
import { isLive2dCharacter, type MascotStyle } from '@shared/mascot/live2d'
import { MASCOT_LIMITS, MASCOT_PLACES, MASCOT_SCALES, presetOf, presetSizes, type MascotPlace } from '@shared/mascot/rig'
import { ROAM_AREAS, type RoamArea } from '@shared/pet/roam'
import { MOVE_STYLES } from '@shared/mascot/zap'
import { Field, Segmented, SelectField, SliderField, Toggle } from '../../ui/controls'
import { getArtStyle, setArtStyle, stylesOf, subscribeArtStyle } from '../artStyle'
import { getCharacter, subscribeCharacter } from '../characters'
import { isBuiltinCharacter } from '../pictureLayout'
import { live2dStatus, subscribeLive2d } from '../live2d/live2dPlayer'
import { useMascotInputs } from '../MascotController'
import { loadSignatureFx, loadSmooth60, moveSettings, roamArea, saveMoveStyle, saveRoamArea, saveSignatureFx, saveSmooth60 } from '../roamSettings'
import { applySizes } from '../scaleSetting'
import { useToggles } from './reactionCards'

export function LookCard(): React.JSX.Element {
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const artStyle = useSyncExternalStore(subscribeArtStyle, () => getArtStyle(character))
  const live2dFailed = useSyncExternalStore(subscribeLive2d, () => artStyle === 'live2d' && isLive2dCharacter(character) && live2dStatus(character) === 'failed')
  const [signatureFx, setSignatureFx] = useState(loadSignatureFx)
  const [smooth60, setSmooth60] = useState(loadSmooth60)
  return (
    <>
      <SelectField
        label="Art style"
        help="Saved per character. Illustrated is the AI art, Smooth a cleaned-up copy, Pixel the same as pixel art. Live2D is a moving model"
        testId="mascot-art-style"
        value={artStyle}
        options={stylesOf(character).map((s) => ({ value: s, label: s }))}
        onChange={(v) => setArtStyle(character, v as MascotStyle)}
      />
      {live2dFailed && (
        <p className="error" data-testid="mascot-live2d-failed">
          {isBuiltinCharacter(character) ? 'Live2D did not load, showing Illustrated' : "This pack's model did not load, showing Shard"}
        </p>
      )}
      <Toggle
        label="Signature effects"
        help="Shard's crystals, Volt's arcs and the glow of Nyx's halo. Still in calm mode"
        testId="signature-fx"
        checked={signatureFx}
        onChange={(v) => {
          saveSignatureFx(v)
          setSignatureFx(v)
        }}
      />
      <Toggle
        label="Smoother movement (60 fps)"
        help="The walking and desktop mascot draws 60 frames a second instead of 30. Smoother, but uses more CPU"
        testId="smooth-60"
        checked={smooth60}
        onChange={(v) => {
          saveSmooth60(v)
          setSmooth60(v)
        }}
      />
    </>
  )
}

/** Each label names where the size applies. */
const PLACE_LABELS: Record<MascotPlace, string> = {
  panel: 'In the app panels',
  roam: 'Walking inside the app',
  pet: 'On the desktop (app minimized)'
}

export function SizeCard(): React.JSX.Element {
  const { sizes } = useMascotInputs()
  return (
    <div data-testid="mascot-sizes">
      <Field label="Preset">
        <Segmented
          label="Size preset"
          options={MASCOT_SCALES.map((s) => ({ value: s, label: s, testId: `mascot-size-${s}` }))}
          value={presetOf(sizes)}
          onChange={(s) => applySizes(presetSizes(s))}
        />
      </Field>
      {MASCOT_PLACES.map((place) => (
        <SliderField
          key={place}
          label={PLACE_LABELS[place]}
          testId={`mascot-size-${place}`}
          min={MASCOT_LIMITS[place].min}
          max={MASCOT_LIMITS[place].max}
          unit=" px"
          value={sizes[place]}
          onChange={(v) => applySizes({ ...sizes, [place]: v })}
        />
      ))}
    </div>
  )
}

const AREA_LABELS: Record<RoamArea, string> = {
  anywhere: 'anywhere',
  left: 'left half',
  right: 'right half',
  bottom: 'bottom of the window',
  off: 'off'
}

export function MovementCard(): React.JSX.Element {
  const [, rows] = useToggles()
  const [style, setStyle] = useState(moveSettings.style)
  const [area, setArea] = useState(roamArea.value)
  return (
    <>
      {rows([['roam', 'Walks around the app', 'Moves about, notices what you do and may ask questions']])}
      <Field label="Movement style">
        <Segmented
          label="Movement style"
          testId="move-style"
          options={MOVE_STYLES.map((s) => ({ value: s, label: s }))}
          value={style}
          onChange={(s) => {
            saveMoveStyle(s)
            setStyle(s)
          }}
        />
      </Field>
      <SelectField
        label="Roaming area"
        help="Where the mascot may walk inside this window"
        testId="roam-area"
        value={area}
        options={ROAM_AREAS.map((a) => ({ value: a, label: AREA_LABELS[a] }))}
        onChange={(v) => {
          saveRoamArea(v as RoamArea)
          setArea(v as RoamArea)
        }}
      />
    </>
  )
}
