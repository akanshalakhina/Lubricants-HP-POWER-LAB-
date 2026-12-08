import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './impact.css'
import './three.css'
import './proof.css'
import { installTilt } from './tilt'
import App from './App'

installTilt()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
