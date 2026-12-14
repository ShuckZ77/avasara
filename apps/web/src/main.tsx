import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import { App } from './App.tsx'
import { finishAuthRedirect } from './lib/auth-redirect.ts'
import { startThemeSync } from './lib/theme.ts'

startThemeSync()

// HashRouter: GitHub Pages has no server rewrites, so routes live after the #.
// https://reactrouter.com/api/declarative-routers/HashRouter
// Returning from Google sign-in: finish it first (instant otherwise).
void finishAuthRedirect().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  )
})
