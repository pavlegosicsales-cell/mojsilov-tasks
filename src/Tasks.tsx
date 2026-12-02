import { useEffect, useMemo, useRef, useState } from "react";
import { getState, taggedMembers, taskKey, updateTask, useStore, type Priority, type Status, type Task } from "./store";
import { navigate, setParams, useLocation } from "./router";
import { plural, t, useLang } from "./i18n";
import { monthTitle, parseYmd, relDay, today, ymd } from "./dates";
import { Avatar, DueBadge, Icon, isClosed, Kbd, Menu, PRIORITY_LABEL, PriorityIcon, STATUSES, STATUS_LABEL, StatusIcon, TagChip, useIsMobile, useMenu, type MenuItem } from "./ui";
import { MiniCalendar } from "./pickers";
import { openNewTask } from "./App";

type View = "board" | "list" | "calendar";
type Sort = "manual" | "priority" | "due" | "newest" | "updated" | "title";
const SORTS: [Sort, string][] = [["manual", "Ručno"], ["priority", "Prioritet"], ["due", "Rok"], ["newest", "Najnovije"], ["updated", "Poslednja izmena"], ["title", "Naslov"]];

function useFilters() {
  const { params } = useLocation();
  const mobile = useIsMobile();
  const stored = (localStorage.getItem(mobile ? "pz:view-m" : "pz:view") as View | null) ?? (mobile ? "list" : "board");
  return {
    team: params.get("team"), q: params.get("q") ?? "", assignee: params.get("assignee"), mentioned: params.get("mentioned"),
    priority: params.get("priority"), tag: params.get("tag"), sort: (params.get("sort") as Sort) ?? "manual",
    view: (params.get("view") as View) ?? stored,
  };
}
type F = ReturnType<typeof useFilters>;

function applyFilters(tasks: Task[], f: F, meId: string, comments: ReturnType<typeof getState>["comments"], teams: ReturnType<typeof getState>["teams"]) {
  const q = f.q.trim().toLowerCase();
  const who = (v: string) => (v === "me" ? meId : v);
  return tasks.filter((x) =>
    (!f.team || x.teamId === f.team) &&
    (!q || x.title.toLowerCase().includes(q) || taskKey(x, teams).toLowerCase().includes(q) || String(x.number) === q) &&
    (!f.assignee || (f.assignee === "none" ? !x.assigneeId : x.assigneeId === who(f.assignee))) &&
    (!f.mentioned || taggedMembers(x, comments).has(who(f.mentioned))) &&
    (!f.priority || String(x.priority) === f.priority) &&
    (!f.tag || (f.tag === "none" ? x.tagIds.length === 0 : x.tagIds.includes(f.tag))));
}
const prioRank = (p: Priority) => (p === 0 ? 9 : p);
function sortTasks(list: Task[], s: Sort) {
  const a = [...list];
  switch (s) {
    case "priority": return a.sort((x, y) => prioRank(x.priority) - prioRank(y.priority) || x.order - y.order);
    case "due": return a.sort((x, y) => (x.due ?? "9999").localeCompare(y.due ?? "9999") || x.order - y.order);
    case "newest": return a.sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    case "updated": return a.sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
    case "title": return a.sort((x, y) => x.title.localeCompare(y.title, "sr"));
    default: return a.sort((x, y) => x.order - y.order);
  }
}

export function TasksPage() {
  useLang();
  const f = useFilters();
  const mobile = useIsMobile();
  const { tasks, teams, comments, meId } = useStore((s) => ({ tasks: s.tasks, teams: s.teams, comments: s.comments, meId: s.meId }));
  const shown = useMemo(() => sortTasks(applyFilters(tasks, f, meId, comments, teams), f.sort), [tasks, f.team, f.q, f.assignee, f.mentioned, f.priority, f.tag, f.sort, meId, comments, teams]); // eslint-disable-line
  const byStatus = useMemo(() => Object.fromEntries(STATUSES.map((s) => [s, shown.filter((x) => x.status === s)])) as Record<Status, Task[]>, [shown]);
  // redosled za strelice gore/dole u detalju
  useEffect(() => {
    const order = f.view === "calendar" ? shown : STATUSES.flatMap((s) => byStatus[s]);
    sessionStorage.setItem("pz:list", JSON.stringify({ ids: order.map((x) => x.id), back: location.pathname + location.search }));
  }, [shown, byStatus, f.view]);
  const setView = (v: View) => { localStorage.setItem(mobile ? "pz:view-m" : "pz:view", v); setParams({ view: v }); };
  return (
    <div className={"page tasks view-" + f.view}>
      <header className="page-head">
        <span className="page-ic"><Icon name="board" size={20} /></span>
        <h1>{t("Zadaci")}</h1>
        {!mobile && <button type="button" className="btn primary" onClick={() => openNewTask({ teamId: f.team ?? undefined })}><Icon name="plus" size={16} stroke={2.4} />{t("Nov zadatak")}<Kbd>N</Kbd></button>}
      </header>
      <Toolbar f={f} setView={setView} total={tasks.length} />
      {f.view === "board" && <Board byStatus={byStatus} f={f} />}
      {f.view === "list" && <ListView byStatus={byStatus} f={f} />}
      {f.view === "calendar" && <CalendarView tasks={shown} f={f} />}
    </div>
  );
}

// ---------- traka sa filterima ----------
function Toolbar({ f, setView, total }: { f: F; setView: (v: View) => void; total: number }) {
  const { tasks, teams, members, tags } = useStore((s) => ({ tasks: s.tasks, teams: s.teams, members: s.members, tags: s.tags }));
  const mobile = useIsMobile();
  const search = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(f.q);
  useEffect(() => { const id = setTimeout(() => { if (q !== f.q) setParams({ q }); }, 180); return () => clearTimeout(id); }, [q]); // eslint-disable-line
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target as HTMLElement).closest("input, textarea") && !document.querySelector(".modal-wrap")) { e.preventDefault(); search.current?.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const assignee = useMenu(), mentioned = useMenu(), prio = useMenu(), tag = useMenu(), sort = useMenu(), teamM = useMenu(), filt = useMenu(), viewM = useMenu();
  const who = (v: string | null) => (v === "me" ? t("Ja") : v === "none" ? t("Bez izvršioca") : members.find((m) => m.id === v)?.name);
  const anyFilter = !!(f.assignee || f.mentioned || f.priority || f.tag || f.q);
  const memberItems = (key: "assignee" | "mentioned", cur: string | null): MenuItem[] => [
    { key: "all", label: t("Svi"), checked: !cur, onSelect: () => setParams({ [key]: null }) },
    key === "assignee" ? { key: "none", label: t("Bez izvršioca"), icon: <Icon name="userCircle" size={18} />, checked: cur === "none", onSelect: () => setParams({ assignee: "none" }) }
      : { key: "me", label: t("Ja"), checked: cur === "me", onSelect: () => setParams({ mentioned: "me" }) },
    { section: t("Član tima") },
    ...members.map((m) => ({ key: m.id, label: m.name, icon: <Avatar m={m} size={18} />, checked: cur === m.id, onSelect: () => setParams({ [key]: m.id }) })),
  ];
  const prioItems: MenuItem[] = [
    { key: "all", label: t("Svi"), checked: !f.priority, onSelect: () => setParams({ priority: null }) },
    ...[1, 2, 3, 4, 0].map((p) => ({ key: String(p), label: t(PRIORITY_LABEL[p as Priority]), icon: <PriorityIcon p={p as Priority} />, checked: f.priority === String(p), onSelect: () => setParams({ priority: String(p) }) })),
  ];
  const tagItems: MenuItem[] = [
    { key: "all", label: t("Svi"), checked: !f.tag, onSelect: () => setParams({ tag: null }) },
    { key: "none", label: t("Bez taga"), checked: f.tag === "none", onSelect: () => setParams({ tag: "none" }) },
    ...tags.map((x) => ({ key: x.id, label: x.name, icon: <i className="dot" style={{ background: x.color }} />, checked: f.tag === x.id, onSelect: () => setParams({ tag: x.id }) })),
  ];
  const viewIcon = f.view === "board" ? "board" : f.view === "list" ? "list" : "calendar";
  const teamCount = (id: string | null) => tasks.filter((x) => !id || x.teamId === id).length;
  const curTeam = teams.find((x) => x.id === f.team);

  return (
    <div className="toolbar">
      {mobile ? (
        <>
          <button type="button" className="team-select" onClick={teamM.toggle}>
            <span>{curTeam?.name ?? t("Svi timovi")}</span><span className="cnt">{teamCount(f.team)}</span><Icon name="chevsUD" size={16} />
          </button>
          <Menu anchor={teamM.anchor} open={teamM.open} onClose={teamM.close} sheetTitle={t("Tim")}
            items={[{ key: "all", label: <>{t("Svi timovi")} <span className="menu-sub">{total}</span></>, checked: !f.team, onSelect: () => setParams({ team: null }) },
              ...teams.map((x) => ({ key: x.id, label: <>{x.name} <span className="menu-sub">{teamCount(x.id)}</span></>, checked: f.team === x.id, onSelect: () => setParams({ team: x.id }) }))]} />
        </>
      ) : (
        <div className="team-tabs">
          <button type="button" className={!f.team ? "on" : ""} onClick={() => setParams({ team: null })}>{t("Svi timovi")}<span className="cnt">{total}</span></button>
          {teams.map((x) => <button key={x.id} type="button" className={f.team === x.id ? "on" : ""} onClick={() => setParams({ team: x.id })}>{x.name}<span className="cnt">{teamCount(x.id)}</span></button>)}
        </div>
      )}
      <div className="filters">
        <label className="search">
          <Icon name="search" size={16} />
          <input ref={search} placeholder={t("Naslov ili broj")} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setQ(""); (e.target as HTMLInputElement).blur(); } }} />
          {q ? <button type="button" className="iconbtn sm" aria-label="x" onClick={() => setQ("")}><Icon name="x" size={14} /></button> : !mobile && <Kbd>/</Kbd>}
        </label>
        {mobile ? (
          <>
            <button type="button" className={"btn pill" + (anyFilter ? " active" : "")} onClick={filt.toggle}>{t("Filteri")}{anyFilter && <i className="dot blue" />}</button>
            <Menu anchor={filt.anchor} open={filt.open} onClose={filt.close} sheetTitle={t("Filteri")} items={[
              { key: "mine", label: t("Samo moji"), icon: <Icon name="user" size={17} />, checked: f.assignee === "me", onSelect: () => setParams({ assignee: f.assignee === "me" ? null : "me" }) },
              { key: "as", label: <>{t("Izvršilac")}: <b>{who(f.assignee) ?? t("Svi")}</b></>, icon: <Icon name="userCircle" size={17} />, onSelect: () => setTimeout(() => assignee.toggle({ currentTarget: document.body }), 50) },
              { key: "me", label: <>{t("Označen")}: <b>{who(f.mentioned) ?? t("Svi")}</b></>, icon: <Icon name="commentLines" size={17} />, onSelect: () => setTimeout(() => mentioned.toggle({ currentTarget: document.body }), 50) },
              { key: "pr", label: <>{t("Prioritet")}: <b>{f.priority ? t(PRIORITY_LABEL[Number(f.priority) as Priority]) : t("Svi")}</b></>, icon: <PriorityIcon p={2} />, onSelect: () => setTimeout(() => prio.toggle({ currentTarget: document.body }), 50) },
              { key: "tg", label: <>{t("Tag")}: <b>{f.tag ? f.tag === "none" ? t("Bez taga") : tags.find((x) => x.id === f.tag)?.name : t("Svi")}</b></>, icon: <Icon name="tag" size={17} />, onSelect: () => setTimeout(() => tag.toggle({ currentTarget: document.body }), 50) },
              { key: "so", label: <>{t("Sortiraj")}: <b>{t(SORTS.find((s) => s[0] === f.sort)![1])}</b></>, icon: <Icon name="chevsUD" size={17} />, onSelect: () => setTimeout(() => sort.toggle({ currentTarget: document.body }), 50) },
              ...(anyFilter ? [{ divider: true } as MenuItem, { key: "reset", label: t("Poništi"), icon: <Icon name="x" size={17} />, danger: true, onSelect: () => { setQ(""); setParams({ assignee: null, mentioned: null, priority: null, tag: null, q: null }); } }] : []),
            ]} />
            <button type="button" className="iconbtn round lg" aria-label={t("Prikaz")} onClick={viewM.toggle}><Icon name={viewIcon} size={18} /></button>
            <Menu anchor={viewM.anchor} open={viewM.open} onClose={viewM.close} sheetTitle={t("Prikaz")} items={[
              { key: "list", label: t("Lista"), icon: <Icon name="list" size={17} />, checked: f.view === "list", onSelect: () => setView("list") },
              { key: "board", label: t("Tabla"), icon: <Icon name="board" size={17} />, checked: f.view === "board", onSelect: () => setView("board") },
              { key: "calendar", label: t("Kalendar"), icon: <Icon name="calendar" size={17} />, checked: f.view === "calendar", onSelect: () => setView("calendar") },
            ]} />
          </>
        ) : (
          <>
            <button type="button" className={"btn pill toggle" + (f.assignee === "me" ? " active" : "")} onClick={() => setParams({ assignee: f.assignee === "me" ? null : "me" })}>{f.assignee === "me" && <Icon name="check" size={14} stroke={2.6} />}{t("Samo moji")}</button>
            <button type="button" className={"btn pill" + (f.assignee && f.assignee !== "me" ? " active" : "")} onClick={assignee.toggle}>{t("Izvršilac")}: <b>{f.assignee === "me" ? t("Svi") : who(f.assignee) ?? t("Svi")}</b><Icon name="chevDown" size={14} /></button>
            <button type="button" className={"btn pill" + (f.mentioned ? " active" : "")} onClick={mentioned.toggle}>{t("Označen")}: <b>{who(f.mentioned) ?? t("Svi")}</b><Icon name="chevDown" size={14} /></button>
            <button type="button" className={"btn pill" + (f.priority ? " active" : "")} onClick={prio.toggle}>{t("Prioritet")}: <b>{f.priority ? t(PRIORITY_LABEL[Number(f.priority) as Priority]) : t("Svi")}</b><Icon name="chevDown" size={14} /></button>
            <button type="button" className={"btn pill" + (f.tag ? " active" : "")} onClick={tag.toggle}>{t("Tag")}: <b>{f.tag ? f.tag === "none" ? t("Bez taga") : tags.find((x) => x.id === f.tag)?.name : t("Svi")}</b><Icon name="chevDown" size={14} /></button>
            {anyFilter && <button type="button" className="btn link" onClick={() => { setQ(""); setParams({ assignee: null, mentioned: null, priority: null, tag: null, q: null }); }}>{t("Poništi")}</button>}
            <span className="grow" />
            {f.view !== "calendar" && <button type="button" className="btn pill" onClick={sort.toggle}><Icon name="chevsUD" size={14} />{t(SORTS.find((s) => s[0] === f.sort)![1])}</button>}
            <div className="viewseg">
              {([["board", "Tabla"], ["list", "Lista"], ["calendar", "Kalendar"]] as [View, string][]).map(([v, l]) => (
                <button key={v} type="button" className={f.view === v ? "on" : ""} title={t(l)} aria-label={t(l)} onClick={() => setView(v)}><Icon name={v === "board" ? "board" : v === "list" ? "list" : "calendar"} size={16} /></button>
              ))}
            </div>
          </>
        )}
      </div>
      <Menu anchor={assignee.anchor} open={assignee.open} onClose={assignee.close} sheetTitle={t("Izvršilac")} width={240} items={memberItems("assignee", f.assignee === "me" && !mobile ? null : f.assignee)} />
      <Menu anchor={mentioned.anchor} open={mentioned.open} onClose={mentioned.close} sheetTitle={t("Označen")} width={240} items={memberItems("mentioned", f.mentioned)} />
      <Menu anchor={prio.anchor} open={prio.open} onClose={prio.close} sheetTitle={t("Prioritet")} width={220} items={prioItems} />
      <Menu anchor={tag.anchor} open={tag.open} onClose={tag.close} sheetTitle={t("Tag")} width={220} items={tagItems} />
      <Menu anchor={sort.anchor} open={sort.open} onClose={sort.close} sheetTitle={t("Sortiraj")} width={220} align="end"
        items={SORTS.map(([k, l]) => ({ key: k, label: t(l), checked: f.sort === k, onSelect: () => setParams({ sort: k === "manual" ? null : k }) }))} />
    </div>
  );
}

// ---------- kartica / red ----------
function useMeta(x: Task) {
  return useStore((s) => ({
    team: s.teams.find((tm) => tm.id === x.teamId),
    assignee: s.members.find((m) => m.id === x.assigneeId) ?? null,
    comments: s.comments.filter((c) => c.taskId === x.id).length,
    tags: s.tags.filter((tg) => x.tagIds.includes(tg.id)),
  }));
}
const open = (x: Task) => navigate("/tasks/" + x.id);

function Card({ x, dragging, onDragStart }: { x: Task; dragging?: boolean; onDragStart?: (e: React.DragEvent) => void }) {
  const m = useMeta(x);
  return (
    <a href={"/tasks/" + x.id} className={"card-task" + (dragging ? " dragging" : "")} draggable={!!onDragStart} onDragStart={onDragStart}
      onClick={(e) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); open(x); }}>
      <div className="ct-top">
        <StatusIcon status={x.status} />
        <span className="ct-title">{x.title}</span>
        <Avatar m={m.assignee} size={20} />
      </div>
      {(x.due || m.tags.length > 0) && (
        <div className="ct-mid">
          {x.due && <DueBadge due={x.due} closed={isClosed(x.status)} />}
          {m.tags.map((tg) => <TagChip key={tg.id} tag={tg} />)}
        </div>
      )}
      <div className="ct-meta">
        <PriorityIcon p={x.priority} />
        <span className="ct-key">{m.team?.key}-{x.number}</span>
        <span className="ct-team"><Icon name="users" size={13} />{m.team?.name}</span>
        <span className="grow" />
        {m.comments > 0 && <span className="ct-com"><Icon name="comment" size={13} />{m.comments}</span>}
      </div>
    </a>
  );
}

function Row({ x }: { x: Task }) {
  const m = useMeta(x);
  const mobile = useIsMobile();
  if (mobile) {
    return (
      <a href={"/tasks/" + x.id} className="row-task m" onClick={(e) => { e.preventDefault(); open(x); }}>
        <StatusIcon status={x.status} size={17} />
        <span className="rt-main">
          <span className="rt-title">{x.title}</span>
          {(x.due || m.tags.length > 0) && <span className="rt-sub">{x.due && <DueBadge due={x.due} closed={isClosed(x.status)} />}{m.tags.map((tg) => <TagChip key={tg.id} tag={tg} />)}</span>}
        </span>
        <Avatar m={m.assignee} size={24} />
      </a>
    );
  }
  return (
    <a href={"/tasks/" + x.id} className="row-task" onClick={(e) => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); open(x); }}>
      <PriorityIcon p={x.priority} />
      <span className="rt-key">{m.team?.key}-{x.number}</span>
      <StatusIcon status={x.status} />
      <span className="rt-title">{x.title}</span>
      <span className="grow" />
      {m.tags.map((tg) => <TagChip key={tg.id} tag={tg} />)}
      {m.comments > 0 && <span className="ct-com"><Icon name="comment" size={13} />{m.comments}</span>}
      <span className="ct-team"><Icon name="users" size={13} />{m.team?.name}</span>
      {x.due && <DueBadge due={x.due} closed={isClosed(x.status)} />}
      <Avatar m={m.assignee} size={22} />
    </a>
  );
}

// ---------- tabla ----------
function Board({ byStatus, f }: { byStatus: Record<Status, Task[]>; f: F }) {
  const mobile = useIsMobile();
  const [drag, setDrag] = useState<{ id: string; over: Status | null; index: number } | null>(null);
  const full = STATUSES.filter((s) => byStatus[s].length > 0 || (drag && drag.over === s));
  const empty = STATUSES.filter((s) => !full.includes(s));
  const onDrop = (status: Status) => {
    if (!drag) return;
    const list = byStatus[status].filter((x) => x.id !== drag.id);
    const i = Math.min(drag.index, list.length);
    const before = list[i - 1]?.order, after = list[i]?.order;
    const order = before === undefined && after === undefined ? 0 : before === undefined ? after! - 1 : after === undefined ? before + 1 : (before + after) / 2;
    const task = getState().tasks.find((x) => x.id === drag.id);
    setDrag(null);
    if (!task) return;
    const patch: Partial<Task> = {};
    if (task.status !== status) patch.status = status;
    if (f.sort === "manual") patch.order = order;
    if (Object.keys(patch).length) void updateTask(task.id, patch);
  };
  const overIndex = (e: React.DragEvent, col: HTMLElement) => {
    const cards = [...col.querySelectorAll<HTMLElement>(".card-task:not(.dragging)")];
    const y = e.clientY;
    let i = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
    if (i < 0) i = cards.length;
    return i;
  };
  const colProps = (s: Status) => ({
    onDragOver: (e: React.DragEvent<HTMLElement>) => { if (!drag) return; e.preventDefault(); const index = overIndex(e, e.currentTarget); if (drag.over !== s || drag.index !== index) setDrag({ ...drag, over: s, index }); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); onDrop(s); },
  });
  return (
    <div className="board" onDragEnd={() => setDrag(null)}>
      {full.map((s) => {
        const list = byStatus[s];
        return (
          <section key={s} className={"col" + (drag?.over === s ? " over" : "")} {...colProps(s)}>
            <header className="col-head">
              <StatusIcon status={s} /><b>{t(STATUS_LABEL[s])}</b><span className="cnt-plain">{list.length}</span>
              <button type="button" className="iconbtn round sm" aria-label={t("Nov zadatak")} onClick={() => openNewTask({ status: s, teamId: f.team ?? undefined })}><Icon name="plus" size={14} /></button>
            </header>
            <div className="col-body">
              {list.map((x, i) => (
                <div key={x.id}>
                  {drag?.over === s && drag.index === i && drag.id !== x.id && <div className="drop-line" />}
                  <Card x={x} dragging={drag?.id === x.id} onDragStart={mobile ? undefined : (e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", x.id); setDrag({ id: x.id, over: s, index: i }); }} />
                </div>
              ))}
              {drag?.over === s && drag.index >= list.length && <div className="drop-line" />}
            </div>
          </section>
        );
      })}
      {empty.length > 0 && (
        <aside className="empty-cols">
          <div className="empty-cols-title">{t("Prazne kolone")}</div>
          {empty.map((s) => (
            <div key={s} className={"empty-col" + (drag?.over === s ? " over" : "")} {...colProps(s)}>
              <StatusIcon status={s} /><b>{t(STATUS_LABEL[s])}</b>
              <button type="button" className="iconbtn round sm" aria-label={t("Nov zadatak")} onClick={() => openNewTask({ status: s, teamId: f.team ?? undefined })}><Icon name="plus" size={14} /></button>
            </div>
          ))}
        </aside>
      )}
    </div>
  );
}

// ---------- lista ----------
function ListView({ byStatus, f }: { byStatus: Record<Status, Task[]>; f: F }) {
  const groups = STATUSES.filter((s) => byStatus[s].length > 0);
  if (!groups.length) return <div className="card empty"><Icon name="board" size={22} /><span>{t("Nema zadataka")}</span></div>;
  return (
    <div className="list card">
      {groups.map((s) => (
        <section key={s} className="lgroup">
          <header className="lgroup-head">
            <StatusIcon status={s} /><b>{t(STATUS_LABEL[s])}</b><span className="cnt-plain">{byStatus[s].length}</span><span className="grow" />
            <button type="button" className="iconbtn round sm" aria-label={t("Nov zadatak")} onClick={() => openNewTask({ status: s, teamId: f.team ?? undefined })}><Icon name="plus" size={14} /></button>
          </header>
          {byStatus[s].map((x) => <Row key={x.id} x={x} />)}
        </section>
      ))}
    </div>
  );
}

// ---------- kalendar ----------
function CalendarView({ tasks, f }: { tasks: Task[]; f: F }) {
  const mobile = useIsMobile();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState(today());
  const [dragId, setDragId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<string | null>(null);
  const late = useMenu();
  const members = useStore((s) => s.members);
  const td = today();
  const lateTasks = tasks.filter((x) => x.due && x.due < td && !isClosed(x.status)).sort((a, b) => a.due!.localeCompare(b.due!));
  const noDue = tasks.filter((x) => !x.due).length;
  const byDay = useMemo(() => { const m = new Map<string, Task[]>(); for (const x of tasks) if (x.due) m.set(x.due, [...(m.get(x.due) ?? []), x]); return m; }, [tasks]);
  const first = new Date(ym.y, ym.m, 1);
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const weeks = Math.ceil((((first.getDay() + 6) % 7) + new Date(ym.y, ym.m + 1, 0).getDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => ymd(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
  const shift = (n: number) => setYm(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const noDueText = noDue ? t(plural(noDue, "{n} zadatak bez roka nije prikazan", "{n} zadatka bez roka nisu prikazana", "{n} zadataka bez roka nije prikazano"), { n: noDue }) : "";
  const lateBtn = lateTasks.length > 0 && (
    <>
      <button type="button" className="btn pill" onClick={late.toggle}>{t("Kasni")}<span className="cnt red">{lateTasks.length}</span><Icon name="chevDown" size={14} /></button>
      <Menu anchor={late.anchor} open={late.open} onClose={late.close} sheetTitle={t("Kasni zadaci")} width={340}
        items={lateTasks.map((x) => ({ key: x.id, label: <span className="late-item"><span>{x.title}</span><small>{relDay(x.due!)}</small></span>, icon: <StatusIcon status={x.status} />, onSelect: () => open(x) }))} />
    </>
  );

  if (mobile) {
    const list = sortTasks(byDay.get(sel) ?? [], "priority");
    return (
      <div className="mcal">
        <div className="cal-head">
          <h2>{monthTitle(ym.y, ym.m)}</h2>
          <div className="pairbtn"><button type="button" onClick={() => shift(-1)} aria-label="<"><Icon name="chevLeft" size={18} /></button><button type="button" onClick={() => shift(1)} aria-label=">"><Icon name="chevRight" size={18} /></button></div>
        </div>
        <div className="cal-sub">{lateBtn}<span>{noDueText}</span></div>
        <div className="card mcal-grid">
          <MiniCalendarMonth key={`${ym.y}-${ym.m}`} ym={ym} sel={sel} onPick={setSel} byDay={byDay} />
        </div>
        <div className="card list">
          <header className="lgroup-head"><Icon name="calendar" size={15} /><b>{relDay(sel)}</b><span className="cnt-plain">{list.length}</span><span className="grow" />
            <button type="button" className="iconbtn round sm" aria-label={t("Nov zadatak")} onClick={() => openNewTask({ due: sel, teamId: f.team ?? undefined })}><Icon name="plus" size={14} /></button>
          </header>
          {list.length ? list.map((x) => <Row key={x.id} x={x} />) : <div className="empty sm">{t("Nema zadataka")}</div>}
        </div>
      </div>
    );
  }
  return (
    <div className="cal">
      <div className="cal-head">
        <h2>{monthTitle(ym.y, ym.m)}</h2>
        <span className="grow" />
        <button type="button" className="btn pill" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() })}>{t("Danas")}</button>
        <div className="pairbtn"><button type="button" onClick={() => shift(-1)} aria-label="<"><Icon name="chevLeft" size={16} /></button><button type="button" onClick={() => shift(1)} aria-label=">"><Icon name="chevRight" size={16} /></button></div>
      </div>
      <div className="cal-sub">{lateBtn}<span>{noDueText}</span></div>
      <div className="cal-grid" onDragEnd={() => { setDragId(null); setOverDay(null); }}>
        {["Pon", "Uto", "Sre", "Čet", "Pet", "Sub", "Ned"].map((d) => <div key={d} className="cal-dow">{t(d)}</div>)}
        {days.map((d) => {
          const date = parseYmd(d);
          const out = date.getMonth() !== ym.m;
          const items = sortTasks(byDay.get(d) ?? [], "priority");
          const weekend = date.getDay() === 0 || date.getDay() === 6;
          return (
            <div key={d} className={"cal-day" + (out ? " out" : "") + (weekend ? " wk" : "") + (d === td ? " today" : "") + (overDay === d ? " over" : "")}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverDay(d); } }}
              onDrop={(e) => { e.preventDefault(); if (dragId) void updateTask(dragId, { due: d }); setDragId(null); setOverDay(null); }}>
              <div className="cal-num">
                <span>{date.getDate() === 1 ? new Intl.DateTimeFormat(undefined, { day: "numeric" }).format(date) + ". " + monthTitle(date.getFullYear(), date.getMonth()).slice(0, 3).toLowerCase() : date.getDate()}</span>
                <button type="button" className="iconbtn round xs cal-add" aria-label={t("Nov zadatak")} onClick={() => openNewTask({ due: d, teamId: f.team ?? undefined })}><Icon name="plus" size={12} /></button>
              </div>
              {items.map((x) => {
                const lateX = d < td && !isClosed(x.status);
                return (
                  <a key={x.id} href={"/tasks/" + x.id} draggable className={"cal-chip" + (lateX ? " late" : "") + (isClosed(x.status) ? " closed" : "")}
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", x.id); setDragId(x.id); }}
                    onClick={(e) => { e.preventDefault(); open(x); }}>
                    {lateX ? <Icon name="alert" size={13} /> : <StatusIcon status={x.status} size={13} />}
                    <span>{x.title}</span>
                    <Avatar m={members.find((m) => m.id === x.assigneeId)} size={17} />
                  </a>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MiniCalendarMonth({ ym, sel, onPick, byDay }: { ym: { y: number; m: number }; sel: string; onPick: (d: string) => void; byDay: Map<string, Task[]> }) {
  // MiniCalendar drži sopstveni mesec; ključ (key) ga resetuje kad se promeni mesec gore
  const td = today();
  return <MiniCalendar value={ymd(new Date(ym.y, ym.m, Math.min(28, Number(sel.slice(8)))))} onPick={onPick}
    dots={(d) => { const l = byDay.get(d) ?? []; return { n: l.length, late: d < td && l.some((x) => !isClosed(x.status)) }; }} selected={sel} hideHead />;
}
