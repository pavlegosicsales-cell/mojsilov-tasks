// BROKIES TASKS: lokalni server. API (lib/core.mjs) + Vite kao middleware na jednom portu.
// `npm run dev` -> http://localhost:8794. Bez .env radi sa data/db.json; sa SUPABASE_* u .env radi sa Supabase-om.
// Produkcija ide na Vercel (api/handler.mjs), ovaj fajl je za lokalni rad.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handle } from "./lib/core.mjs";
import { storeFromEnv } from "./lib/stores.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
try { // .env (bez paketa)
  for (const l of fs.readFileSync(path.join(ROOT, ".env"), "utf8").split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2]; }
} catch { /* nema .env */ }
const PORT = Number(process.env.PORT || 8794);
const PROD = process.env.NODE_ENV === "production";
const store = storeFromEnv(path.join(ROOT, "data"));

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".pdf": "application/pdf", ".webm": "audio/webm", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json" };
function sendFile(res, file, cache) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end("404"); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "content-length": st.size, "cache-control": cache });
    fs.createReadStream(file).pipe(res);
  });
}
const readBody = (req, limit = 30_000_000) => new Promise((resolve, reject) => {
  const chunks = []; let size = 0;
  req.on("data", (c) => { size += c.length; if (size > limit) { reject(new Error("too_big")); req.destroy(); } else chunks.push(c); });
  req.on("end", () => resolve(Buffer.concat(chunks))); req.on("error", reject);
});

let vite = null;
if (!PROD) {
  const { createServer } = await import("vite");
  vite = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: { port: PORT + 1 } }, appType: "spa" });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    // lokalni fajlovi (data/uploads)
    if (url.pathname.startsWith("/files/") && store.filePath) return sendFile(res, store.filePath(url.pathname.slice(7)), "private, max-age=31536000, immutable");
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/uploads/")) {
      const body = req.method === "GET" || req.method === "HEAD" ? Buffer.alloc(0) : await readBody(req);
      // biranje naloga bez linka samo kad se otvara sa ovog računara
      const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || "");
      const r = await handle(store, { method: req.method, path: url.pathname, query: url.searchParams, headers: req.headers, body }, { allowPicker: local && !process.env.PZ_NO_PICKER });
      const isJson = typeof r.body !== "string";
      res.writeHead(r.status, { ...(isJson ? { "content-type": "application/json; charset=utf-8" } : {}), "cache-control": "no-store", ...r.headers });
      return res.end(isJson ? JSON.stringify(r.body) : r.body);
    }
    if (vite) return vite.middlewares(req, res);
    const dist = path.join(ROOT, "dist");
    const file = path.join(dist, path.normalize(url.pathname).replace(/^([/\\])+/, ""));
    if (file.startsWith(dist) && fs.existsSync(file) && fs.statSync(file).isFile()) return sendFile(res, file, url.pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
    return sendFile(res, path.join(dist, "index.html"), "no-cache");
  } catch (e) {
    console.error(e);
    res.writeHead(e.message === "too_big" ? 413 : 500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, () => console.log(`BROKIES TASKS: http://localhost:${PORT} (${store.kind})`));
