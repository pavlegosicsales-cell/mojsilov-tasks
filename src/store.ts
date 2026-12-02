import { useRef, useSyncExternalStore } from "react";

export type Status = "backlog" | "todo" | "in_progress" | "review" | "done" | "canceled";
export type Priority = 0 | 1 | 2 | 3 | 4;
export type Attachment = { url: string; name: string; type: string; size?: number; duration?: number };
export type Member = { id: string; name: string; initials: string; color: string; role: string };
export type Team = { id: string; name: string; key: string; counter: number };
export type Tag = { id: string; name: string; color: string };
export type Task = {
  id: string; teamId: string; number: number; title: string; description: string; status: Status;
  priority: Priority; assigneeId: string | null; due: string | null; tagIds: string[]; attachments: Attachment[];
  createdBy: string; createdAt: string; updatedAt: string; order: number;
};
export type Comment = { id: string; taskId: string; parentId: string | null; authorId: string; text: string; attachments: Attachment[]; createdAt: string };
export type TaskEvent = { id: string; taskId: string; actorId: string; type: string; value: unknown; via?: string | null; createdAt: string };
export type Notification = { id: string; memberId: string; actorId: string; taskId: string; type: string; value?: string; read: boolean; createdAt: string; commentId?: string };

export type State = {
  ready: boolean; loggedIn: boolean; version: number; meId: string; isAdmin?: boolean;
  members: Member[]; teams: Team[]; tags: Tag[]; tasks: Task[]; comments: Comment[]; events: TaskEvent[]; notifications: Notification[];
};

let state: State = { ready: false, loggedIn: false, version: 0, meId: "", members: [], teams: [], tags: [], tasks: [], comments: [], events: [], notifications: [] };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; emit(); };

function shallowEqual(a: unknown, b: unknown) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Birač sme da vrati nov objekat/niz: plitko poređenje čuva istu referencu dok se sadržaj ne promeni. */
export function useStore<T>(pick: (s: State) => T): T {
  const cache = useRef<{ s: State; v: T } | null>(null);
  return useSyncExternalStore(subscribe, () => {
    if (cache.current && cache.current.s === state) return cache.current.v;
    const v = pick(state);
    if (cache.current && shallowEqual(cache.current.v, v)) { cache.current = { s: state, v: cache.current.v }; return cache.current.v; }
    cache.current = { s: state, v };
    return v;
  });
}
export const getState = () => state;

// Ugrađeno u Mojsilov dashboard: sesija stiže u #pzs=... i čuva se lokalno (kolačić u iframe-u iPhone blokira).
const EMBED_KEY = "pz:embed";
const embedSesija = (): string | null => { try { return localStorage.getItem(EMBED_KEY); } catch { return null; } };
{
  const m = location.hash.match(/pzs=([^&]+)/);
  if (m) { try { localStorage.setItem(EMBED_KEY, decodeURIComponent(m[1])); } catch { /* bez skladišta */ } history.replaceState(null, "", location.pathname + location.search); }
}
const authH = (): Record<string, string> => { const s = embedSesija(); return s ? { "x-pz-session": s } : {}; };
/** URL priloga (/uploads/...) sa sesijom, kad je aplikacija ugrađena (img/audio ne šalju zaglavlja). */
export const fileSrc = (url: string): string => { const s = embedSesija(); return s && url.startsWith("/uploads/") ? `${url}${url.includes("?") ? "&" : "?"}pzs=${encodeURIComponent(s)}` : url; };

async function req<T = unknown>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...authH() }, body: body ? JSON.stringify(body) : undefined, credentials: "include" });
  if (r.status === 401) { set({ loggedIn: false, ready: true }); throw new Error("login"); }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || String(r.status));
  return r.json();
}

export async function load() {
  try {
    const s = await req<Omit<State, "ready" | "loggedIn">>("GET", "/api/state");
    set({ ...s, ready: true, loggedIn: true });
  } catch { /* 401 već obrađen */ }
}
export async function refresh() {
  if (!state.loggedIn) return;
  try {
    const { version } = await req<{ version: number }>("GET", "/api/version");
    if (version !== state.version) await load();
  } catch { /* nema mreže */ }
}
setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 4000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void refresh(); });

export const login = async (memberId: string) => { await req("POST", "/api/login", { memberId }); await load(); };
export const logout = async () => { await req("POST", "/api/logout"); try { localStorage.removeItem(EMBED_KEY); } catch { /* */ } set({ loggedIn: false }); };
export const listMembers = () => req<{ members: Member[]; picker: boolean }>("GET", "/api/members");

export async function createTask(data: Partial<Task>) {
  const { task } = await req<{ task: Task }>("POST", "/api/tasks", data);
  await load();
  return task;
}
export async function updateTask(id: string, patch: Partial<Task>) {
  // odmah na ekranu, pa server
  set({ tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
  try { await req("PATCH", "/api/tasks/" + id, patch); } finally { await load(); }
}
export async function deleteTask(id: string) {
  set({ tasks: state.tasks.filter((t) => t.id !== id) });
  await req("DELETE", "/api/tasks/" + id);
  await load();
}
export async function addComment(taskId: string, text: string, attachments: Attachment[], parentId: string | null = null) {
  await req("POST", "/api/comments", { taskId, text, attachments, parentId });
  await load();
}
export async function deleteComment(id: string) { await req("DELETE", "/api/comments/" + id); await load(); }
export async function markRead(p: { all?: boolean; ids?: string[]; taskId?: string }) {
  set({ notifications: state.notifications.map((n) => (p.all || p.ids?.includes(n.id) || n.taskId === p.taskId ? { ...n, read: true } : n)) });
  await req("POST", "/api/notifications/read", p);
}
export async function createTag(name: string, color: string) { const { tag } = await req<{ tag: Tag }>("POST", "/api/tags", { name, color }); await load(); return tag; }
export async function deleteTag(id: string) { await req("DELETE", "/api/tags/" + id); await load(); }
export async function createTeam(name: string, key: string) { await req("POST", "/api/teams", { name, key }); await load(); }
export async function updateMe(patch: Partial<Member>) { await req("PATCH", "/api/me", patch); await load(); }

/** Na Vercelu fajl ide direktno u Supabase Storage (potpisan link), lokalno kroz server. */
export async function upload(file: Blob, name: string): Promise<Attachment> {
  const type = file.type || "application/octet-stream";
  const target = await req<{ mode: "direct" | "server"; file: string; put?: string }>("POST", "/api/upload-target", { name, type });
  if (target.mode === "direct" && target.put) {
    const r = await fetch(target.put, { method: "PUT", body: file, headers: { "content-type": type, "x-upsert": "false" } });
    if (!r.ok) throw new Error("upload");
    return { url: "/uploads/" + target.file, name, type, size: file.size };
  }
  const r = await fetch("/api/upload?name=" + encodeURIComponent(name), { method: "POST", body: file, headers: { "content-type": type, ...authH() }, credentials: "include" });
  if (!r.ok) throw new Error("upload");
  return r.json();
}
export const makeLink = (memberId: string) => req<{ path: string }>("POST", `/api/members/${memberId}/link`);

// ---------- izvedeno ----------
export const taskKey = (t: Task, teams: Team[]) => `${teams.find((x) => x.id === t.teamId)?.key ?? "?"}-${t.number}`;
export const MENTION = /@\[([^\]]+)\]\(([a-z0-9_-]+)\)/gi;
export function mentionedIn(text: string) {
  const out = new Set<string>();
  for (const m of text.matchAll(MENTION)) out.add(m[2]);
  return out;
}
/** Članovi označeni (@) u opisu ili komentarima zadatka. */
export function taggedMembers(t: Task, comments: Comment[]) {
  const s = mentionedIn(t.description);
  for (const c of comments) if (c.taskId === t.id) for (const x of mentionedIn(c.text)) s.add(x);
  return s;
}
