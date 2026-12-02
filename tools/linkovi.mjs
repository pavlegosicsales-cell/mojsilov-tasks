// Lični linkovi za ulaz u PATO Zadatke (admin alat, pokreće se lokalno, ne na Vercelu).
//   node --env-file=../Mojsilov-Dashboard/.env.local tools/linkovi.mjs            -> novi linkovi za SVE članove
//   node --env-file=../Mojsilov-Dashboard/.env.local tools/linkovi.mjs pavle      -> samo za navedene (id člana)
// Traži SUPABASE_URL (ili NEXT_PUBLIC_SUPABASE_URL) i SUPABASE_SERVICE_ROLE_KEY. Novi link poništava stari.
import crypto from "node:crypto";
import { storeFromEnv } from "../lib/stores.mjs";

const BAZA = (process.env.PZ_URL || "https://mojsilov-taskss.vercel.app").replace(/\/$/, "");
const store = storeFromEnv("data");
if (store.kind === "file") console.log("Napomena: nema Supabase ključeva, menjam LOKALNI data/db.json.\n");
const db = await store.load();
const trazeni = process.argv.slice(2);
const clanovi = trazeni.length ? db.members.filter((m) => trazeni.includes(m.id)) : db.members;
if (!clanovi.length) { console.error("Nema takvog člana. Postojeći id-jevi: " + db.members.map((m) => m.id).join(", ")); process.exit(1); }
db.links ??= {};
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const out = [];
for (const m of clanovi) {
  const token = crypto.randomBytes(18).toString("base64url");
  db.links[m.id] = sha(token);
  out.push(`${m.name.padEnd(22)} ${BAZA}/api/enter?k=${token}`);
}
const ok = await store.save(db);
if (ok === false) { console.error("Čuvanje nije uspelo (neko je u međuvremenu menjao podatke). Pokreni ponovo."); process.exit(1); }
console.log(out.join("\n"));
