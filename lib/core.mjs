// Jezgro API-ja: ista logika lokalno (server.mjs) i na Vercelu (api/handler.mjs).
// handle(req) dobija { method, path, query, headers, body(Buffer) } i vraća { status, headers, body }.
// Skladište (store) daje: load() -> db, save(db, prev) -> boolean (false = neko je u međuvremenu upisao),
// i za fajlove: putFile/fileUrl/uploadTarget.
import crypto from "node:crypto";

export const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

export function seed() {
  const t = now();
  const db = {
    version: 1,
    members: [
      { id: "pavle", name: "Pavle Gošić", initials: "PG", color: "#16a34a", role: "Admin", admin: true },
      { id: "dusan", name: "Dušan Mojsilov", initials: "DM", color: "#2563eb", role: "Mojsilov Detailing" },
      { id: "kimmiy", name: "Kimmiy", initials: "K", color: "#db2777", role: "Kimmiy" },
    ],
    teams: [
      { id: "opste", name: "General", key: "GEN", counter: 0 },
      { id: "mojsilov", name: "Mojsilov", key: "MOJ", counter: 0 },
      { id: "kimmiy", name: "Kimmiy", key: "KIM", counter: 0 },
    ],
    tags: [
      { id: "marketing", name: "Marketing", color: "#f59e0b" },
      { id: "b2b", name: "B2B", color: "#16a34a" },
      { id: "app", name: "App", color: "#8b5cf6" },
      { id: "other", name: "Other", color: "#6b7280" },
    ],
    tasks: [], comments: [], events: [], notifications: [],
    links: {}, // memberId -> sha256(token) ličnog linka za ulaz
    secret: crypto.randomBytes(32).toString("hex"), // potpis kolačića sesije
  };
  const add = (teamId, title, extra) => {
    const team = db.teams.find((x) => x.id === teamId);
    team.counter += 1;
    const task = {
      id: id(), teamId, number: team.counter, title, description: "", status: "todo", priority: 0,
      assigneeId: null, due: null, tagIds: [], attachments: [], createdBy: "pavle",
      createdAt: t, updatedAt: t, order: db.tasks.length + 1, ...extra,
    };
    db.tasks.push(task);
    db.events.push({ id: id(), taskId: task.id, actorId: "pavle", type: "created", value: null, createdAt: t });
  };
  add("mojsilov", "DNS zapis za firme.mojsilov.com", { assigneeId: "pavle", priority: 2, tagIds: ["other"], description: "U Squarespaceu A zapis 'firme' → 76.76.21.21." });
  add("mojsilov", "Nalepiti Google Ads skript sa ekrana Marketing", { assigneeId: "dusan", priority: 1, tagIds: ["marketing"], description: "Skript je u dashboardu na ekranu Marketing. Bez njega podaci o konverzijama ne stižu. @[Dušan Mojsilov](dusan)" });
  add("mojsilov", "Sitemap u Search Console i Bing", { assigneeId: "pavle", priority: 3, tagIds: ["other"] });
  add("opste", "Dobrodošli u BROKIES TASKS", { status: "done", description: "@ za člana tima, slike i fajlove nalepi ili prevuci. Glasovnu poruku snimi mikrofonom pored spajalice." });
  return db;
}

// ---------- sesija: kolačić = memberId.potpis ----------
const sign = (db, v) => crypto.createHmac("sha256", db.secret).update(v).digest("base64url").slice(0, 32);
export const sessionCookie = (db, memberId) => `pz_s=${memberId}.${sign(db, memberId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${process.env.VERCEL ? "; Secure" : ""}`;
// Sesija iz kolačića, ili (aplikacija ugrađena u Mojsilov dashboard, gde iPhone blokira kolačiće
// u iframe-u) iz zaglavlja x-pz-session / parametra ?pzs= (isti format memberId.potpis).
function whoami(db, headers, query) {
  const c = Object.fromEntries(String(headers.cookie || "").split(";").map((x) => x.trim().split("=")).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]));
  const s = String(headers["x-pz-session"] || (query && query.get && query.get("pzs")) || c.pz_s || "");
  const [mid, sig] = s.split(".");
  if (!mid || !sig || sig !== sign(db, mid)) return null;
  return db.members.find((m) => m.id === mid) || null;
}

const MENTION = /@\[([^\]]+)\]\(([a-z0-9_-]+)\)/gi;
const mentionsIn = (text) => { const out = new Set(); for (const m of String(text || "").matchAll(MENTION)) out.add(m[2]); return out; };
const STATUSES = ["backlog", "todo", "in_progress", "review", "done", "canceled"];
const EXT = { "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp", "image/heic": ".heic", "application/pdf": ".pdf", "audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".m4a", "audio/mpeg": ".mp3", "audio/wav": ".wav" };

const out = (status, body, headers = {}) => ({ status, body, headers });

/**
 * Obrađuje jedan zahtev. Za upise: učita stanje, izmeni, sačuva uz proveru da ga niko nije
 * promenio u međuvremenu (do 5 pokušaja).
 */
export async function handle(store, req, opts = {}) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const db = await store.load();
    const ctx = { changed: false };
    const r = await route(store, db, req, ctx, opts);
    if (!ctx.changed) return r;
    db.version += 1;
    if (await store.save(db)) return r;
  }
  return out(409, { error: "conflict" });
}

async function route(store, db, req, ctx, opts) {
  const { method: m, path: p, query } = req;
  const parse = () => { try { return JSON.parse(req.body?.toString() || "{}"); } catch { return {}; } };
  const changed = () => { ctx.changed = true; };
  const notify = (memberIds, actorId, taskId, type, extra = {}) => {
    for (const memberId of new Set(memberIds)) {
      if (!memberId || memberId === actorId || !db.members.some((x) => x.id === memberId)) continue;
      db.notifications.push({ id: id(), memberId, actorId, taskId, type, read: false, createdAt: now(), ...extra });
    }
    if (db.notifications.length > 1500) db.notifications = db.notifications.slice(-1500);
  };
  db.links ??= {};

  // lični link: /api/enter?k=TOKEN -> kolačić -> /tasks
  if (p === "/api/enter" && m === "GET") {
    const k = String(query.get("k") || "");
    const mid = Object.keys(db.links).find((x) => k && db.links[x] === sha(k));
    if (!mid) return out(302, "", { location: "/login?greska=1" });
    return out(302, "", { location: "/tasks", "set-cookie": sessionCookie(db, mid) });
  }
  if (p === "/api/login" && m === "POST") {
    // biranje naloga bez linka postoji samo lokalno
    if (!opts.allowPicker) return out(403, { error: "link" });
    const { memberId } = parse();
    if (!db.members.some((x) => x.id === memberId)) return out(400, { error: "member" });
    return out(200, { ok: true }, { "set-cookie": sessionCookie(db, memberId) });
  }
  if (p === "/api/logout" && m === "POST") return out(200, { ok: true }, { "set-cookie": "pz_s=; Path=/; Max-Age=0" });
  if (p === "/api/members" && m === "GET") return out(200, { members: opts.allowPicker ? db.members.map(({ admin, ...x }) => x) : [], picker: !!opts.allowPicker });

  const me = whoami(db, req.headers, req.query);
  if (!me) return out(401, { error: "login" });

  if (p.startsWith("/uploads/") && m === "GET") {
    const url = await store.fileUrl(p.slice("/uploads/".length).replace(/[^\w.-]/g, ""));
    return url ? out(302, "", { location: url, "cache-control": "private, max-age=3000" }) : out(404, { error: "file" });
  }
  if (p === "/api/version" && m === "GET") return out(200, { version: db.version });
  if (p === "/api/state" && m === "GET") {
    return out(200, {
      version: db.version, meId: me.id, isAdmin: !!me.admin, members: db.members.map(({ admin, ...x }) => x), teams: db.teams, tags: db.tags,
      tasks: db.tasks, comments: db.comments, events: db.events,
      notifications: db.notifications.filter((n) => n.memberId === me.id).slice(-300),
    });
  }

  // fajlovi: lokalno telo ide kroz server, na Vercelu pregledač šalje direktno u Supabase
  if (p === "/api/upload-target" && m === "POST") {
    const b = parse();
    const type = String(b.type || "application/octet-stream").split(";")[0];
    const ext = EXT[type] || (String(b.name || "").match(/\.[a-z0-9]{1,5}$/i)?.[0] ?? ".bin").toLowerCase();
    const file = id() + ext;
    return out(200, { file, ...(await store.uploadTarget(file, type)) });
  }
  if (p === "/api/upload" && m === "POST") {
    const type = String(req.headers["content-type"] || "application/octet-stream").split(";")[0];
    const name = String(query.get("name") || "fajl").slice(0, 120);
    const ext = EXT[type] || (name.match(/\.[a-z0-9]{1,5}$/i)?.[0] ?? ".bin").toLowerCase();
    const file = id() + ext;
    await store.putFile(file, req.body, type);
    return out(200, { url: "/uploads/" + file, name, type, size: req.body.length });
  }

  const body = m === "GET" || m === "DELETE" ? {} : parse();

  if (p === "/api/tasks" && m === "POST") {
    const team = db.teams.find((x) => x.id === body.teamId) || db.teams[0];
    team.counter += 1;
    const t = now();
    const status = STATUSES.includes(body.status) ? body.status : "todo";
    const minOrder = Math.min(0, ...db.tasks.filter((x) => x.status === status).map((x) => x.order));
    const task = {
      id: id(), teamId: team.id, number: team.counter, title: String(body.title || "").trim().slice(0, 300) || "Bez naslova",
      description: String(body.description || ""), status, priority: [0, 1, 2, 3, 4].includes(body.priority) ? body.priority : 0,
      assigneeId: db.members.some((x) => x.id === body.assigneeId) ? body.assigneeId : null,
      due: /^\d{4}-\d{2}-\d{2}$/.test(body.due || "") ? body.due : null,
      tagIds: Array.isArray(body.tagIds) ? body.tagIds.filter((x) => db.tags.some((g) => g.id === x)) : [], attachments: Array.isArray(body.attachments) ? body.attachments : [],
      createdBy: me.id, createdAt: t, updatedAt: t, order: minOrder - 1,
    };
    db.tasks.push(task);
    db.events.push({ id: id(), taskId: task.id, actorId: me.id, type: "created", value: null, via: body.via || null, createdAt: t });
    notify([task.assigneeId], me.id, task.id, "assigned");
    notify([...mentionsIn(task.description)].filter((x) => x !== task.assigneeId), me.id, task.id, "mention");
    changed();
    return out(200, { task });
  }
  const tm = p.match(/^\/api\/tasks\/([\w-]+)$/);
  if (tm) {
    const task = db.tasks.find((x) => x.id === tm[1]);
    if (!task) return out(404, { error: "task" });
    if (m === "DELETE") {
      db.tasks = db.tasks.filter((x) => x !== task);
      db.comments = db.comments.filter((c) => c.taskId !== task.id);
      db.events = db.events.filter((e) => e.taskId !== task.id);
      db.notifications = db.notifications.filter((n) => n.taskId !== task.id);
      changed();
      return out(200, { ok: true });
    }
    if (m === "PATCH") {
      const t = now();
      const ev = (type, value) => db.events.push({ id: id(), taskId: task.id, actorId: me.id, type, value, createdAt: t });
      if (typeof body.title === "string" && body.title.trim() && body.title !== task.title) task.title = body.title.trim().slice(0, 300);
      if (typeof body.description === "string" && body.description !== task.description) {
        const before = mentionsIn(task.description);
        task.description = body.description;
        notify([...mentionsIn(task.description)].filter((x) => !before.has(x)), me.id, task.id, "mention");
      }
      if (STATUSES.includes(body.status) && body.status !== task.status) {
        task.status = body.status; ev("status", body.status);
        notify([task.assigneeId, task.createdBy], me.id, task.id, "status", { value: body.status });
      }
      if ([0, 1, 2, 3, 4].includes(body.priority) && body.priority !== task.priority) { task.priority = body.priority; ev("priority", body.priority); }
      if ("assigneeId" in body && body.assigneeId !== task.assigneeId && (body.assigneeId === null || db.members.some((x) => x.id === body.assigneeId))) {
        task.assigneeId = body.assigneeId; ev("assignee", task.assigneeId);
        notify([task.assigneeId], me.id, task.id, "assigned");
      }
      if ("due" in body && body.due !== task.due && (body.due === null || /^\d{4}-\d{2}-\d{2}$/.test(body.due))) { task.due = body.due; ev("due", task.due); }
      if ("teamId" in body && body.teamId !== task.teamId) {
        const team = db.teams.find((x) => x.id === body.teamId);
        if (team) { team.counter += 1; task.teamId = team.id; task.number = team.counter; ev("team", team.id); }
      }
      if (Array.isArray(body.tagIds)) task.tagIds = body.tagIds.filter((x) => db.tags.some((g) => g.id === x));
      if (Array.isArray(body.attachments)) task.attachments = body.attachments;
      if (typeof body.order === "number" && isFinite(body.order)) task.order = body.order;
      task.updatedAt = t;
      changed();
      return out(200, { task });
    }
  }

  if (p === "/api/comments" && m === "POST") {
    const task = db.tasks.find((x) => x.id === body.taskId);
    if (!task) return out(404, { error: "task" });
    const c = {
      id: id(), taskId: task.id, parentId: db.comments.some((x) => x.id === body.parentId) ? body.parentId : null, authorId: me.id,
      text: String(body.text || "").slice(0, 20000), attachments: Array.isArray(body.attachments) ? body.attachments : [], createdAt: now(),
    };
    if (!c.text.trim() && !c.attachments.length) return out(400, { error: "empty" });
    db.comments.push(c);
    const mentioned = mentionsIn(c.text);
    notify([...mentioned], me.id, task.id, "mention", { commentId: c.id });
    const thread = c.parentId ? db.comments.filter((x) => x.id === c.parentId || x.parentId === c.parentId).map((x) => x.authorId) : [];
    notify([task.assigneeId, task.createdBy, ...thread].filter((x) => !mentioned.has(x)), me.id, task.id, "comment", { commentId: c.id });
    task.updatedAt = c.createdAt;
    changed();
    return out(200, { comment: c });
  }
  const cm = p.match(/^\/api\/comments\/([\w-]+)$/);
  if (cm && m === "DELETE") {
    const c = db.comments.find((x) => x.id === cm[1]);
    if (!c || c.authorId !== me.id) return out(403, { error: "forbidden" });
    db.comments = db.comments.filter((x) => x.id !== c.id && x.parentId !== c.id);
    changed();
    return out(200, { ok: true });
  }

  if (p === "/api/notifications/read" && m === "POST") {
    let n = 0;
    for (const x of db.notifications) if (x.memberId === me.id && !x.read && (body.all || (body.ids || []).includes(x.id) || x.taskId === body.taskId)) { x.read = true; n++; }
    if (n) changed();
    return out(200, { ok: true });
  }

  if (p === "/api/tags" && m === "POST") {
    const name = String(body.name || "").trim().slice(0, 40);
    if (!name) return out(400, { error: "name" });
    const tag = { id: id(), name, color: /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : "#64748b" };
    db.tags.push(tag); changed();
    return out(200, { tag });
  }
  const gm = p.match(/^\/api\/tags\/([\w-]+)$/);
  if (gm && m === "DELETE") {
    db.tags = db.tags.filter((x) => x.id !== gm[1]);
    for (const t of db.tasks) t.tagIds = t.tagIds.filter((x) => x !== gm[1]);
    changed();
    return out(200, { ok: true });
  }
  if (p === "/api/teams" && m === "POST") {
    const name = String(body.name || "").trim().slice(0, 40);
    const key = String(body.key || name.slice(0, 3)).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (!name || !key) return out(400, { error: "name" });
    const team = { id: id(), name, key, counter: 0 };
    db.teams.push(team); changed();
    return out(200, { team });
  }
  if (p === "/api/me" && m === "PATCH") {
    const self = db.members.find((x) => x.id === me.id);
    if (typeof body.name === "string" && body.name.trim()) { self.name = body.name.trim().slice(0, 60); self.initials = self.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase(); }
    if (typeof body.role === "string") self.role = body.role.trim().slice(0, 60);
    if (/^#[0-9a-f]{6}$/i.test(body.color || "")) self.color = body.color;
    changed();
    return out(200, { ok: true });
  }
  // admin pravi nov lični link za člana (stari prestaje da važi)
  const lm = p.match(/^\/api\/members\/([\w-]+)\/link$/);
  if (lm && m === "POST") {
    if (!me.admin) return out(403, { error: "admin" });
    if (!db.members.some((x) => x.id === lm[1])) return out(404, { error: "member" });
    const token = crypto.randomBytes(18).toString("base64url");
    db.links[lm[1]] = sha(token);
    changed();
    return out(200, { path: "/api/enter?k=" + token });
  }

  return out(404, { error: "not_found" });
}

/** Napravi (ili zameni) lične linkove za sve članove; vraća { memberId: putanja }. Koristi tools/linkovi.mjs. */
export function makeLinks(db) {
  db.links ??= {};
  const res = {};
  for (const mem of db.members) { const token = crypto.randomBytes(18).toString("base64url"); db.links[mem.id] = sha(token); res[mem.id] = "/api/enter?k=" + token; }
  return res;
}
