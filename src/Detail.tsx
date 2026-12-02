import { useEffect, useMemo, useRef, useState } from "react";
import { addComment, deleteComment, deleteTask, getState, markRead, taskKey, updateTask, useStore, type Attachment, type Comment, type Task, type TaskEvent } from "./store";
import { navigate } from "./router";
import { t, useLang } from "./i18n";
import { ago, longDate, shortDate } from "./dates";
import { Avatar, Icon, isClosed, Menu, PRIORITY_LABEL, PriorityIcon, STATUS_LABEL, StatusIcon, toast, useIsMobile, useMenu, type MenuItem } from "./ui";
import { AssigneePicker, DuePicker, PriorityPicker, StatusPicker, TagPicker, TeamPicker } from "./pickers";
import { AttachButton, Attachments, Composer, MentionTextarea, MicButton, RecordingBar, RichText, toMarkup, toPlain, useRecorder, useUploads } from "./rich";

function listNav(id: string) {
  try {
    const { ids, back } = JSON.parse(sessionStorage.getItem("pz:list") || "{}") as { ids?: string[]; back?: string };
    const i = ids?.indexOf(id) ?? -1;
    return { i, n: ids?.length ?? 0, prev: i > 0 ? ids![i - 1] : null, next: i >= 0 && i < ids!.length - 1 ? ids![i + 1] : null, back: back || "/tasks" };
  } catch { return { i: -1, n: 0, prev: null, next: null, back: "/tasks" }; }
}

export function TaskDetail({ id }: { id: string }) {
  useLang();
  const task = useStore((s) => s.tasks.find((x) => x.id === id));
  const teams = useStore((s) => s.teams);
  const mobile = useIsMobile();
  const nav = listNav(id);
  const more = useMenu();
  const [scrolled, setScrolled] = useState(false);
  const composer = useRef<{ focus: () => void }>(null);
  const composerBox = useRef<HTMLDivElement>(null);
  const [composerVisible, setComposerVisible] = useState(false);

  useEffect(() => { if (task) void markRead({ taskId: task.id }); }, [task?.id]); // eslint-disable-line
  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 120);
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  useEffect(() => {
    const el = composerBox.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setComposerVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(el); return () => io.disconnect();
  }, [task?.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea") || document.querySelector(".modal-wrap, .pop, .sheet-wrap")) return;
      if (e.key === "Escape") navigate(nav.back);
      if ((e.key === "k" || e.key === "ArrowUp") && nav.prev && !e.ctrlKey) { e.preventDefault(); navigate("/tasks/" + nav.prev, true); }
      if ((e.key === "j" || e.key === "ArrowDown") && nav.next && !e.ctrlKey) { e.preventDefault(); navigate("/tasks/" + nav.next, true); }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [nav.prev, nav.next, nav.back]);

  if (!task) {
    return <div className="page narrow"><div className="card empty"><Icon name="board" size={22} /><span>{t("Zadatak nije pronađen")}</span><button type="button" className="btn" onClick={() => navigate("/tasks")}>{t("Zadaci")}</button></div></div>;
  }
  const key = taskKey(task, teams);
  const copyLink = async () => { await navigator.clipboard.writeText(location.origin + "/tasks/" + task.id); toast(t("Link je kopiran")); };
  const moreItems: MenuItem[] = [
    { key: "link", label: t("Kopiraj link"), icon: <Icon name="link" size={15} />, onSelect: () => void copyLink() },
    { key: "num", label: t("Kopiraj broj"), icon: <Icon name="copy" size={15} />, onSelect: () => { void navigator.clipboard.writeText(key); toast(key); } },
    { divider: true },
    { key: "del", label: t("Obriši zadatak"), icon: <Icon name="trash" size={15} />, danger: true, onSelect: () => { if (confirm(t("Obrisati zadatak?"))) { void deleteTask(task.id); navigate(nav.back); } } },
  ];
  const set = (p: Partial<Task>) => void updateTask(task.id, p);

  return (
    <div className="page detail">
      <div className={"dt-bar" + (scrolled ? " scrolled" : "")}>
        <button type="button" className="iconbtn round lg" aria-label={t("Nazad")} onClick={() => navigate(nav.back)}><Icon name="chevLeft" size={18} /></button>
        {mobile ? (
          scrolled ? <div className="dt-bar-title"><small>{key}</small><b>{task.title}</b></div> : <button type="button" className="dt-crumb-m" onClick={() => navigate(nav.back)}>{t("Zadaci")}</button>
        ) : (
          <div className="dt-crumb"><button type="button" onClick={() => navigate(nav.back)}>{t("Zadaci")}</button><Icon name="chevRight" size={13} /><span className="muted-text">{key}</span><b>{task.title}</b></div>
        )}
        <span className="grow" />
        {!mobile && nav.i >= 0 && (
          <>
            <span className="dt-pos">{nav.i + 1} / {nav.n}</span>
            <button type="button" className="iconbtn round lg" disabled={!nav.prev} aria-label="↑" onClick={() => nav.prev && navigate("/tasks/" + nav.prev, true)}><Icon name="chevUp" size={17} /></button>
            <button type="button" className="iconbtn round lg" disabled={!nav.next} aria-label="↓" onClick={() => nav.next && navigate("/tasks/" + nav.next, true)}><Icon name="chevDown" size={17} /></button>
          </>
        )}
        <div className="pairbtn">
          <button type="button" aria-label={t("Kopiraj link")} onClick={() => void copyLink()}><Icon name="link" size={16} /></button>
          <button type="button" aria-label={t("Više")} onClick={more.toggle}><Icon name="more" size={18} /></button>
        </div>
        <Menu anchor={more.anchor} open={more.open} onClose={more.close} items={moreItems} width={210} align="end" />
      </div>

      <div className="dt-grid">
        <div className="dt-main">
          {mobile && <div className="dt-key">{key}</div>}
          <Title task={task} />
          {mobile && (
            <div className="dt-chips card">
              <StatusPicker value={task.status} onChange={(status) => set({ status })} />
              <PriorityPicker value={task.priority} onChange={(priority) => set({ priority })} variant="icon" />
              <AssigneePicker value={task.assigneeId} onChange={(assigneeId) => set({ assigneeId })} variant="icon" />
              <DuePicker value={task.due} onChange={(due) => set({ due })} variant="icon" closed={isClosed(task.status)} />
              <TeamPicker value={task.teamId} onChange={(teamId) => set({ teamId })} />
              <TagPicker value={task.tagIds} onChange={(tagIds) => set({ tagIds })} />
              {task.attachments.length > 0 && <span className="chip static"><Icon name="paperclip" size={15} />{task.attachments.length} {t(task.attachments.length === 1 ? "fajl" : "fajla")}</span>}
            </div>
          )}
          <Description task={task} />
          <Activity task={task} />
          <div ref={composerBox} className="dt-composer">
            <Composer composerRef={composer} placeholder={t("Napiši komentar...")} onSubmit={(text, att) => addComment(task.id, text, att)} />
          </div>
        </div>
        {!mobile && <Props task={task} />}
      </div>
      {mobile && !composerVisible && (
        <div className="dt-float">
          <button type="button" onClick={() => { composerBox.current?.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => composer.current?.focus(), 350); }}>
            <Icon name="commentLines" size={17} />{t("Napiši komentar")}
          </button>
        </div>
      )}
    </div>
  );
}

function Title({ task }: { task: Task }) {
  const [v, setV] = useState(task.title);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setV(task.title), [task.title, task.id]);
  useEffect(() => { const el = ref.current; if (!el) return; el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }, [v]);
  const save = () => { const s = v.trim(); if (s && s !== task.title) void updateTask(task.id, { title: s }); else setV(task.title); };
  return <textarea ref={ref} className="dt-title" rows={1} value={v} onChange={(e) => setV(e.target.value.replace(/\n/g, ""))} onBlur={save}
    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } if (e.key === "Escape") { setV(task.title); (e.target as HTMLTextAreaElement).blur(); } }} />;
}

function Description({ task }: { task: Task }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(toPlain(task.description));
  const [drag, setDrag] = useState(false);
  useEffect(() => { if (!edit) setV(toPlain(task.description)); }, [task.description, edit]);
  const up = useUploads();
  const addAtt = (a: Attachment[]) => { if (a.length) void updateTask(task.id, { attachments: [...getState().tasks.find((x) => x.id === task.id)!.attachments, ...a] }); };
  const addFiles = async (f: File[]) => addAtt(await up.send(f));
  const rec = useRecorder((a) => addAtt([a]));
  const save = () => {
    setEdit(false);
    const md = toMarkup(v.trim(), getState().members);
    if (md !== task.description) void updateTask(task.id, { description: md });
  };
  return (
    <div className={"dt-desc" + (drag ? " drag" : "")}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = [...e.dataTransfer.files]; if (f.length) void addFiles(f); }}>
      {edit ? (
        <MentionTextarea className="dt-desc-input" value={v} onChange={setV} autoFocus minRows={3} onBlur={save} onPasteFiles={(f) => void addFiles(f)}
          placeholder={t("Dodaj opis... @ za člana tima, slike i fajlove nalepi ili prevuci.")}
          onKeyDown={(e) => { if (e.key === "Escape") { setV(toPlain(task.description)); setEdit(false); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) (e.target as HTMLTextAreaElement).blur(); }} />
      ) : (
        <div className={"dt-desc-view" + (task.description ? "" : " empty")} role="button" tabIndex={0} onClick={(e) => { if (!(e.target as HTMLElement).closest("a, .mention")) setEdit(true); }} onKeyDown={(e) => { if (e.key === "Enter") setEdit(true); }}>
          {task.description ? <RichText text={task.description} /> : t("Dodaj opis... @ za člana tima, slike i fajlove nalepi ili prevuci.")}
        </div>
      )}
      <Attachments items={task.attachments} onRemove={(a) => void updateTask(task.id, { attachments: task.attachments.filter((x) => x.url !== a.url) })} />
      {up.pending > 0 && <div className="uploading">{t("Učitavanje...")}</div>}
      <div className="dt-desc-actions">
        {(rec.rec || rec.asking) ? <RecordingBar r={rec} /> : <><AttachButton onFiles={(f) => void addFiles(f)} /><MicButton r={rec} /></>}
      </div>
    </div>
  );
}

function Props({ task }: { task: Task }) {
  const creator = useStore((s) => s.members.find((m) => m.id === task.createdBy));
  const set = (p: Partial<Task>) => void updateTask(task.id, p);
  return (
    <aside className="dt-props card">
      <div className="dt-props-head"><span className="page-ic sm"><Icon name="props" size={17} /></span><b>{t("Svojstva")}</b></div>
      <StatusPicker variant="row" value={task.status} onChange={(status) => set({ status })} />
      <PriorityPicker variant="row" value={task.priority} onChange={(priority) => set({ priority })} />
      <AssigneePicker variant="row" value={task.assigneeId} onChange={(assigneeId) => set({ assigneeId })} />
      <DuePicker variant="row" value={task.due} onChange={(due) => set({ due })} closed={isClosed(task.status)} />
      <TeamPicker variant="row" value={task.teamId} onChange={(teamId) => set({ teamId })} />
      <TagPicker variant="row" value={task.tagIds} onChange={(tagIds) => set({ tagIds })} />
      <div className="dt-props-sep" />
      <div className="dt-created">
        <small>{t("Napravio")}</small>
        <div className="dt-creator"><Avatar m={creator} size={20} /><b>{creator?.name}</b></div>
        <small>{ago(task.createdAt)}{task.updatedAt !== task.createdAt && <> · {t("izmenjen")} {ago(task.updatedAt)}</>}</small>
      </div>
    </aside>
  );
}

// ---------- aktivnost ----------
type Item = { kind: "event"; at: string; e: TaskEvent } | { kind: "thread"; at: string; c: Comment; replies: Comment[] };
function Activity({ task }: { task: Task }) {
  const { events, comments } = useStore((s) => ({ events: s.events, comments: s.comments }));
  const items = useMemo(() => {
    const ev = events.filter((e) => e.taskId === task.id).map((e) => ({ kind: "event" as const, at: e.createdAt, e }));
    const mine = comments.filter((c) => c.taskId === task.id);
    const th = mine.filter((c) => !c.parentId).map((c) => ({ kind: "thread" as const, at: c.createdAt, c, replies: mine.filter((r) => r.parentId === c.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }));
    return ([...ev, ...th] as Item[]).sort((a, b) => a.at.localeCompare(b.at));
  }, [events, comments, task.id]);
  return (
    <section className="activity">
      <h2 className="act-title"><span className="page-ic sm"><Icon name="commentLines" size={17} /></span>{t("Aktivnost")}</h2>
      {items.map((it) => it.kind === "event" ? <EventLine key={it.e.id} e={it.e} /> : <Thread key={it.c.id} c={it.c} replies={it.replies} task={task} />)}
    </section>
  );
}

function EventLine({ e }: { e: TaskEvent }) {
  const { actor, members, teams } = useStore((s) => ({ actor: s.members.find((m) => m.id === e.actorId), members: s.members, teams: s.teams }));
  let icon = <Avatar m={actor} size={20} />;
  let text: React.ReactNode = t("napravljen zadatak");
  switch (e.type) {
    case "status": icon = <span className="ev-ic"><StatusIcon status={e.value as Task["status"]} /></span>; text = <>{t("status")}: {t(STATUS_LABEL[e.value as Task["status"]])}</>; break;
    case "priority": icon = <span className="ev-ic"><PriorityIcon p={e.value as Task["priority"]} /></span>; text = <>{t("prioritet")}: {t(PRIORITY_LABEL[e.value as Task["priority"]])}</>; break;
    case "assignee": { const m = members.find((x) => x.id === e.value); icon = <span className="ev-ic"><Avatar m={m} size={16} /></span>; text = <>{t("izvršilac")}: {m?.name ?? t("uklonjen")}</>; break; }
    case "due": icon = <span className="ev-ic"><Icon name="calendar" size={15} /></span>; text = <>{t("rok")}: {e.value ? shortDate(e.value as string) : t("uklonjen")}</>; break;
    case "team": icon = <span className="ev-ic"><Icon name="users" size={15} /></span>; text = <>{t("tim")}: {teams.find((x) => x.id === e.value)?.name}</>; break;
  }
  return (
    <div className="ev">
      {icon}
      <span><b>{actor?.name}</b> · {text}{e.via === "claude" && <> · {t("preko Claude")}</>} · <span title={longDate(e.createdAt)}>{ago(e.createdAt)}</span></span>
    </div>
  );
}

function Thread({ c, replies, task }: { c: Comment; replies: Comment[]; task: Task }) {
  return (
    <div className="thread card">
      <CommentView c={c} />
      {replies.map((r) => <CommentView key={r.id} c={r} />)}
      <div className="thread-reply">
        <Composer compact placeholder={t("Napiši odgovor...")} onSubmit={(text, att) => addComment(task.id, text, att, c.id)} />
      </div>
    </div>
  );
}

function CommentView({ c }: { c: Comment }) {
  const { author, meId } = useStore((s) => ({ author: s.members.find((m) => m.id === c.authorId), meId: s.meId }));
  const m = useMenu();
  return (
    <div className="cmt">
      <div className="cmt-head">
        <Avatar m={author} size={20} /><b>{author?.name}</b><small title={longDate(c.createdAt)}>{ago(c.createdAt)}</small>
        <span className="grow" />
        <button type="button" className="iconbtn round sm cmt-more" aria-label={t("Više")} onClick={m.toggle}><Icon name="more" size={15} /></button>
        <Menu anchor={m.anchor} open={m.open} onClose={m.close} align="end" width={200} items={[
          { key: "copy", label: t("Kopiraj"), icon: <Icon name="copy" size={15} />, onSelect: () => { void navigator.clipboard.writeText(toPlain(c.text)); toast(t("Kopirano")); } },
          ...(c.authorId === meId ? [{ key: "del", label: t("Obriši"), icon: <Icon name="trash" size={15} />, danger: true, onSelect: () => void deleteComment(c.id) }] : []),
        ]} />
      </div>
      {c.text && <RichText text={c.text} />}
      <Attachments items={c.attachments} />
    </div>
  );
}
