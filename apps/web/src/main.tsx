import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import './index.css'
import { App } from './App.tsx'
import { finishAuthRedirect } from './lib/auth-redirect.ts'
import { startThemeSync } from './lib/theme.ts'
import { BASENAME, PATH_ROUTES } from './lib/routing.ts'

startThemeSync()

// HashRouter on GitHub Pages (no server rewrites: routes live after the #); BrowserRouter for clean links
// where the host serves the app for any path (VITE_ROUTER=path, lib/routing.ts).
// https://reactrouter.com/api/declarative-routers/HashRouter
// Returning from Google sign-in: finish it first (instant otherwise).
void finishAuthRedirect().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {PATH_ROUTES
        ? <BrowserRouter basename={BASENAME}><App /></BrowserRouter>
        : <HashRouter><App /></HashRouter>}
    </StrictMode>,
  )
})
