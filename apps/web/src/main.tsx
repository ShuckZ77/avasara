import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import { App } from './App.tsx'
import { startThemeSync } from './lib/theme.ts'

startThemeSync()

// HashRouter: GitHub Pages has no server rewrites, so routes live after the #.
// https://reactrouter.com/api/declarative-routers/HashRouter
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
