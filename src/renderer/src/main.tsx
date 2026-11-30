import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './theme/themes.css'
import './hud/hud.css'
import { App } from './App'
import { initPacks } from './mascot/packs'

initPacks()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
