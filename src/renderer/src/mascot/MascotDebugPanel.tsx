import { useState, useSyncExternalStore } from 'react'
import { Feat } from '../hud/Feat'
import { MASCOT_EMOTIONS, MASCOT_STATES } from '@shared/mascot'
import { mascotDirector } from './director'
import { REACTION_LEVELS, type ReactionLevel } from '@shared/reactions'
import { BreakControls } from './BreakControls'
import { loadLevel, loadPersonaSettings, saveLevel, personaSpeaker, savePersonaSettings } from './useMascotHost'
import { SpeechBubble } from './SpeechBubble'
import { CHATTINESS, type Chattiness } from '@shared/ask'
import { askGate, saveChattiness } from './roamSettings'
import { SizeControls } from './SizeControls'
import { PetControls } from './PetControls'
import { getCharacter, setCharacter, subscribeCharacter } from './characters'
import { CHARACTER_LABELS, MASCOT_CHARACTERS, type MascotCharacter } from './pictureLayout'
import { MOVE_STYLES, type MoveStyle } from '@shared/zap'
import { companionSettings, loadSignatureFx, moveSettings, saveCompanion, saveMoveStyle, saveSignatureFx } from './roamSettings'
import { NAP_MINUTES_RANGE } from '@shared/desktop'
import { AnimationTestControls } from './AnimationTestControls'
import { useAnimationTest } from './useAnimationTest'
import { ControlGroup } from './ControlGroup'
import { ReactionToggles } from './ReactionToggles'

import { mascotController, useMascotInputs } from './MascotController'
import { Mascot } from './Mascot'
import { getArtStyle, setArtStyle, stylesOf, subscribeArtStyle } from './artStyle'
import { live2dStatus, subscribeLive2d } from './live2d/live2dPlayer'
import { isLive2dCharacter, type MascotStyle } from '@shared/live2d'

/** The Mascot page: preview, settings grouped under headings, and test controls. */
export function MascotDebugPanel(): React.JSX.Element {
  const m = useMascotInputs()
  const test = useAnimationTest()
  const d = mascotController.dispatch
  const [persona, setPersona] = useState(() => ({ ...personaSpeaker.settings, ...loadPersonaSettings() }))
  const character = useSyncExternalStore(subscribeCharacter, getCharacter)
  const artStyle = useSyncExternalStore(subscribeArtStyle, () => getArtStyle(character))
  const live2dFailed = useSyncExternalStore(subscribeLive2d, () => artStyle === 'live2d' && isLive2dCharacter(character) && live2dStatus(character) === 'failed')
  const [level, setLevel] = useState<ReactionLevel>(loadLevel)
  const [chat, setChat] = useState<Chattiness>(askGate.level)
  const [move, setMove] = useState(() => ({ ...moveSettings }))
  const [signatureFx, setSignatureFx] = useState(loadSignatureFx)
  const [comp, setComp] = useState(() => ({ ...companionSettings }))
  const [toggles, setToggles] = useState(() => ({ ...mascotDirector.toggles }))
  return (
    <section className="panel mascot-panel">
      <h1 className="panel-title">Mascot</h1>
      <div className="mascot-row">
        <Mascot controller={test.preview} />
        <SpeechBubble />
        <div className="mascot-controls">
          <ControlGroup title="Reactions">
            <ReactionToggles toggles={toggles} onChange={() => setToggles({ ...mascotDirector.toggles })} />
            <div className="row">
            <label className="dim">
              reaction strength{' '}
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
            <button className="btn primary" data-testid="praise-btn" disabled={!toggles.praise} onClick={() => mascotDirector.praise()}>
              Praise the mascot
            </button>
            </div>
          </ControlGroup>
          <ControlGroup title="Look and movement">
            <div className="row">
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
            <label className="dim">
              movement style{' '}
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
            <label className="dim" title="Shard's floating crystals, Volt's electric arcs and the glow of Nyx's halo. Stronger with her mood and events; still in calm mode">
              <input
                type="checkbox"
                data-testid="signature-fx"
                checked={signatureFx}
                onChange={(e) => {
                  saveSignatureFx(e.target.checked)
                  setSignatureFx(e.target.checked)
                }}
              />{' '}
              signature effects
            </label>
            </div>
          </ControlGroup>
          <ControlGroup title="Size and desktop pet">
            <SizeControls />
            <PetControls />
          </ControlGroup>
          <ControlGroup title="On the desktop">
            <div className="row">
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
            <label className="dim" title="Reads only whether something plays, its media type and the playing app's id (browsers count as video); never titles. Off in calm mode">
              <input
                type="checkbox"
                data-testid="companion-watch"
                checked={comp.watch}
                disabled={move.calm}
                onChange={(e) => {
                  saveCompanion({ watch: e.target.checked })
                  setComp({ ...companionSettings })
                }}
              />{' '}
              watch videos
            </label>
            <label className="dim" title="Reads only whether something plays, its media type and the playing app's id (browsers count as video); never titles. Off in calm mode">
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
            <label className="dim" title="When off, the desktop pet hides while anything is full screen">
              <input
                type="checkbox"
                data-testid="companion-fullscreen"
                checked={comp.fullscreenStay}
                onChange={(e) => {
                  saveCompanion({ fullscreenStay: e.target.checked })
                  setComp({ ...companionSettings })
                }}
              />{' '}
              stay during full-screen video
            </label>
            </div>
          </ControlGroup>
          <ControlGroup title="Speech and breaks">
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
            <div className="row" data-testid="mascot-care">
            <label className="dim">
              how often it asks you things{' '}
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
            </div>
            <BreakControls />
          </ControlGroup>
          <ControlGroup title="Test animations">
            <AnimationTestControls test={test} />
          </ControlGroup>
          <ControlGroup title="Test mood and events">
            <p className="dim">These change the mascot until it next reacts to something.</p>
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
              talking: {m.isTalking ? 'on' : 'off'}
            </button>
          </div>
          <div className="row">
              <button className="btn" onClick={() => mascotDirector.onSystem({ type: 'notification' })}>
                test notification
              </button>
            </div>
            <p className="dim">
              state: {m.state}, mood: {m.emotion}, looking at ({m.lookX.toFixed(2)}, {m.lookY.toFixed(2)}), mouth shape {m.visemeIndex}
            </p>
          </ControlGroup>
        </div>
      </div>
    </section>
  )
}
