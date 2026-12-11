// THE REGISTRY'S DATABASE (Cloudflare D1, wrangler.toml's DB), as the queue writes it (server/queue.js, on GitHub Actions)
// and the worker reads it (server/worker.js). Main is the record; the database is main as the app reads it, the jobs
// waiting, and the seasons sent for filing, which never go to main.
//
// Moukden and Kirin, 11 December 2026: "Everything needs to be optimized for the free plan", then "Queue saves to
// GitHub". Cloudflare's free plan gives a request 10 ms of CPU; a save took about 150 and a cold worker spent 15 loading
// its copy of the database. So the worker never loads a whole file of records: every answer is a few small queries, and
// what the app is sent is put together from text the queue already wrote.
import { LIVE_FILES } from "../src/data/live.js";
import { teamKey } from "../src/data/draft.js";

// The records, a row each, so the live patch sends only the rows that changed.
export const RECORDS = { "src/data/players.json": (r) => r.id, "src/data/managers.json": (r) => r.id, "src/data/teams.json": teamKey, "src/data/leagues.json": (r) => r.id };
// Every other file the worker hands out, kept whole (in parts: a value holds 2 MB at most).
export const REQUESTS = "src/data/requests.json", DRAFTS = "src/data/drafts.json", EDITORS = "src/data/editors.json";
export const DOCS = [...new Set([...Object.values(LIVE_FILES).filter(p => !RECORDS[p]), REQUESTS, DRAFTS, EDITORS])];
// A records file whole, for an app built from a commit the database does not know.
export const WHOLE = (path) => "whole:" + path;
// The activity log as GET /activity gives it: the live log and the archive's months up to its length, for the overseer,
// and as everyone else sees it (src/data/activity.js publicLog).
export const VIEW_FULL = "view:activity/full", VIEW_PUBLIC = "view:activity/public";
export const DOC_PART = 500_000;

// Seasons sent for filing (src/data/seasonfile.js): gzipped and base64'd, in parts, under subs/; the list beside them.
export const SUBS = "subs/", SUBS_LIST = "subs/list.json", SUB_MAX = 12 * 1024 * 1024, SUB_PART = 380_000;
export const subPart = (id, i) => `${SUBS}${id}/${i}.b64`;

// state: ver (the database's version, one a sync that changed anything), seen (main's commit it holds).
// recs: a record a row, with the version it last changed at and its place in its file. drops: a record gone, and when.
// docs: a whole file in parts, with the version it last changed at. builds: the version each commit on main is.
// own: what only the database holds (the seasons sent). jobs: the queue.
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT)",
  "CREATE TABLE IF NOT EXISTS recs (path TEXT NOT NULL, key TEXT NOT NULL, ord REAL NOT NULL, ver INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (path, key))",
  "CREATE INDEX IF NOT EXISTS recs_ver ON recs (ver)",
  "CREATE INDEX IF NOT EXISTS recs_ord ON recs (path, ord)",
  "CREATE TABLE IF NOT EXISTS drops (path TEXT NOT NULL, key TEXT NOT NULL, ver INTEGER NOT NULL, PRIMARY KEY (path, key))",
  "CREATE INDEX IF NOT EXISTS drops_ver ON drops (ver)",
  "CREATE TABLE IF NOT EXISTS docs (path TEXT NOT NULL, n INTEGER NOT NULL, ver INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (path, n))",
  "CREATE INDEX IF NOT EXISTS docs_ver ON docs (ver)",
  "CREATE TABLE IF NOT EXISTS builds (sha TEXT PRIMARY KEY, ver INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS own (path TEXT PRIMARY KEY, body TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS jobs (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, login TEXT NOT NULL, route TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL, code INTEGER, result TEXT, done INTEGER)",
  "CREATE INDEX IF NOT EXISTS jobs_status ON jobs (status, seq)",
];
