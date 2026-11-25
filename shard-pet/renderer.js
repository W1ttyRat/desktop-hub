// Loads the Live2D model and drives its parameters (gaze, blink, breath, sway, mouth).
const err = (m) => { const e = document.getElementById('err'); e.textContent = m; e.style.display = 'block' }
if (!window.Live2DCubismCore) err('Missing vendor/live2dcubismcore.min.js - see README.md')

const W = 340, H = 640
const app = new PIXI.Application({ view: document.getElementById('c'), width: W, height: H, transparent: true, antialias: true, autoStart: true })
const dragV = { x: 0, y: 0 } // window drag speed, read by the springs
let look = { x: 0.5, y: 0.5 }
window.pet.onCursor((p) => { look = p })

PIXI.live2d.Live2DModel.from('model/shard.model3.json', { autoInteract: false }).then((model) => {
  const s = Math.min(W / model.width, H / model.height) * 0.97 // headroom for looking up
  model.scale.set(s)
  model.x = (W - model.width) / 2
  model.y = H - model.height
  app.stage.addChild(model)

  const core = model.internalModel.coreModel
  const set = (id, v) => core.setParameterValueById(id, v)
  let t = 0, nextBlink = 2, blink = -1, mouth = 0, smile = 0
  // smoothed look direction and damped springs (hair, coat) so nothing moves stiffly
  const ease = { x: 0, y: 0 }
  const spring = (k, c) => ({ x: 0, v: 0, step(target, dt) { this.v += (k * (target - this.x) - c * this.v) * dt; this.x = clamp(this.x + this.v * dt, -1, 1); return this.x } })
  const hairSide = spring(60, 5), hairTop = spring(90, 7), coat = spring(40, 4)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  model.internalModel.on('beforeModelUpdate', () => {
    const dt = Math.min(app.ticker.deltaMS / 1000, 1 / 30)
    t += dt
    // head + eyes follow the cursor
    const k = 1 - Math.exp(-dt * 9)
    const dx = clamp((look.x - 0.5) * 2, -1, 1) - ease.x, dy = clamp((0.4 - look.y) * 2, -1, 1) - ease.y
    ease.x += dx * k; ease.y += dy * k
    const lx = ease.x, ly = ease.y
    const push = clamp(-dx * 1.2 - dragV.x * 0.04, -1.5, 1.5) // hair lags behind head turns and window drags
    dragV.x *= Math.exp(-dt * 8); dragV.y *= Math.exp(-dt * 8)
    set('ParamAngleX', lx * 24); set('ParamAngleY', ly * 18)
    set('ParamAngleZ', -lx * 6 + Math.sin(t * 0.9) * 3)
    set('ParamEyeBallX', lx * 0.7); set('ParamEyeBallY', ly * 0.7)
    // breathing, body and hair sway
    set('ParamBreath', (Math.sin(t * 1.6) + 1) / 2)
    set('ParamBodyAngleZ', lx * 3 + Math.sin(t * 0.7) * 2)
    set('ParamHairSide', hairSide.step(push + Math.sin(t * 1.1 + 0.8) * 0.3, dt))
    set('ParamHairFront', hairTop.step(dy * 0.8 + dragV.y * 0.04 + Math.sin(t * 1.3) * 0.3, dt))
    set('ParamHairBack', coat.step(push * 0.7 + Math.sin(t * 0.9 + 1.6) * 0.3, dt)) // coat tails
    // random blink
    nextBlink -= dt
    if (nextBlink <= 0 && blink < 0) { blink = 0; nextBlink = 2 + Math.random() * 4 }
    let open = 1
    // snap shut and open: a half-closed blend of the lid and the open eye looks ghosted
    if (blink >= 0) { blink += dt; open = 0; if (blink > 0.13) { blink = -1; open = 1 } }
    set('ParamEyeLOpen', open); set('ParamEyeROpen', open)
    // mouth: opens on double-click, then closes
    mouth = Math.max(0, mouth - dt * 2)
    set('ParamMouthOpenY', mouth)
    // mood: brows drift slowly, a double-click brings a smile for a few seconds
    smile = Math.max(0, smile - dt / 4)
    const mood = Math.min(1, smile * 3)
    set('ParamMouthForm', mood)
    const brow = mood * 0.8 + Math.sin(t * 0.5) * 0.15 + ly * 0.3
    set('ParamBrowLY', brow); set('ParamBrowRY', brow)
  })
  window.addEventListener('dblclick', () => { mouth = 1; smile = 1 })
}).catch((e) => err(String(e)))

// drag the window by hand (a CSS drag region would swallow double-clicks and the menu)
let drag = null
window.addEventListener('mousedown', (e) => { if (e.button === 0) drag = { x: e.screenX, y: e.screenY } })
window.addEventListener('mouseup', () => { drag = null })
window.addEventListener('mousemove', (e) => { if (drag) { dragV.x += e.screenX - drag.x; dragV.y += e.screenY - drag.y; window.pet.moveBy(e.screenX - drag.x, e.screenY - drag.y); drag = { x: e.screenX, y: e.screenY } } })
window.addEventListener('contextmenu', (e) => { e.preventDefault(); window.pet.menu() })
