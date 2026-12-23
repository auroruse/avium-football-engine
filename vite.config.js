import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { WORLDS, hasArchive, pstatsFiles, pstatsIndex } from './scripts/pstats-index.mjs'
import { fileURLToPath } from 'node:url'
import { ACCOUNTS_URL, NATIONS_URL, accountsFrom, codesFrom, writersFrom } from './src/data/writers.js'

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
// The listing and the index live in scripts/pstats-index.mjs, which the Archive workflow also runs: the archive is served
// from R2 (server/pstats), and a build only carries it when this checkout has it (a local build; the deploy leaves it out).
const pstatsManifest = () => ({
  name: 'pstats-manifest',
  generateBundle() { for (const w of WORLDS.filter(hasArchive)) for (const old of [false, true]) { const source = pstatsIndex(w, old)
    if (source != null) this.emitFile({ type: 'asset', fileName: `${w}/pstats/${old ? 'index-old' : 'index'}.json`, source }) } },
  resolveId: (id) => (id === PID ? '\0' + PID : null),
  load: (id) => (id === '\0' + PID
    ? `export const PSTATS_FILES = ${JSON.stringify(pstatsFiles())}; export const PSTATS_FILES_ARTERRA = ${JSON.stringify(pstatsFiles('arterra'))};`
    : null),
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const m = /\/(avium|arterra)\/pstats\/index(-old)?\.json(\?|$)/.exec(req.url || '')
      if (!m) return next()
      res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(pstatsIndex(m[1], !!m[2]) ?? '{}')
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

// WHO WRITES FOR WHICH AVIUM NATION (src/data/writers.js), as `import { WRITERS } from 'virtual:writers'`: the
// Talopedia's list and the Atlas's addresses read from their main once when the build or the dev server starts. With no
// network, or when main's copy fails its check, a checkout of each beside this one stands in, with a warning; with neither the build stops rather than ship
// an app that leaves every writer out.
const WID = 'virtual:writers'
const sibling = (rel) => path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', rel)
async function readList(url, local, parse) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(10_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return parse(await r.text()) }
  catch (e) {
    if (!fs.existsSync(local)) throw new Error(`Could not read ${url}: ${e.message}`)
    console.warn(`[writers] ${url} could not be read (${e.message}); using ${local}`)
    return parse(fs.readFileSync(local, 'utf8'))
  }
}
const writersModule = () => {
  let list = null
  const read = async () => writersFrom(await readList(ACCOUNTS_URL, sibling('the-talopedia/src/lib/accounts.json'), accountsFrom),
    await readList(NATIONS_URL, sibling('avium-atlas/src/data/nations.tsv'), codesFrom))
  return {
    name: 'writers',
    async buildStart() { list = await read() },
    resolveId: (id) => (id === WID ? '\0' + WID : null),
    async load(id) { if (id !== '\0' + WID) return null; list ||= await read(); return `export const WRITERS = ${JSON.stringify(list)};` },
  }
}
export default defineConfig({
  define: { __ENGINE_HASH__: JSON.stringify(engineHash()), __PSTATS_URL__: JSON.stringify(process.env.PSTATS_URL || ''), ...(built ? { 'import.meta.env.VITE_BUILT_SHA': JSON.stringify(built) } : null) },
  plugins: [react(), stadiumManifest(), pstatsManifest(), writersModule(), buildStamp(), webpCopies()],
  base: './',
})
