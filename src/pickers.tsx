import { useState, type ReactNode } from "react";
import { createTag, useStore, type Priority, type Status } from "./store";
import { locale, t } from "./i18n";
import { addDays, shortDate, today, relDay, dueTone, parseYmd, ymd, monthTitle } from "./dates";
import { Avatar, Icon, Menu, Popover, PRIORITIES, PRIORITY_LABEL, PriorityIcon, STATUSES, STATUS_LABEL, StatusIcon, TagChip, useMenu } from "./ui";

/** chip = dugme sa tekstom (modal), row = red u panelu Svojstva, icon = samo ikonica (čipovi na telefonu) */
type Variant = "chip" | "row" | "icon";
function Trigger({ variant, onClick, children, muted, className, label }: { variant: Variant; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; children: ReactNode; muted?: boolean; className?: string; label?: string }) {
  const cls = variant === "row" ? "proprow" : variant === "icon" ? "chip chip-icon" : "chip";
  return <button type="button" aria-label={label} title={label} className={cls + (muted ? " muted" : "") + " " + (className ?? "")} onClick={onClick}>{children}</button>;
}

export function StatusPicker({ value, onChange, variant = "chip" }: { value: Status; onChange: (s: Status) => void; variant?: Variant }) {
  const m = useMenu();
  return (
    <>
      <Trigger variant={variant === "icon" ? "chip" : variant} onClick={m.toggle}><StatusIcon status={value} />{t(STATUS_LABEL[value])}</Trigger>
      <Menu anchor={m.anchor} open={m.open} onClose={m.close} title={t("Promeni status")} sheetTitle="Status" numbered width={230}
        items={STATUSES.map((s) => ({ key: s, label: t(STATUS_LABEL[s]), icon: <StatusIcon status={s} />, checked: s === value, onSelect: () => onChange(s) }))} />
    </>
  );
}

export function PriorityPicker({ value, onChange, variant = "chip" }: { value: Priority; onChange: (p: Priority) => void; variant?: Variant }) {
  const m = useMenu();
  return (
    <>
      <Trigger variant={variant} onClick={m.toggle} muted={value === 0 && variant !== "row"} label={t(PRIORITY_LABEL[value])}>
        <PriorityIcon p={value} />
        {variant !== "icon" && (value === 0 && variant === "chip" ? t("Prioritet") : t(PRIORITY_LABEL[value]))}
      </Trigger>
      <Menu anchor={m.anchor} open={m.open} onClose={m.close} title={t("Promeni prioritet")} sheetTitle={t("Prioritet")} numbered width={230}
        items={PRIORITIES.map((p) => ({ key: String(p), label: t(PRIORITY_LABEL[p]), icon: <PriorityIcon p={p} />, checked: p === value, onSelect: () => onChange(p) }))} />
    </>
  );
}

export function AssigneePicker({ value, onChange, variant = "chip" }: { value: string | null; onChange: (id: string | null) => void; variant?: Variant }) {
  const members = useStore((s) => s.members);
  const m = useMenu();
  const [q, setQ] = useState("");
  const cur = members.find((x) => x.id === value) ?? null;
  const shown = members.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <Trigger variant={variant} onClick={m.toggle} muted={!cur && variant !== "row"} label={cur?.name ?? t("Izvršilac")}>
        {cur ? <Avatar m={cur} size={variant === "icon" ? 22 : 18} /> : <Icon name="userCircle" size={16} />}
        {variant !== "icon" && (cur ? cur.name : t("Izvršilac"))}
      </Trigger>
      <Menu anchor={m.anchor} open={m.open} onClose={() => { m.close(); setQ(""); }} sheetTitle={t("Izvršilac")} numbered={!q} width={250}
        header={<div className="pop-search"><Icon name="search" size={15} /><input autoFocus={!matchMedia("(pointer: coarse)").matches} placeholder={t("Dodeli") + "..."} value={q} onChange={(e) => setQ(e.target.value)} /></div>}
        items={[
          ...(q ? [] : [{ key: "none", label: t("Bez izvršioca"), icon: <Icon name="userCircle" size={18} />, checked: !value, onSelect: () => onChange(null) }]),
          ...shown.map((x) => ({ key: x.id, label: x.name, icon: <Avatar m={x} size={20} />, checked: x.id === value, onSelect: () => onChange(x.id) })),
        ]} />
    </>
  );
}

export function TeamPicker({ value, onChange, variant = "chip" }: { value: string; onChange: (id: string) => void; variant?: Variant }) {
  const teams = useStore((s) => s.teams);
  const m = useMenu();
  const cur = teams.find((x) => x.id === value);
  return (
    <>
      <Trigger variant={variant === "icon" ? "chip" : variant} onClick={m.toggle}><Icon name="users" size={15} />{cur?.name}</Trigger>
      <Menu anchor={m.anchor} open={m.open} onClose={m.close} title={t("Tim")} width={220}
        items={teams.map((x) => ({ key: x.id, label: x.name, hint: x.key, checked: x.id === value, onSelect: () => onChange(x.id) }))} />
    </>
  );
}

const weekday = (s: string) => new Intl.DateTimeFormat(locale(), { weekday: "short" }).format(parseYmd(s)).replace(".", "");
function endOfWeek() {
  // petak ove nedelje; ako je već petak ili vikend, sledeći petak
  const d = parseYmd(today()); const dow = d.getDay();
  const add = dow <= 4 ? 5 - dow : 12 - dow;
  return addDays(today(), dow === 5 ? 7 : add);
}
export function DuePicker({ value, onChange, variant = "chip", closed = false }: { value: string | null; onChange: (d: string | null) => void; variant?: Variant; closed?: boolean }) {
  const m = useMenu();
  const [cal, setCal] = useState(false);
  const tone = value ? dueTone(value, closed) : "normal";
  const close = () => { m.close(); setCal(false); };
  const opts: [string, string][] = [["Danas", today()], ["Sutra", addDays(today(), 1)], ["Kraj nedelje", endOfWeek()], ["Za nedelju dana", addDays(today(), 7)]];
  return (
    <>
      <Trigger variant={variant === "icon" ? "chip" : variant} onClick={m.toggle} muted={!value && variant !== "row"} className={value ? "tone-" + tone : ""}>
        <Icon name={tone === "late" && variant !== "icon" ? "alert" : "calendar"} size={15} />
        {value ? (tone === "late" && variant !== "icon" ? `${t("Kasni")} · ${relDay(value)}` : variant === "icon" ? shortDate(value) : relDay(value)) : variant === "row" ? t("Dodaj rok") : t("Rok")}
      </Trigger>
      <Popover anchor={m.anchor} open={m.open} onClose={close} width={280} title={t("Rok")} desktopTitle={false}>
        {cal ? (
          <MiniCalendar value={value} onPick={(d) => { onChange(d); close(); }} />
        ) : (
          <div className="menu">
            {opts.map(([l, d]) => (
              <button key={l} type="button" className="menu-item" onClick={() => { onChange(d); close(); }}>
                <span className="menu-ic"><Icon name="calendar" size={16} /></span>
                <span className="menu-label">{t(l)} <span className="menu-sub">{weekday(d)} {shortDate(d)}</span></span>
                <span className="menu-check">{value === d && <Icon name="check" size={15} />}</span>
              </button>
            ))}
            <button type="button" className="menu-item" onClick={() => setCal(true)}>
              <span className="menu-ic"><Icon name="calendar" size={16} /></span><span className="menu-label">{t("Izaberi datum...")}</span>
            </button>
            {value && <button type="button" className="menu-item danger" onClick={() => { onChange(null); close(); }}><span className="menu-ic"><Icon name="x" size={16} /></span><span className="menu-label">{t("Ukloni rok")}</span></button>}
          </div>
        )}
      </Popover>
    </>
  );
}

export function MiniCalendar({ value, onPick, dots, selected, hideHead }: { value: string | null; onPick: (d: string) => void; dots?: (d: string) => { n: number; late: boolean }; selected?: string; hideHead?: boolean }) {
  const base = value ? parseYmd(value) : new Date();
  const [ym, setYm] = useState({ y: base.getFullYear(), m: base.getMonth() });
  const first = new Date(ym.y, ym.m, 1);
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const weeks = dots ? Math.ceil((((first.getDay() + 6) % 7) + new Date(ym.y, ym.m + 1, 0).getDate()) / 7) : 6;
  const days = Array.from({ length: weeks * 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const td = today();
  return (
    <div className={"minical" + (dots ? " big" : "")}>
      {!hideHead && <div className="minical-head">
        <button type="button" className="iconbtn sm" onClick={() => setYm(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))} aria-label="<"><Icon name="chevLeft" size={15} /></button>
        <span>{monthTitle(ym.y, ym.m)}</span>
        <button type="button" className="iconbtn sm" onClick={() => setYm(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))} aria-label=">"><Icon name="chevRight" size={15} /></button>
      </div>}
      <div className="minical-grid">
        {["Pon", "Uto", "Sre", "Čet", "Pet", "Sub", "Ned"].map((d) => <span key={d} className="minical-dow">{dots ? t(d).toLowerCase() : t(d).slice(0, 2)}</span>)}
        {days.map((d) => {
          const s = ymd(d);
          const info = dots?.(s);
          return (
            <button key={s} type="button" onClick={() => onPick(s)} title={shortDate(s)}
              className={"minical-day" + (d.getMonth() !== ym.m ? " out" : "") + (s === td ? " today" : "") + (s === (selected ?? value) ? " sel" : "")}>
              {d.getDate()}
              {info && info.n > 0 && <span className={"dots" + (info.late ? " late" : "")}>{Array.from({ length: Math.min(3, info.n) }, (_, i) => <i key={i} />)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const TAG_COLORS = ["#3b82f6", "#8b5cf6", "#ec4899", "#ef4444", "#f59e0b", "#10b981", "#06b6d4", "#64748b"];
export function TagPicker({ value, onChange, variant = "chip" }: { value: string[]; onChange: (ids: string[]) => void; variant?: Variant }) {
  const tags = useStore((s) => s.tags);
  const m = useMenu();
  const [q, setQ] = useState("");
  const chosen = tags.filter((x) => value.includes(x.id));
  const shown = tags.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
  const exact = tags.some((x) => x.name.toLowerCase() === q.trim().toLowerCase());
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const add = async () => {
    const name = q.trim(); if (!name) return;
    const tag = await createTag(name, TAG_COLORS[tags.length % TAG_COLORS.length]);
    onChange([...value, tag.id]); setQ("");
  };
  return (
    <>
      {variant === "row" ? (
        <div className="proprow tagrow" role="button" tabIndex={0} onClick={m.toggle} onKeyDown={(e) => { if (e.key === "Enter") m.toggle(e); }}>
          <Icon name="tag" size={15} />
          {chosen.length ? <span className="tagwrap">{chosen.map((x) => <TagChip key={x.id} tag={x} />)}</span> : <span className="muted-text">{t("Dodaj tag")}</span>}
        </div>
      ) : (
        <Trigger variant="chip" onClick={m.toggle} muted={!chosen.length}>
          <Icon name="tag" size={15} />{chosen.length ? chosen.map((x) => x.name).join(", ") : t("Tagovi")}
        </Trigger>
      )}
      <Popover anchor={m.anchor} open={m.open} onClose={() => { m.close(); setQ(""); }} width={250} title={t("Tagovi")} desktopTitle={false}>
        <div className="pop-search"><Icon name="tag" size={15} />
          <input autoFocus={!matchMedia("(pointer: coarse)").matches} placeholder={t("Novi tag") + "..."} value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (shown.length === 1 && q) toggle(shown[0].id); else if (!exact) void add(); } }} />
        </div>
        <div className="menu">
          {shown.map((x) => (
            <button key={x.id} type="button" className="menu-item" onClick={() => toggle(x.id)}>
              <span className="menu-ic"><i className="dot" style={{ background: x.color }} /></span>
              <span className="menu-label">{x.name}</span>
              <span className="menu-check">{value.includes(x.id) && <Icon name="check" size={15} />}</span>
            </button>
          ))}
          {q.trim() && !exact && (
            <button type="button" className="menu-item" onClick={() => void add()}>
              <span className="menu-ic"><Icon name="plus" size={15} /></span><span className="menu-label">{t("Dodaj")} „{q.trim()}“</span>
            </button>
          )}
        </div>
      </Popover>
    </>
  );
}
