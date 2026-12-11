// THE ARCHIVE SERVER (Cloudflare Workers; wrangler.toml beside this): public/<world>/pstats as the R2 bucket holds it,
// for the app to read off the site. The Archive workflow (.github/workflows/pstats.yml) keeps the bucket in step with main.
//
//   GET /<world>/pstats/<file>     the file, with its ETag; a request naming the ETag it already has gets a 304
//
// Anyone may read it, as anyone may read the site. Cloudflare compresses the JSON and TSV on the way out.
const PATH = /^(avium|arterra)\/pstats\/[\w./-]+\.(json|tsv|md)$/;
const TYPES = { json: "application/json; charset=utf-8", tsv: "text/tab-separated-values; charset=utf-8", md: "text/markdown; charset=utf-8" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS", "Access-Control-Allow-Headers": "If-None-Match", "Access-Control-Expose-Headers": "ETag" };

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Max-Age": "86400" } });
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method Not Allowed", { status: 405, headers: CORS });
    let key;
    try { key = decodeURIComponent(new URL(req.url).pathname.slice(1)).normalize("NFC"); } catch { key = ""; }
    if (!PATH.test(key) || key.includes("..")) return new Response("Not Found", { status: 404, headers: CORS });
    const obj = await env.ARCHIVE.get(key, { onlyIf: req.headers });
    if (!obj) return new Response("Not Found", { status: 404, headers: CORS });
    // Every read asks again (the app's fetches are cache: "no-cache"), a file unchanged costing only the asking.
    const headers = new Headers({ ...CORS, "Content-Type": TYPES[key.split(".").pop()], "Cache-Control": "no-cache", ETag: obj.httpEtag });
    if (!("body" in obj)) return new Response(null, { status: 304, headers });
    return new Response(req.method === "HEAD" ? null : obj.body, { headers });
  },
};
