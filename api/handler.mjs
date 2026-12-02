// Vercel funkcija: svi /api/* i /uploads/* zahtevi dolaze ovde (vercel.json -> ?p=<putanja>).
import { handle } from "../lib/core.mjs";
import { storeFromEnv } from "../lib/stores.mjs";

const store = storeFromEnv("/tmp/pato-zadaci");

export const config = { api: { bodyParser: false } };

const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = []; let size = 0;
  req.on("data", (c) => { size += c.length; if (size > 4_400_000) { reject(new Error("too_big")); req.destroy(); } else chunks.push(c); });
  req.on("end", () => resolve(Buffer.concat(chunks))); req.on("error", reject);
});

export default async function handler(req, res) {
  try {
    const url = new URL(req.url, "http://x");
    const path = url.searchParams.get("p") || url.pathname;
    url.searchParams.delete("p");
    const body = req.method === "GET" || req.method === "HEAD" ? Buffer.alloc(0) : await readBody(req);
    const r = await handle(store, { method: req.method, path, query: url.searchParams, headers: req.headers, body }, { allowPicker: false });
    const isJson = typeof r.body !== "string";
    res.writeHead(r.status, { ...(isJson ? { "content-type": "application/json; charset=utf-8" } : {}), "cache-control": "no-store", ...r.headers });
    res.end(isJson ? JSON.stringify(r.body) : r.body);
  } catch (e) {
    console.error(e);
    res.writeHead(e.message === "too_big" ? 413 : 500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: e.message }));
  }
}
