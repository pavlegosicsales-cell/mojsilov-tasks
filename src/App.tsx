import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createTask, getState, listMembers, load, login, logout, makeLink, markRead, createTeam, deleteTag, updateMe, useStore, taskKey, type Attachment, type Member, type Priority, type Status, type Task } from "./store";
import { navigate, useLocation } from "./router";
import { setLang, t, useLang, type Lang } from "./i18n";
import { ago } from "./dates";
import { Avatar, Icon, Kbd, StatusIcon, STATUS_LABEL, TagChip, Toaster, toast, useIsMobile } from "./ui";
import { AssigneePicker, DuePicker, PriorityPicker, StatusPicker, TagPicker, TeamPicker } from "./pickers";
import { AttachButton, Attachments, MentionTextarea, MicButton, RecordingBar, toMarkup, useRecorder, useUploads } from "./rich";
import { TasksPage } from "./Tasks";
import { TaskDetail } from "./Detail";

// ---------- globalno: nov zadatak ----------
type NewDefaults = Partial<Pick<Task, "status" | "due" | "teamId" | "assigneeId" | "priority">> & { voice?: boolean };
let openNew: ((d: NewDefaults) => void) | null = null;
export const openNewTask = (d: NewDefaults = {}) => openNew?.(d);
let openPalette: (() => void) | null = null;

export function App() {
  const { ready, loggedIn } = useStore((s) => ({ ready: s.ready, loggedIn: s.loggedIn }), );
  useLang();
  useEffect(() => { void load(); }, []);
  if (!ready) return <div className="splash"><Logo size={56} /></div>;
  if (!loggedIn) return <Login />;
  return <Shell />;
}

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo">
      <rect x="2" y="2" width="12" height="18" rx="3.5" fill="currentColor" />
      <rect x="16" y="2" width="14" height="11" rx="3.5" fill="var(--accent)" />
      <rect x="16" y="15" width="14" height="15" rx="3.5" fill="currentColor" opacity=".55" />
      <rect x="2" y="22" width="12" height="8" rx="3" fill="currentColor" opacity=".55" />
    </svg>
  );
}

function Login() {
  const [members, setMembers] = useState<Member[]>([]);
  const [picker, setPicker] = useState<boolean | null>(null);
  useEffect(() => { void listMembers().then((r) => { setMembers(r.members); setPicker(r.picker); }); }, []);
  const bad = new URLSearchParams(location.search).has("greska");
  if (picker === false) {
    return (
      <div className="login">
        <div className="login-card">
          <div className="login-brand"><Logo size={34} /><span>PATO</span></div>
          <h1>{t("Zadaci")}</h1>
          <p>{bad ? t("Ovaj link više ne važi. Zatraži nov od Pavla.") : t("Uđi preko svog ličnog linka. Dobićeš ga od Pavla, jedan klik i ostaješ prijavljen.")}</p>
          <LangSwitch />
        </div>
      </div>
    );
  }
  return (
    <div className="login">
      <div className="login-card">
        <div className="login-brand"><Logo size={34} /><span>PATO</span></div>
        <h1>{t("Ko si ti?")}</h1>
        <p>{t("Izaberi svoj nalog da uđeš.")}</p>
        <div className="login-list">
          {members.map((m) => (
            <button key={m.id} type="button" className="login-member" onClick={() => void login(m.id)}>
              <Avatar m={m} size={40} /><span><b>{m.name}</b><small>{m.role}</small></span><Icon name="chevRight" size={18} />
            </button>
          ))}
        </div>
        <LangSwitch />
      </div>
    </div>
  );
}

function LangSwitch() {
  const lang = useLang();
  return (
    <div className="seg">
      {(["sr", "en"] as Lang[]).map((l) => <button key={l} type="button" className={lang === l ? "on" : ""} onClick={() => setLang(l)}>{l === "sr" ? "Srpski" : "English"}</button>)}
    </div>
  );
}

// ---------- okvir ----------
function Shell() {
  const { path } = useLocation();
  const mobile = useIsMobile();
  const [newOpen, setNewOpen] = useState<NewDefaults | null>(null);
  const [palette, setPalette] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const unread = useStore((s) => s.notifications.filter((n) => !n.read).length);
  useEffect(() => { openNew = (d) => setNewOpen(d); openPalette = () => setPalette(true); return () => { openNew = null; openPalette = null; }; }, []);
  useEffect(() => { document.title = (unread ? `(${unread}) ` : "") + "PATO Zadaci"; }, [unread]);
  useEffect(() => { setDrawer(false); }, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.closest("input, textarea, [contenteditable]");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); return; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector(".modal-wrap, .sheet-wrap, .pop")) return;
      if (e.key.toLowerCase() === "n") { e.preventDefault(); setNewOpen({}); }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  if (path === "/" || path === "") { navigate("/tasks", true); return null; }
  let page;
  if (path.startsWith("/tasks/")) page = <TaskDetail id={path.slice(7)} />;
  else if (path === "/tasks") page = <TasksPage />;
  else if (path === "/settings") page = <Settings />;
  else if (path === "/notifications") page = <NotificationsPage />;
  else page = <TasksPage />;
  return (
    <div className="shell">
      {!mobile && <Sidebar />}
      {mobile && drawer && createPortal(<div className="drawer-wrap" onClick={(e) => { if (e.target === e.currentTarget) setDrawer(false); }}><Sidebar drawer /></div>, document.body)}
      <main className="main">{page}</main>
      {mobile && !path.startsWith("/tasks/") && <MobileNav unread={unread} onMenu={() => setDrawer(true)} />}
      {newOpen && <NewTaskModal defaults={newOpen} onClose={() => setNewOpen(null)} />}
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      <Toaster />
    </div>
  );
}

function Sidebar({ drawer }: { drawer?: boolean }) {
  const { path, params } = useLocation();
  const me = useStore((s) => s.members.find((m) => m.id === s.meId));
  const unread = useStore((s) => s.notifications.filter((n) => !n.read).length);
  const counts = useStore((s) => {
    const open = s.tasks.filter((x) => x.status !== "done" && x.status !== "canceled");
    return { all: open.length, mine: open.filter((x) => x.assigneeId === s.meId).length };
  });
  const [notif, setNotif] = useState<HTMLElement | null>(null);
  const [userMenu, setUserMenu] = useState(false);
  const mine = path === "/tasks" && params.get("assignee") === "me";
  return (
    <aside className={"sidebar" + (drawer ? " drawer" : "")}>
      <div className="sb-top">
        <button type="button" className="sb-brand" onClick={() => navigate("/tasks")}><Logo /><span>PATO</span></button>
        <button type="button" className="iconbtn round sb-bell" aria-label={t("Obaveštenja")} onClick={(e) => (drawer ? navigate("/notifications") : setNotif(notif ? null : e.currentTarget))}>
          <Icon name="bell" size={16} />{unread > 0 && <span className="badge">{unread > 99 ? "99+" : unread}</span>}
        </button>
        <button type="button" className="iconbtn round sb-plus" aria-label={t("Nov zadatak")} onClick={() => openNewTask()}><Icon name="plus" size={16} stroke={2.4} /></button>
      </div>
      <button type="button" className="sb-search" onClick={() => openPalette?.()}><Icon name="search" size={16} /><span>{t("Pretraga")}</span><span className="sb-kbd"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span></button>
      <nav className="sb-nav">
        <button type="button" className={"sb-item" + (path.startsWith("/tasks") && !mine ? " on" : "")} onClick={() => navigate("/tasks")}><Icon name="board" size={17} /><span>{t("Zadaci")}</span><span className="sb-count">{counts.all}</span></button>
        <button type="button" className={"sb-item" + (mine ? " on" : "")} onClick={() => navigate("/tasks?assignee=me")}><Icon name="user" size={17} /><span>{t("Moji zadaci")}</span><span className="sb-count">{counts.mine}</span></button>
        <button type="button" className={"sb-item" + (path === "/notifications" ? " on" : "")} onClick={() => navigate("/notifications")}><Icon name="bell" size={17} /><span>{t("Obaveštenja")}</span>{unread > 0 && <span className="sb-count blue">{unread}</span>}</button>
      </nav>
      <div className="sb-bottom">
        <button type="button" className={"sb-item" + (path === "/settings" ? " on" : "")} onClick={() => navigate("/settings")}><Icon name="settings" size={17} /><span>{t("Podešavanja")}</span></button>
        <div className="sb-user-wrap">
          <button type="button" className="sb-user" onClick={() => setUserMenu((u) => !u)}>
            <Avatar m={me} size={32} /><span><b>{me?.name}</b><small>{me?.role}</small></span><Icon name="chevsUD" size={15} />
          </button>
          {userMenu && (
            <div className="sb-user-menu">
              <button type="button" className="menu-item" onClick={() => { setUserMenu(false); navigate("/settings"); }}><span className="menu-ic"><Icon name="user" size={15} /></span>{t("Profil")}</button>
              <button type="button" className="menu-item danger" onClick={() => void logout()}><span className="menu-ic"><Icon name="logout" size={15} /></span>{t("Odjavi se")}</button>
            </div>
          )}
        </div>
      </div>
      {notif && <NotificationsPopover anchor={notif} onClose={() => setNotif(null)} />}
    </aside>
  );
}

function MobileNav({ unread, onMenu }: { unread: number; onMenu: () => void }) {
  const { path, params } = useLocation();
  const [fab, setFab] = useState(false);
  const rec = useRecorder((a) => { setFab(false); openNewTask({ voice: true }); pendingVoice = a; });
  const mine = path === "/tasks" && params.get("assignee") === "me";
  const tabs: [string, string, string, boolean][] = [
    ["Zadaci", "board", "/tasks", path === "/tasks" && !mine],
    ["Moji", "user", "/tasks?assignee=me", mine],
    ["Obaveštenja", "bell", "/notifications", path === "/notifications"],
  ];
  return (
    <>
      <nav className="mnav">
        <button type="button" className="mnav-menu" aria-label="Menu" onClick={onMenu}><Icon name="menu" size={22} />{unread > 0 && <span className="badge">{unread > 99 ? "99+" : unread}</span>}</button>
        <div className="mnav-tabs">
          {tabs.map(([l, ic, to, on]) => (
            <button key={to} type="button" className={"mnav-tab" + (on ? " on" : "")} onClick={() => navigate(to)}>
              <Icon name={ic} size={20} />{l === "Obaveštenja" && unread > 0 && <span className="badge">{unread > 99 ? "99+" : unread}</span>}
              <span>{t(l === "Moji" ? "Moji" : l)}</span>
            </button>
          ))}
        </div>
      </nav>
      {(rec.rec || rec.asking) ? (
        <div className="fab-rec"><RecordingBar r={rec} /></div>
      ) : (
        <>
          {fab && createPortal(
            <div className="fab-wrap" onClick={() => setFab(false)}>
              <div className="fab-menu" onClick={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => { setFab(false); openNewTask(); }}><Icon name="board" size={20} />{t("Nov zadatak")}</button>
                <button type="button" onClick={() => void rec.start()}><Icon name="micVocal" size={20} />{t("Snimi razgovor")}</button>
              </div>
            </div>, document.body)}
          <button type="button" className={"fab" + (fab ? " open" : "")} aria-label={t("Nov zadatak")} onClick={() => setFab((f) => !f)}><Icon name={fab ? "x" : "plus"} size={26} stroke={2.2} /></button>
        </>
      )}
    </>
  );
}
let pendingVoice: Attachment | null = null;

// ---------- nov zadatak ----------
function NewTaskModal({ defaults, onClose }: { defaults: NewDefaults; onClose: () => void }) {
  const teams = useStore((s) => s.teams);
  const { params } = useLocation();
  const urlTeam = params.get("team");
  const [teamId, setTeamId] = useState(defaults.teamId ?? (urlTeam && teams.some((x) => x.id === urlTeam) ? urlTeam : teams[0]?.id));
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [status, setStatus] = useState<Status>(defaults.status ?? "todo");
  const [priority, setPriority] = useState<Priority>(defaults.priority ?? 0);
  const [assigneeId, setAssignee] = useState<string | null>(defaults.assigneeId !== undefined ? defaults.assigneeId : null);
  const [due, setDue] = useState<string | null>(defaults.due ?? null);
  const [tagIds, setTags] = useState<string[]>([]);
  const [att, setAtt] = useState<Attachment[]>(() => { const v = pendingVoice; pendingVoice = null; return v ? [v] : []; });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const up = useUploads();
  const rec = useRecorder((a) => setAtt((x) => [...x, a]));
  const mobile = useIsMobile();
  const addFiles = async (f: File[]) => { const a = await up.send(f); setAtt((x) => [...x, ...a]); };
  const valid = (title.trim() || att.length > 0) && !busy && !up.pending;
  const submit = async () => {
    if (!valid) { titleRef.current?.focus(); return; }
    setBusy(true);
    try {
      const fallback = att.some((a) => a.type.startsWith("audio/")) ? t("Glasovna poruka") : t("Bez naslova");
      const task = await createTask({ teamId, title: title.trim() || fallback, description: toMarkup(desc.trim(), getState().members), status, priority, assigneeId, due, tagIds, attachments: att });
      if (more) { setTitle(""); setDesc(""); setAtt([]); titleRef.current?.focus(); toast(`${taskKey(task, getState().teams)} ✓`); }
      else { onClose(); toast(`${taskKey(task, getState().teams)} ✓`); }
    } finally { setBusy(false); }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".pop, .sheet-wrap")) onClose();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  useEffect(() => { const el = titleRef.current; if (!el) return; el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }, [title]);
  const chips = (
    <div className="nt-chips">
      <StatusPicker value={status} onChange={setStatus} />
      <PriorityPicker value={priority} onChange={setPriority} />
      <AssigneePicker value={assigneeId} onChange={setAssignee} />
      <DuePicker value={due} onChange={setDue} />
      <TagPicker value={tagIds} onChange={setTags} />
    </div>
  );
  return createPortal(
    <div className="modal-wrap" onPointerDown={(e) => { if (e.target === e.currentTarget && !mobile) onClose(); }}>
      <div className={"modal nt" + (drag ? " drag" : "")}
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = [...e.dataTransfer.files]; if (f.length) void addFiles(f); }}>
        {mobile && <div className="sheet-grip" />}
        <div className="nt-head">
          {mobile ? (
            <>
              <button type="button" className="iconbtn round lg" aria-label={t("Zatvori")} onClick={onClose}><Icon name="x" size={18} /></button>
              <TeamPicker value={teamId} onChange={setTeamId} />
              <button type="button" className={"iconbtn round lg send" + (valid ? " on" : "")} aria-label={t("Napravi zadatak")} onClick={() => void submit()}><Icon name="arrowUp" size={18} /></button>
            </>
          ) : (
            <>
              <TeamPicker value={teamId} onChange={setTeamId} />
              <Icon name="chevRight" size={15} className="muted-text" />
              <h2>{t("Nov zadatak")}</h2>
              <button type="button" className="iconbtn round nt-x" aria-label={t("Zatvori")} onClick={onClose}><Icon name="x" size={16} /></button>
            </>
          )}
        </div>
        <div className="nt-body">
          <textarea ref={titleRef} className="nt-title" rows={1} autoFocus placeholder={t("Naslov zadatka")} value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ""))}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); (document.querySelector(".nt-desc") as HTMLElement | null)?.focus(); } }} />
          <MentionTextarea className="nt-desc" value={desc} onChange={setDesc} placeholder={t("Dodaj opis... @ za člana tima, slike i fajlove nalepi ili prevuci.")} minRows={2} onPasteFiles={(f) => void addFiles(f)} />
          <Attachments items={att} onRemove={(a) => setAtt((x) => x.filter((y) => y !== a))} />
          {up.pending > 0 && <div className="uploading">{t("Učitavanje...")}</div>}
        </div>
        {chips}
        <div className="nt-foot">
          {(rec.rec || rec.asking) ? <RecordingBar r={rec} /> : (
            <>
              <AttachButton onFiles={(f) => void addFiles(f)} />
              <MicButton r={rec} />
              <label className="switch"><input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} /><i /><span>{t("Napravi još")}</span></label>
              {!mobile && <button type="button" className="btn primary" disabled={!valid} onClick={() => void submit()}>{t("Napravi zadatak")}<Kbd>Ctrl</Kbd><Kbd>Enter</Kbd></button>}
            </>
          )}
        </div>
      </div>
    </div>, document.body);
}

// ---------- obaveštenja ----------
function useNotifItems() {
  const { notifications, tasks, teams, members } = useStore((s) => s);
  return useMemo(() => [...notifications].reverse().map((n) => {
    const task = tasks.find((x) => x.id === n.taskId);
    const actor = members.find((m) => m.id === n.actorId);
    const verb = n.type === "mention" ? "te je označio u" : n.type === "assigned" ? "ti je dodelio" : n.type === "comment" ? "je komentarisao" : "je promenio status";
    return { n, task, actor, verb, key: task ? taskKey(task, teams) : "" };
  }).filter((x) => x.task), [notifications, tasks, teams, members]);
}
function NotifList({ onPick, filter }: { onPick: () => void; filter: "all" | "unread" }) {
  const items = useNotifItems().filter((x) => filter === "all" || !x.n.read);
  if (!items.length) return <div className="empty"><Icon name="bell" size={22} /><span>{t("Nema obaveštenja")}</span></div>;
  return (
    <div className="notif-list">
      {items.map(({ n, task, actor, verb, key }) => (
        <button key={n.id} type="button" className={"notif" + (n.read ? "" : " unread")} onClick={() => { void markRead({ taskId: n.taskId }); onPick(); navigate("/tasks/" + n.taskId); }}>
          <Avatar m={actor} size={28} />
          <span className="notif-body">
            <span><b>{actor?.name}</b> {t(verb)} <b>{key}</b>{n.type === "status" && n.value ? <> · <StatusIcon status={n.value as Status} size={12} /> {t(STATUS_LABEL[n.value as Status])}</> : null}</span>
            <span className="notif-title">{task!.title}</span>
            <small>{ago(n.createdAt)}</small>
          </span>
          {!n.read && <i className="notif-dot" />}
        </button>
      ))}
    </div>
  );
}
function NotificationsPopover({ anchor, onClose }: { anchor: HTMLElement; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const r = anchor.getBoundingClientRect();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("pointerdown", down, true); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key); };
  }, [anchor, onClose]);
  return createPortal(
    <div ref={ref} className="pop notif-pop" style={{ top: r.bottom + 8, left: Math.max(8, r.left - 20) }}>
      <div className="notif-head">
        <b>{t("Obaveštenja")}</b>
        <div className="seg sm">{(["all", "unread"] as const).map((f) => <button key={f} type="button" className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{t(f === "all" ? "Sve" : "Nepročitano")}</button>)}</div>
      </div>
      <NotifList onPick={onClose} filter={filter} />
      <div className="notif-foot"><button type="button" className="btn ghost sm" onClick={() => void markRead({ all: true })}><Icon name="check" size={14} />{t("Označi sve kao pročitano")}</button></div>
    </div>, document.body);
}
function NotificationsPage() {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  return (
    <div className="page narrow">
      <header className="page-head">
        <span className="page-ic"><Icon name="bell" size={20} /></span><h1>{t("Obaveštenja")}</h1>
      </header>
      <div className="notif-toolbar">
        <div className="seg">{(["all", "unread"] as const).map((f) => <button key={f} type="button" className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{t(f === "all" ? "Sve" : "Nepročitano")}</button>)}</div>
        <button type="button" className="btn ghost sm" onClick={() => void markRead({ all: true })}><Icon name="check" size={14} />{t("Označi sve kao pročitano")}</button>
      </div>
      <div className="card"><NotifList onPick={() => undefined} filter={filter} /></div>
    </div>
  );
}

// ---------- Ctrl+K ----------
function CommandPalette({ onClose }: { onClose: () => void }) {
  const { tasks, teams } = useStore((s) => ({ tasks: s.tasks, teams: s.teams }));
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const query = q.trim().toLowerCase();
  const actions = [
    { id: "new", label: t("Nov zadatak"), icon: "plus", run: () => openNewTask() },
    { id: "mine", label: t("Moji zadaci"), icon: "user", run: () => navigate("/tasks?assignee=me") },
    { id: "board", label: `${t("Idi na")}: ${t("Tabla")}`, icon: "board", run: () => navigate("/tasks?view=board") },
    { id: "list", label: `${t("Idi na")}: ${t("Lista")}`, icon: "list", run: () => navigate("/tasks?view=list") },
    { id: "cal", label: `${t("Idi na")}: ${t("Kalendar")}`, icon: "calendar", run: () => navigate("/tasks?view=calendar") },
    { id: "set", label: t("Podešavanja"), icon: "settings", run: () => navigate("/settings") },
  ].filter((a) => !query || a.label.toLowerCase().includes(query));
  const found = tasks.filter((x) => !query || x.title.toLowerCase().includes(query) || taskKey(x, teams).toLowerCase().includes(query))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
  const rows = [...found.map((x) => ({ id: x.id, label: x.title, sub: taskKey(x, teams), status: x.status, run: () => navigate("/tasks/" + x.id) })), ...actions.map((a) => ({ ...a, sub: "", status: null as Status | null }))];
  useEffect(() => setActive(0), [q]);
  const go = (i: number) => { const r = rows[i]; if (!r) return; onClose(); r.run(); };
  return createPortal(
    <div className="modal-wrap top" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette">
        <div className="palette-input"><Icon name="search" size={17} />
          <input autoFocus placeholder={t("Pretraži zadatke...")} value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(active); }
            }} />
          <Kbd>Esc</Kbd>
        </div>
        <div className="palette-list">
          {rows.length === 0 && <div className="empty">{t("Nema rezultata")}</div>}
          {rows.map((r, i) => (
            <button key={r.id} type="button" className={"palette-row" + (i === active ? " active" : "")} onPointerEnter={() => setActive(i)} onClick={() => go(i)}>
              {r.status ? <StatusIcon status={r.status} /> : <Icon name={(r as { icon?: string }).icon ?? "board"} size={16} />}
              {r.sub && <span className="palette-key">{r.sub}</span>}
              <span className="palette-label">{r.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>, document.body);
}

// ---------- lični linkovi za ulaz (samo admin) ----------
function AccessLinks() {
  const members = useStore((s) => s.members);
  const [links, setLinks] = useState<Record<string, string>>({});
  const make = async (id: string) => { const { path } = await makeLink(id); setLinks((l) => ({ ...l, [id]: location.origin + path })); };
  return (
    <section className="card set-card">
      <h3>{t("Linkovi za ulaz")}</h3>
      <p className="set-note">{t("Svako ulazi preko svog ličnog linka, bez šifre. Nov link poništava stari. Link se vidi samo sada, pošalji ga odmah.")}</p>
      <div className="set-list">
        {members.map((m) => (
          <div key={m.id} className="set-link">
            <Avatar m={m} size={26} /><b>{m.name}</b>
            {links[m.id] ? (
              <button type="button" className="btn sm primary" onClick={() => { void navigator.clipboard.writeText(links[m.id]); toast(t("Link je kopiran")); }}><Icon name="copy" size={14} />{t("Kopiraj link")}</button>
            ) : (
              <button type="button" className="btn sm" onClick={() => void make(m.id)}><Icon name="link" size={14} />{t("Napravi link")}</button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------- podešavanja ----------
function Settings() {
  const me = useStore((s) => s.members.find((m) => m.id === s.meId)!);
  const { teams, tags, isAdmin } = useStore((s) => ({ teams: s.teams, tags: s.tags, isAdmin: s.isAdmin }));
  const [name, setName] = useState(me.name);
  const [role, setRole] = useState(me.role);
  const [team, setTeam] = useState({ name: "", key: "" });
  const [theme, setTheme] = useState(() => localStorage.getItem("pz:theme") || "dark");
  const COLORS = ["#16a34a", "#2563eb", "#db2777", "#9333ea", "#ea580c", "#0891b2", "#ca8a04", "#64748b"];
  const applyTheme = (v: string) => { setTheme(v); localStorage.setItem("pz:theme", v); document.documentElement.classList.toggle("light", v === "light"); };
  return (
    <div className="page narrow settings">
      <header className="page-head"><span className="page-ic"><Icon name="settings" size={20} /></span><h1>{t("Podešavanja")}</h1></header>

      <section className="card set-card">
        <h3>{t("Profil")}</h3>
        <div className="set-row"><Avatar m={me} size={44} />
          <div className="set-fields">
            <label><span>{t("Ime")}</span><input className="inp" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== me.name && void updateMe({ name })} /></label>
            <label><span>{t("Uloga")}</span><input className="inp" value={role} onChange={(e) => setRole(e.target.value)} onBlur={() => role !== me.role && void updateMe({ role })} /></label>
          </div>
        </div>
        <div className="set-colors"><span>{t("Boja")}</span>{COLORS.map((c) => <button key={c} type="button" className={"swatch" + (me.color === c ? " on" : "")} style={{ background: c }} onClick={() => void updateMe({ color: c })} aria-label={c} />)}</div>
      </section>

      <section className="card set-card">
        <h3>{t("Jezik")}</h3>
        <LangSwitch />
        <h3>{t("Tema")}</h3>
        <div className="seg">{["dark", "light"].map((v) => <button key={v} type="button" className={theme === v ? "on" : ""} onClick={() => applyTheme(v)}>{t(v === "dark" ? "Tamna" : "Svetla")}</button>)}</div>
      </section>

      <section className="card set-card">
        <h3>{t("Timovi")}</h3>
        <div className="set-list">{teams.map((x) => <div key={x.id} className="set-item"><Icon name="users" size={15} /><span>{x.name}</span><code>{x.key}</code><small>{x.counter}</small></div>)}</div>
        <div className="set-add">
          <input className="inp" placeholder={t("Naziv")} value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} />
          <input className="inp key" placeholder={t("Oznaka")} maxLength={5} value={team.key} onChange={(e) => setTeam({ ...team, key: e.target.value.toUpperCase() })} />
          <button type="button" className="btn primary" disabled={!team.name.trim()} onClick={() => void createTeam(team.name, team.key || team.name.slice(0, 3)).then(() => setTeam({ name: "", key: "" }))}>{t("Dodaj tim")}</button>
        </div>
      </section>

      <section className="card set-card">
        <h3>{t("Tagovi")}</h3>
        <div className="tagwrap">{tags.map((x) => <TagChip key={x.id} tag={x} onRemove={() => void deleteTag(x.id)} />)}</div>
        <TagPicker value={[]} onChange={() => undefined} />
      </section>

      {isAdmin && <AccessLinks />}

      <section className="card set-card">
        <h3>{t("Prečice")}</h3>
        <div className="shortcuts">
          <span><Kbd>N</Kbd> {t("Nov zadatak")}</span><span><Kbd>Ctrl</Kbd><Kbd>K</Kbd> {t("Pretraga")}</span><span><Kbd>/</Kbd> {t("Naslov ili broj")}</span>
          <span><Kbd>Ctrl</Kbd><Kbd>Enter</Kbd> {t("Pošalji")}</span><span><Kbd>0</Kbd>–<Kbd>5</Kbd> {t("Prioritet")} / Status</span>
        </div>
      </section>

      <button type="button" className="btn ghost danger-text" onClick={() => void logout()}><Icon name="logout" size={15} />{t("Odjavi se")}</button>
    </div>
  );
}
