import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import './index.css'
import { App } from './App.tsx'
import { localSink, setSinks } from './lib/analytics.ts'
import { remoteSink } from './lib/analytics-remote.ts'
import { currentSource, hostSource } from './lib/source.ts'
import { cloudConfig } from './data/config.ts'
import { finishAuthRedirect } from './lib/auth-redirect.ts'
import { startThemeSync } from './lib/theme.ts'
import { BASENAME, PATH_ROUTES } from './lib/routing.ts'

startThemeSync()
currentSource() // remember ?src= before the visitor moves around
hostSource()
const cloud = cloudConfig()
if (cloud) setSinks([localSink, remoteSink(cloud)])

// After a deploy, an old open tab may ask for page files that no longer exist (new file names). Vite reports that as
// 'vite:preloadError'; reload once to pick up the new version (guarded so a real outage can't cause a reload loop).
// https://vite.dev/guide/build#load-error-handling
window.addEventListener('vite:preloadError', (event) => {
  if (!navigator.onLine) return // a reload would only show the browser's offline page: PageBoundary says it instead
  const key = 'avasara-reloaded-at'
  const last = Number(sessionStorage.getItem(key) ?? 0)
  if (Date.now() - last < 60_000) return // reloaded a minute ago already: let the error show instead of looping
  sessionStorage.setItem(key, String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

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
