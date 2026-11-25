const err = (m) => { const e = document.getElementById('err'); e.textContent = m; e.style.display = 'block' }
if (!window.Live2DCubismCore) err('Missing vendor/live2dcubismcore.min.js - see README.md')

const W = 340, H = 640
const app = new PIXI.Application({ view: document.getElementById('c'), width: W, height: H, transparent: true, antialias: true, autoStart: true })
let look = { x: 0.5, y: 0.5 }
window.pet.onCursor((p) => { look = p })

PIXI.live2d.Live2DModel.from('model/volt.model3.json', { autoInteract: false }).then((model) => {
  const s = Math.min(W / model.width, H / model.height)
  model.scale.set(s)
  model.x = (W - model.width) / 2
  model.y = H - model.height
  app.stage.addChild(model)

  const core = model.internalModel.coreModel
  const set = (id, v) => core.setParameterValueById(id, v)
  let t = 0, nextBlink = 2, blink = -1, mouth = 0
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  model.internalModel.on('beforeModelUpdate', () => {
    const dt = app.ticker.deltaMS / 1000
    t += dt
    // head + eyes follow the cursor
    const lx = clamp((look.x - 0.5) * 2, -1, 1), ly = clamp((0.4 - look.y) * 2, -1, 1)
    set('ParamAngleX', lx * 20); set('ParamAngleY', ly * 15)
    set('ParamEyeBallX', lx); set('ParamEyeBallY', ly)
    // breathing, body and hair sway
    set('ParamBreath', (Math.sin(t * 1.6) + 1) / 2)
    set('ParamBodyAngleZ', lx * 2.5 + Math.sin(t * 0.7) * 1)
    set('ParamHairSide', Math.sin(t * 1.1 + 0.8) * 0.3)
    // random blink
    nextBlink -= dt
    if (nextBlink <= 0 && blink < 0) { blink = 0; nextBlink = 2 + Math.random() * 4 }
    let open = 1
    if (blink >= 0) { blink += dt; open = Math.abs(blink / 0.08 - 1) ; if (blink > 0.16) { blink = -1; open = 1 } }
    set('ParamEyeLOpen', open); set('ParamEyeROpen', open)
    // mouth: opens on double-click, then closes
    mouth = Math.max(0, mouth - dt * 2)
    set('ParamMouthOpenY', mouth)
  })
  window.addEventListener('dblclick', () => { mouth = 1 })
}).catch((e) => err(String(e)))

// drag the window by hand (a CSS drag region would swallow double-clicks and the menu)
let drag = null
window.addEventListener('mousedown', (e) => { if (e.button === 0) drag = { x: e.screenX, y: e.screenY } })
window.addEventListener('mouseup', () => { drag = null })
window.addEventListener('mousemove', (e) => { if (drag) { window.pet.moveBy(e.screenX - drag.x, e.screenY - drag.y); drag = { x: e.screenX, y: e.screenY } } })
window.addEventListener('contextmenu', (e) => { e.preventDefault(); window.pet.menu() })
