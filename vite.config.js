import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// WHICH STADIUMS HAVE A PHOTOGRAPH, read off the directory instead of typed out by hand. The list
// is a predicate in half a dozen places -- whether a venue card draws a picture, whether a row in
// the stadium browser offers one -- so the app has to KNOW before it renders, and a browser cannot
// list a directory over HTTP. Vite serves public/ verbatim and import.meta.glob only reaches src/,
// so the enumeration happens here, at build and on dev start, and arrives as a virtual module.
// Adding a JPEG or a PNG to public/avium/stadiums is now the whole job; forgetting the manifest is not possible.
// STADIUM_EXT says which extension each ground's file has, exactly as written (a host that minds case gets the case
// it was given), so the app asks for the one file that exists rather than guessing between them.
const VID = 'virtual:stadium-images'
const STADIUM_FILE = /\.(jpe?g|png)$/i
const stadiumImages = (world = 'avium') => {
  const dir = path.resolve(`public/${world}/stadiums`)
  if (!fs.existsSync(dir)) return { names: [], ext: {} }
  const ext = {}
  for (const f of fs.readdirSync(dir).filter(f => STADIUM_FILE.test(f)).sort()) {
    const name = f.replace(STADIUM_FILE, '').normalize('NFC')
    if (!ext[name]) ext[name] = f.slice(f.length - f.match(STADIUM_FILE)[0].length)
  }
  return { names: Object.keys(ext).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())), ext }
}

// A build ships the photographs as WebP (webpCopies below), so there every ground's extension is .webp and PHOTO_WEBP
// tells the app to ask for the players' the same way. The dev server serves the originals.
let photoWebp = false
const stadiumManifest = () => ({
  name: 'stadium-manifest',
  configResolved: (c) => { photoWebp = c.command === 'build' },
  resolveId: (id) => (id === VID ? '\0' + VID : null),
  load: (id) => (id === '\0' + VID
    // Each universe's own grounds (src/data/worlds.js): Avium's under the names the app always read, Arterra's beside them.
    ? (([a, b]) => `export const STADIUM_IMAGES = ${JSON.stringify(a.names)}; export const STADIUM_EXT = ${JSON.stringify(a.ext)};`
        + `export const STADIUM_IMAGES_ARTERRA = ${JSON.stringify(b.names)}; export const STADIUM_EXT_ARTERRA = ${JSON.stringify(b.ext)};`
        + `export const PHOTO_WEBP = ${photoWebp};`)(
        [stadiumImages(), stadiumImages('arterra')].map(x => photoWebp ? { ...x, ext: Object.fromEntries(x.names.map(n => [n, '.webp'])) } : x))
    : null),
  // A photograph dropped in while the dev server is running invalidates the module, so the list
  // refreshes without a restart.
  configureServer(server) {
    server.watcher.add(path.resolve('public/avium/stadiums'))
    const bust = (f) => {
      if (!/public[/\\](avium|arterra)[/\\]stadiums[/\\]/.test(f)) return
      const mod = server.moduleGraph.getModuleById('\0' + VID)
      if (mod) server.moduleGraph.invalidateModule(mod)
      server.ws.send({ type: 'full-reload' })
    }
    server.watcher.on('add', bust); server.watcher.on('unlink', bust)
  },
})

// Same trick for the player-stats archive: public/avium/pstats holds one TSV per competition-season
// plus changelog.tsv, and the app needs the file list before it can fetch any of them.
const PID = 'virtual:pstats'
const pstatsFiles = (world = 'avium') => {
  const dir = path.resolve(`public/${world}/pstats`)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { recursive: true })
    .map(f => String(f).split(path.sep).join('/'))
    .filter(f => /\.(tsv|md|json)$/i.test(f) && !/README\.md$/i.test(f) && !/(^|\/)index\.json$/i.test(f))
    .map(f => f.normalize('NFC'))
    .sort()
}
// THE ARCHIVE'S INDEX (src/data/seasonfile.js): every season file's leaderboards and whether it has a report, in one
// file the app reads at start, so opening the app fetches one file and a season's report is fetched when it is opened.
// Served from memory in dev, written into the build as <world>/pstats/index.json.
const pstatsIndex = (world = 'avium') => {
  const dir = path.resolve(`public/${world}/pstats`), out = {}
  for (const f of pstatsFiles(world)) {
    if (!/^[^/]+\/(\d{2}-\d{2}|\d{4})\.json$/.test(f)) continue
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
    // Who managed each side, where the file says (the World Cups of 1900-1931): before tracking began (src/data/spells.js)
    // this is the only record of it.
    const mg = Object.fromEntries((d.sides || []).filter(x => x.manager).map(x => [x.name, x.manager]))
    // Each name on its boards to the player record it is (test/archive-ids.mjs); a file filed since, by its own squads.
    const ids = { ...Object.fromEntries((d.sides || []).flatMap(x => (x.squad || []).filter(m => m[0] && m[1]).map(m => [m[1], m[0]]))), ...(d.ids || {}) }
    // How many goals were starred to keep their replays (App.tsx meStar), for the season's Saved Goals view.
    const sv = (d.matches || []).reduce((n, x) => n + (x.r?.sv?.length || 0), 0)
    out[f] = { r: d.report ? 1 : 0, m: d.matches?.length ? 1 : 0, st: d.stats || null, ...(Object.keys(mg).length ? { mg } : null), ...(Object.keys(ids).length ? { ids } : null), ...(sv ? { sv } : null) }
  }
  return JSON.stringify(out)
}
const pstatsManifest = () => ({
  name: 'pstats-manifest',
  generateBundle() { for (const w of ['avium', 'arterra']) this.emitFile({ type: 'asset', fileName: `${w}/pstats/index.json`, source: pstatsIndex(w) }) },
  resolveId: (id) => (id === PID ? '\0' + PID : null),
  load: (id) => (id === '\0' + PID
    ? `export const PSTATS_FILES = ${JSON.stringify(pstatsFiles())}; export const PSTATS_FILES_ARTERRA = ${JSON.stringify(pstatsFiles('arterra'))};`
    : null),
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const m = /\/(avium|arterra)\/pstats\/index\.json(\?|$)/.exec(req.url || '')
      if (!m) return next()
      res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(pstatsIndex(m[1]))
    })
    server.watcher.add(path.resolve('public/avium/pstats'))
    const bust = (f) => {
      if (!/public[/\\](avium|arterra)[/\\]pstats[/\\]/.test(f)) return
      const mod = server.moduleGraph.getModuleById('\0' + PID)
      if (mod) server.moduleGraph.invalidateModule(mod)
      server.ws.send({ type: 'full-reload' })
    }
    server.watcher.on('add', bust); server.watcher.on('unlink', bust); server.watcher.on('change', bust)
  },
})

// THE BUILD'S STAMP (user, 2 December 2026: "I'm so sick and tired of seeing cached pages that don't refresh until I clear
// browser cache"). GitHub Pages lets a browser keep any file ten minutes, the page included, and an old page runs the old
// code. version.json names the commit this build was made from; the page asks for it past every cache (src/main.tsx).
const buildStamp = () => ({
  name: 'build-stamp',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ sha: process.env.VITE_BUILT_SHA || '' }) }) },
})

// THE PHOTOGRAPHS AS WEBP, IN THE BUILD ONLY (user, 3 December 2026: deploys faster, "would have to be automatic"; the
// badges stay as they are, since they are used elsewhere). public/ keeps the PNGs and JPEGs as drawn; the built site carries
// each player portrait (quality 82) and stadium panorama (quality 80) as a WebP of a tenth of the size instead, so a deploy
// publishes about 110 MB rather than 290. Each picture is encoded once and kept in .webp-cache under its content's hash,
// so a build encodes only what is new or changed (the deploy keeps the cache between runs).
const WEBP_SETS = [['players', 82], ['stadiums', 80]]
const webpCopies = () => {
  let out
  return {
    name: 'webp-copies',
    apply: 'build',
    configResolved(c) { out = path.resolve(c.root, c.build.outDir) },
    async closeBundle() {
      const sharp = (await import('sharp')).default
      const cache = path.resolve('.webp-cache')
      fs.mkdirSync(cache, { recursive: true })
      const jobs = []
      for (const world of ['avium', 'arterra']) for (const [dir, q] of WEBP_SETS) {
        const d = path.join(out, world, dir)
        if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (/\.(png|jpe?g)$/i.test(f)) jobs.push({ src: path.join(d, f), q })
      }
      let made = 0
      const one = async ({ src, q }) => {
        const buf = fs.readFileSync(src)
        const hit = path.join(cache, crypto.createHash('sha1').update(buf).update(`q${q}`).digest('hex') + '.webp')
        if (!fs.existsSync(hit)) {
          await sharp(buf).webp({ quality: q, alphaQuality: 100, effort: 6 }).toFile(hit + '.tmp')
          fs.renameSync(hit + '.tmp', hit)
          made++
        }
        fs.copyFileSync(hit, src.replace(/\.(png|jpe?g)$/i, '.webp'))
        fs.unlinkSync(src)
      }
      for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map(one))
      console.log(`webp: ${jobs.length} photographs, ${made} encoded, ${jobs.length - made} from the cache`)
    },
  }
}

// THE ENGINE'S NAME: a hash of every file that plays a match (src/engine, src/sim). A season file carries it, and a reviewer
// can play a submitted season's matches again only on the engine they were played on.
const engineHash = () => {
  const h = crypto.createHash('sha1')
  for (const d of ['src/engine', 'src/sim']) for (const f of fs.readdirSync(path.resolve(d), { recursive: true }).map(String).sort()) {
    const p = path.resolve(d, f); if (fs.statSync(p).isFile()) h.update(f + '\n').update(fs.readFileSync(p)) }
  return h.digest('hex').slice(0, 12)
}

// A LOCAL COPY KNOWS ITS COMMIT TOO (user, 5 December 2026: "Why is my localhost always out of date with the site
// itself"). The site is built with VITE_BUILT_SHA and asks the registry what main changed since (src/main.tsx); a local
// copy had none, so it asked nothing and showed the records as this checkout last pulled them. It now names the newest
// commit of main this checkout holds, and takes every save made since, as the site does. Badges and archive files still
// come from the checkout: those need a pull.
const localBuilt = () => {
  if (process.env.VITE_BUILT_SHA) return null;
  try { return execFileSync('git', ['merge-base', 'HEAD', 'origin/main'], { cwd: path.dirname(fileURLToPath(import.meta.url)), encoding: 'utf8' }).trim() || null; }
  catch { return null; }
};
const built = localBuilt();
export default defineConfig({
  define: { __ENGINE_HASH__: JSON.stringify(engineHash()), ...(built ? { 'import.meta.env.VITE_BUILT_SHA': JSON.stringify(built) } : null) },
  plugins: [react(), stadiumManifest(), pstatsManifest(), buildStamp(), webpCopies()],
  base: './',
})
