// Skladišta: lokalni fajl (data/) ili Supabase (red u tabeli podesavanja + privatni bucket).
import fs from "node:fs";
import path from "node:path";
import { seed, now } from "./core.mjs";

// ---------- lokalno ----------
export function fileStore(dir) {
  const DB = path.join(dir, "db.json");
  const UP = path.join(dir, "uploads");
  fs.mkdirSync(UP, { recursive: true });
  let cache = null;
  return {
    kind: "file",
    async load() {
      if (!cache) { try { cache = JSON.parse(fs.readFileSync(DB, "utf8")); } catch { cache = seed(); this.write(cache); } }
      if (!cache.secret || !cache.links) { const s = seed(); cache.secret ??= s.secret; cache.links ??= {}; cache.members.forEach((m) => { if (m.id === "pavle") m.admin = true; }); this.write(cache); }
      return structuredClone(cache);
    },
    write(db) { const tmp = DB + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(db, null, 1)); fs.renameSync(tmp, DB); },
    async save(db) { cache = db; this.write(db); return true; },
    async putFile(file, buf) { fs.writeFileSync(path.join(UP, file), buf); },
    async fileUrl(file) { return fs.existsSync(path.join(UP, file)) ? "/files/" + file : null; },
    async uploadTarget(file) { return { mode: "server", file }; },
    filePath: (file) => path.join(UP, path.basename(file)),
  };
}

// ---------- Supabase ----------
export function supabaseStore({ url, key, row = "zadaci:stanje", bucket = "zadaci" }) {
  const H = { apikey: key, authorization: "Bearer " + key };
  const rest = (p, init = {}) => fetch(`${url}/rest/v1/${p}`, { ...init, headers: { ...H, "content-type": "application/json", ...(init.headers || {}) } });
  const stamps = new WeakMap(); // db -> updated_at reda u trenutku učitavanja
  let bucketOk = false;
  const ensureBucket = async () => {
    if (bucketOk) return;
    const r = await fetch(`${url}/storage/v1/bucket/${bucket}`, { headers: H });
    if (r.status !== 200) await fetch(`${url}/storage/v1/bucket`, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ id: bucket, name: bucket, public: false, file_size_limit: 50 * 1024 * 1024 }) });
    bucketOk = true;
  };
  return {
    kind: "supabase",
    async load() {
      const r = await rest(`podesavanja?kljuc=eq.${encodeURIComponent(row)}&select=vrednost,updated_at`);
      if (!r.ok) throw new Error("supabase load " + r.status + " " + (await r.text()));
      const [x] = await r.json();
      if (!x) {
        const db = seed();
        const t = now();
        const ins = await rest("podesavanja?on_conflict=kljuc", { method: "POST", headers: { prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ kljuc: row, vrednost: JSON.stringify(db), updated_at: t }) });
        if (!ins.ok) throw new Error("supabase seed " + ins.status + " " + (await ins.text()));
        return this.load();
      }
      const db = typeof x.vrednost === "string" ? JSON.parse(x.vrednost) : x.vrednost;
      stamps.set(db, x.updated_at);
      return db;
    },
    async save(db) {
      // upis prolazi samo ako je red i dalje onakav kakav smo učitali (updated_at isti)
      const t = now();
      const stamp = stamps.get(db);
      const r = await rest(`podesavanja?kljuc=eq.${encodeURIComponent(row)}&updated_at=eq.${encodeURIComponent(stamp)}`, { method: "PATCH", headers: { prefer: "return=representation" }, body: JSON.stringify({ vrednost: JSON.stringify(db), updated_at: t }) });
      if (!r.ok) throw new Error("supabase save " + r.status + " " + (await r.text()));
      return (await r.json()).length > 0;
    },
    async putFile(file, buf, type) {
      await ensureBucket();
      const r = await fetch(`${url}/storage/v1/object/${bucket}/${file}`, { method: "POST", headers: { ...H, "content-type": type || "application/octet-stream" }, body: buf });
      if (!r.ok) throw new Error("upload " + r.status);
    },
    async fileUrl(file) {
      const r = await fetch(`${url}/storage/v1/object/sign/${bucket}/${file}`, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ expiresIn: 3600 }) });
      if (!r.ok) return null;
      const j = await r.json();
      return `${url}/storage/v1${j.signedURL}`;
    },
    async uploadTarget(file) {
      await ensureBucket();
      const r = await fetch(`${url}/storage/v1/object/upload/sign/${bucket}/${file}`, { method: "POST", headers: H });
      if (!r.ok) throw new Error("sign " + r.status + " " + (await r.text()));
      const j = await r.json();
      return { mode: "direct", file, put: `${url}/storage/v1${j.url}` };
    },
  };
}

export function storeFromEnv(dataDir) {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key && process.env.PZ_STORE !== "file") return supabaseStore({ url, key, row: process.env.PZ_ROW || "zadaci:stanje" });
  return fileStore(dataDir);
}
