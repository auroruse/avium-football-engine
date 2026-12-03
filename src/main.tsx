import React from 'react'
import ReactDOM from 'react-dom/client'
import './theme.css'
import './ui.css'

// ONE PAGE, TWO UNIVERSES (src/Shell.tsx). The page itself is the shell, which holds a copy of the app for each universe
// in a frame of its own; a frame's address says which it is (?universe=avium, ?universe=arterra), and that copy is the
// app. The app is loaded only where it runs, so the shell stays a few lines.
const root = ReactDOM.createRoot(document.getElementById('root')!)
// A PAGE THAT BREAKS SAYS SO (Moukden and Kirin, 3 December 2026: the Nations League final went black on stream). An error
// while drawing took the whole page down to an empty screen with no word of what had happened; this shows the error itself.
class Guard extends React.Component<{ children: React.ReactNode }, { err: unknown }> {
  state = { err: null as unknown }
  static getDerivedStateFromError(err: unknown) { return { err } }
  componentDidCatch(err: unknown, info: React.ErrorInfo) { console.error('The page broke', err, info?.componentStack) }
  render() {
    const e = this.state.err as { stack?: string } | null
    if (!e) return this.props.children
    return (
      <div style={{ padding: 24, minHeight: '100vh', boxSizing: 'border-box', background: 'var(--ux-bg, #101114)', color: 'var(--ux-text, #e8e6e3)', font: '14px/1.5 system-ui, sans-serif' }}>
        <h1 style={{ fontSize: 18, margin: '0 0 8px' }}>The Page Broke</h1>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, opacity: 0.8, margin: '0 0 12px' }}>{String(e.stack || e)}</pre>
        <button type="button" onClick={() => window.location.reload()}>Reload</button>
      </div>)
  }
}
// THE RECORDS AS MAIN HAS THEM NOW (src/data/live.js): the registry says what has changed since the commit this build was
// made from, and the app lays it over the records it carries. It waits for the answer only so long, then loads with
// what it has and takes the change when it comes (the App's live poll). A local build knows no commit and asks nothing.
const BUILT = import.meta.env.VITE_BUILT_SHA || ''
const live = (): Promise<unknown> => {
  if (!/^[0-9a-f]{40}$/.test(BUILT)) return Promise.resolve(null)
  ;(globalThis as any).__aviumBuilt = BUILT
  const ask = fetch(`https://avium-registry.avium.workers.dev/live?built=${BUILT}&r=&d=`).then(r => (r.ok ? r.json() : null)).catch(() => null)
  return Promise.race([ask, new Promise(r => setTimeout(() => r(null), 2500))])
}
// NEVER AN OLD PAGE (user, 2 December 2026: "I'm so sick and tired of seeing cached pages that don't refresh until I clear
// browser cache bro"). GitHub Pages lets a browser keep the page itself ten minutes, and an old page runs old code. So the
// page asks for the newest build's stamp (version.json, past every cache) when it opens, and when a newer build is out it
// loads again at an address of that build's own, which no cache has seen. The shell gives each universe's frame an
// address of its own build too (src/Shell.tsx), so only the top page ever asks.
// ...WHEN IT OPENS, NOT WHENEVER THE TAB COMES BACK (user, 2 December 2026: "Page greys out then comes back every time
// there's a change ... it should update when I refresh for stuff like that, and automatically for instant stuff like
// players"). Every registry save commits to main and the site rebuilds, so asking each time the tab was shown again reloaded
// the whole page after every save anybody made. A new build now waits for a refresh; the records themselves still come in
// as they change, without one (the App's live poll, src/data/live.js).
const inFrame = (() => { try { return window.parent !== window } catch { return true } })()
const check = async () => {
  if (!/^[0-9a-f]{40}$/.test(BUILT) || inFrame) return
  const d = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null)
  const sha = d && typeof d.sha === 'string' ? d.sha : ''
  if (!/^[0-9a-f]{40}$/.test(sha) || sha === BUILT) return
  const q = new URLSearchParams(window.location.search)
  if (q.get('v') === sha.slice(0, 8)) return            // already asked for it: the host is still catching up, no loop
  q.set('v', sha.slice(0, 8))
  window.location.replace(`${window.location.pathname}?${q}${window.location.hash}`)
}
check()
// A COPY'S OWN ADDRESS OPENED ON ITS OWN (a frame's address, a link to one) goes back through the shell, because only the
// shell fits the page to the screen (src/Shell.tsx, One layout on every screen). The universe is carried over in the shell's
// own terms: Arterra's addresses say ?world=arterra, and a session coming back from signing in leaves the universe to the
// one remembered, set here.
const params = new URLSearchParams(window.location.search)
if (params.has('universe') && !inFrame) {
  const w = params.get('universe') === 'arterra' ? 'arterra' : 'avium'
  let h = window.location.hash
  if (h.includes('avium_session=') || h === '' || h === '#' || h === '#/') {
    try { localStorage.setItem('avium-universe', w) } catch {}
  } else if (w === 'arterra' && !/[?&]world=arterra\b/.test(h)) h += (h.includes('?') ? '&' : '?') + 'world=arterra'
  params.delete('universe')
  const q = params.toString()
  window.location.replace(`${window.location.pathname}${q ? `?${q}` : ''}${h}`)
} else if (params.has('universe'))
  live().then((d) => { (globalThis as any).__aviumLive = d; return import('./App') })
    .then(({ default: App }) => root.render(<React.StrictMode><Guard><App /></Guard></React.StrictMode>))
    .then(() => import('./viet.js')).then(({ vietWatch }) => vietWatch())
else
  import('./Shell').then(({ default: Shell }) => root.render(<Shell />))
