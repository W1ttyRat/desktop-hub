import { useState, useSyncExternalStore } from 'react'
import { Feat } from '../hud/Feat'
import { MASCOT_EMOTIONS, MASCOT_STATES, type MascotToggles } from '@shared/mascot'
import { mascotDirector } from './director'
import { REACTION_LEVELS, type ReactionLevel } from '@shared/reactions'
import { BREAK_MODES, type BreakMode } from '@shared/breaks'
import { loadBreakMode, saveBreakMode, loadLevel, loadPersonaSettings, saveLevel, personaSpeaker, savePersonaSettings, saveToggle } from './useMascotHost'
import { SpeechBubble } from './SpeechBubble'
import { CHATTINESS, type Chattiness } from '@shared/ask'
import { askGate, saveChattiness } from './roamSettings'
import { MASCOT_SCALES, type MascotScale } from '@shared/rig'
import { applyScale } from './scaleSetting'
import { getCharacter, setCharacter, subscribeCharacter } from './characters'
import { CHARACTER_LABELS, MASCOT_CHARACTERS, type MascotCharacter } from './pictureLayout'
import { MOVE_STYLES, type MoveStyle } from '@shared/zap'
import { companionSettings, moveSettings, saveCalm, saveCompanion, saveMoveStyle } from './roamSettings'
import { NAP_MINUTES_RANGE } from '@shared/desktop'

const TOGGLES: [keyof MascotToggles, string][] = [
  ['activity', '6a Claude activity'],
  ['interactions', '6b interactions'],
  ['idle', '6c idle life'],
  ['system', '6d system events'],
  ['petHover', 'pet: hover'],
  ['petClick', 'pet: click'],
  ['petWake', 'pet: wake-up'],
  ['praise', 'praise'],
  ['roam', 'roams the HUD']
]
import { mascotController, useMascotInputs } from './MascotController'
import { Mascot } from './Mascot'
import { getArtStyle, setArtStyle, stylesOf, subscribeArtStyle } from './artStyle'
import { live2dStatus, subscribeLive2d } from './live2d/live2dPlayer'
import { isLive2dCharacter, type MascotStyle } from '@shared/live2d'
import { getHologram, setHologram, subscribeHologram } from './holoSetting'

/** Mascot preview plus a button for every state, emotion and trigger. */
export function MascotDebugPanel(): React.JSX.Element {
  const m = useMascotInputs()
  const d = mascotController.dispatch
  const [persona, setPersona] = useState(() => ({ ...personaSpeaker.settings, ...loadPersonaSettings() }))
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const artStyle = useSyncExternalStore(subscribeArtStyle, () => getArtStyle(character))
  const live2dFailed = useSyncExternalStore(subscribeLive2d, () => artStyle === 'live2d' && isLive2dCharacter(character) && live2dStatus(character) === 'failed')
  const holo = useSyncExternalStore(subscribeHologram, getHologram)
  const [level, setLevel] = useState<ReactionLevel>(loadLevel)
  const [breakMode, setBreakMode] = useState<BreakMode>(loadBreakMode)
  const [snoozed, setSnoozed] = useState(() => mascotDirector.breaksSnoozed)
  const [chat, setChat] = useState<Chattiness>(askGate.level)
  const [move, setMove] = useState(() => ({ ...moveSettings }))
  const [comp, setComp] = useState(() => ({ ...companionSettings }))
  const [toggles, setToggles] = useState(() => ({ ...mascotDirector.toggles }))
  return (
    <section className="panel mascot-panel">
      <h1 className="panel-title">Mascot</h1>
      <div className="mascot-row">
        <Mascot />
        <SpeechBubble />
        <div className="mascot-controls">
          <div className="row" data-testid="mascot-states">
            {MASCOT_STATES.map((state) => (
              <button
                key={state}
                className={`btn${m.state === state ? ' primary' : ''}`}
                onClick={() => d({ type: 'setState', state })}
              >
                {state}
              </button>
            ))}
          </div>
          <div className="row">
            {MASCOT_EMOTIONS.map((emotion) => (
              <button
                key={emotion}
                className={`btn${m.emotion === emotion ? ' primary' : ''}`}
                onClick={() => d({ type: 'setEmotion', emotion })}
              >
                {emotion}
              </button>
            ))}
          </div>
          <div className="row">
            <button className="btn" onClick={() => d({ type: 'blink' })}>
              blink
            </button>
            <button className="btn" onClick={() => d({ type: 'poke' })}>
              poke
            </button>
            <button className="btn" onClick={() => d({ type: 'setTalking', value: !m.isTalking })}>
              isTalking: {String(m.isTalking)}
            </button>
          </div>
          <div className="row" data-testid="mascot-toggles">
            {TOGGLES.map(([key, label]) => (
              <label key={key} className="dim">
                <input
                  type="checkbox"
                  checked={toggles[key]}
                  onChange={(e) => {
                    saveToggle(key, e.target.checked)
                    setToggles({ ...mascotDirector.toggles })
                  }}
                />{' '}
                {label}
              </label>
            ))}
            <label className="dim">
              reactions{' '}
              <select
                value={level}
                onChange={(e) => {
                  const l = e.target.value as ReactionLevel
                  saveLevel(l)
                  setLevel(l)
                }}
              >
                {REACTION_LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <label className="dim">
              character{' '}
              <select data-testid="mascot-character" value={character} onChange={(e) => setCharacter(e.target.value as MascotCharacter)}>
                {MASCOT_CHARACTERS.map((c) => (
                  <option key={c} value={c}>
                    {CHARACTER_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="dim" title="Per character. Illustrated is the AI art; Smooth is a cleaned-up copy of it; Pixel is the same art as pixel art. Clips without art yet reuse the idle drawing. Live2D (Shard, Volt) is a moving model; sitting uses Illustrated until the seated model loads">
              art style{' '}
              <select data-testid="mascot-art-style" value={artStyle} onChange={(e) => setArtStyle(character, e.target.value as MascotStyle)}>
                {stylesOf(character).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {live2dFailed && <span data-testid="mascot-live2d-failed"> Live2D did not load, showing Illustrated</span>}
            </label>
            <label className="dim" title="Particles, projector rings and scanlines around the character. Off = the character alone">
              <input type="checkbox" data-testid="mascot-hologram" checked={holo} onChange={(e) => setHologram(e.target.checked)} /> hologram backdrop
            </label>
            <label className="dim">
              size{' '}
              <select data-testid="mascot-size" value={m.scale} onChange={(e) => applyScale(e.target.value as MascotScale)}>
                {MASCOT_SCALES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="dim">
              movement{' '}
              <select
                data-testid="move-style"
                value={move.style}
                onChange={(e) => {
                  saveMoveStyle(e.target.value as MoveStyle)
                  setMove({ ...moveSettings })
                }}
              >
                {MOVE_STYLES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="dim" title="Fewer, slower flashes: never more than about 3 per second">
              <input
                type="checkbox"
                data-testid="move-calm"
                checked={move.calm}
                onChange={(e) => {
                  saveCalm(e.target.checked)
                  setMove({ ...moveSettings })
                }}
              />{' '}
              calm
            </label>
            <label className="dim" title="She sits on the top edge of your other windows (only window positions are read; titles never are)">
              <input
                type="checkbox"
                data-testid="companion-perch"
                checked={comp.perch}
                onChange={(e) => {
                  saveCompanion({ perch: e.target.checked })
                  setComp({ ...companionSettings })
                }}
              />{' '}
              perch on windows
            </label>
            <label className="dim" title="After a while without keyboard or mouse input (or at night, in your quiet hours) she lies down and sleeps">
              <input
                type="checkbox"
                data-testid="companion-nap"
                checked={comp.nap}
                onChange={(e) => {
                  saveCompanion({ nap: e.target.checked })
                  setComp({ ...companionSettings })
                }}
              />{' '}
              nap when I'm away
              <input
                type="number"
                data-testid="companion-nap-minutes"
                min={NAP_MINUTES_RANGE.min}
                max={NAP_MINUTES_RANGE.max}
                value={comp.napMinutes}
                disabled={!comp.nap}
                style={{ width: 52, marginLeft: 6 }}
                onChange={(e) => {
                  saveCompanion({ napMinutes: Number(e.target.value) })
                  setComp({ ...companionSettings })
                }}
              />{' '}
              min
            </label>
            <label className="dim" title="Only whether something is playing is read, never what. Off in calm mode">
              <input
                type="checkbox"
                data-testid="companion-dance"
                checked={comp.dance}
                disabled={move.calm}
                onChange={(e) => {
                  saveCompanion({ dance: e.target.checked })
                  setComp({ ...companionSettings })
                }}
              />{' '}
              dance when music plays
            </label>
            <label className="dim">
              chattiness{' '}
              <select
                data-testid="chattiness"
                value={chat}
                onChange={(e) => {
                  const c = e.target.value as Chattiness
                  saveChattiness(c)
                  setChat(c)
                }}
              >
                {CHATTINESS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <button className="btn" onClick={() => mascotDirector.onSystem({ type: 'notification' })}>
              fake notification
            </button>
          </div>
          <div className="row" data-testid="mascot-care">
            <button className="btn primary" data-testid="praise-btn" disabled={!toggles.praise} onClick={() => mascotDirector.praise()}>
              Praise the mascot
            </button>
            <label className="dim">
              break reminders{' '}
              <select
                data-testid="break-mode"
                value={breakMode}
                onChange={(e) => {
                  const m = e.target.value as BreakMode
                  saveBreakMode(m)
                  setBreakMode(m)
                }}
              >
                {BREAK_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m === 'off' ? 'off' : m === 'normal' ? 'normal (every ~60 min)' : 'often (every ~30 min)'}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn"
              onClick={() => {
                mascotDirector.snoozeBreaks()
                setSnoozed(true)
              }}
            >
              {snoozed ? 'Snoozed (30 min)' : 'Snooze 30 min'}
            </button>
            <button className="btn" data-testid="break-now" title="Debug: show a break reminder now" onClick={() => mascotDirector.triggerBreak()}>
              remind me now
            </button>
          </div>
          <div className="row" data-testid="persona-settings">
            <label className="dim">
              <input
                type="checkbox"
                checked={persona.enabled}
                onChange={(e) => {
                  const next = { ...persona, enabled: e.target.checked }
                  savePersonaSettings(next)
                  setPersona(next)
                }}
              />{' '}
              speech bubbles
            </label>
            <label className="dim" title="Asks Claude (Haiku) for a new line now and then; falls back to built-in lines.">
              <input
                type="checkbox"
                checked={persona.fresh}
                disabled={!persona.enabled}
                onChange={(e) => {
                  const next = { ...persona, fresh: e.target.checked }
                  savePersonaSettings(next)
                  setPersona(next)
                }}
              />{' '}
              <Feat id="persona-fresh">fresh lines from Claude</Feat>
            </label>
          </div>
          <p className="dim">
            state={m.state} emotion={m.emotion} look=({m.lookX.toFixed(2)}, {m.lookY.toFixed(2)}) viseme={m.visemeIndex}
          </p>
        </div>
      </div>
    </section>
  )
}
