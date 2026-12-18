// WHO WRITES FOR WHICH AVIUM NATION, FROM THE TALOPEDIA. The Avium apps keep one list of writers and one list of nations
// instead of copies (Moukden and Kirin, 18 December 2026): the Talopedia's src/lib/accounts.json (its page address for a
// nation -> GitHub login) and the Atlas's src/data/nations.tsv, whose SLUG column turns that address into the code the
// records use. An account's Avium nations are the Talopedia's plus whatever editors.json itself lists, which keeps only
// what the Talopedia cannot say: Arterra's editors, club and manager keepers, the overseers, and nations given here alone.
// The registry server reads both lists from main as it runs (server/worker.js); the app reads them as it is built
// (vite.config.js, virtual:writers), so a writer added or taken out there reaches the Engine without a second edit.
export const ACCOUNTS_URL = "https://raw.githubusercontent.com/auroruse/the-talopedia/main/src/lib/accounts.json";
export const NATIONS_URL = "https://raw.githubusercontent.com/auroruse/avium-atlas/main/src/data/nations.tsv";

// The writers list as read, checked: nation address -> login, never empty. Anything else throws.
export function accountsFrom(text) {
  const list = JSON.parse(text);
  if (!list || typeof list !== "object" || Array.isArray(list)) throw new Error("The writers list is not a list");
  const entries = Object.entries(list);
  if (!entries.length) throw new Error("The writers list is empty");
  for (const [nation, login] of entries) if (!/^[a-z][a-z0-9-]*$/.test(nation) || typeof login !== "string" || !login) throw new Error(`The writers list has a bad entry: ${nation}`);
  return list;
}

// The Atlas's nations as address -> code, from its SLUG and ALPHA-3 CODE columns (rows end in \r; a colony has no
// address). A sheet without those columns, or with no address in it, throws rather than leave every writer out.
export function codesFrom(text) {
  const rows = String(text).split("\n").map(l => l.replace(/\r$/, "").split("\t"));
  const head = rows.shift() || [], slug = head.indexOf("SLUG"), code = head.indexOf("ALPHA-3 CODE");
  if (slug < 0 || code < 0) throw new Error("The Atlas's nations have no SLUG or ALPHA-3 CODE column");
  const out = {};
  for (const r of rows) { const s = (r[slug] || "").trim(), c = (r[code] || "").trim(); if (s && c && !(s in out)) out[s] = c; }
  if (!Object.keys(out).length) throw new Error("The Atlas's nations have no addresses");
  return out;
}

// Login -> the codes of the nations the Talopedia has them writing for. An address the Atlas does not know gives nothing.
export function writersFrom(accounts, codes) {
  const out = {};
  for (const [nation, login] of Object.entries(accounts || {})) { const c = codes?.[nation]; if (c) (out[login] ||= []).includes(c) || out[login].push(c); }
  return out;
}

// editors.json with the Talopedia's writers laid into "editors": each account keeps its own nations and gains the
// Talopedia's, which come first (the app's "Your Nation" is the first, and the Talopedia only ever names a full nation, never a colony). Logins are matched without case; an account already in editors.json keeps its spelling there.
export function withWriters(editors, writers) {
  const book = { ...(editors?.editors || {}) }, key = new Map(Object.keys(book).map(u => [u.toLowerCase(), u]));
  for (const [login, codes] of Object.entries(writers || {})) {
    const k = key.get(login.toLowerCase()) ?? login;
    key.set(login.toLowerCase(), k);
    book[k] = [...new Set([...codes, ...(book[k] || [])])];
  }
  return { ...(editors || {}), editors: book };
}
