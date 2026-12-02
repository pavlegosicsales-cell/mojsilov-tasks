import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Member, Priority, Status, Tag } from "./store";
import { t } from "./i18n";
import { dueTone, relDay, shortDate } from "./dates";

// ---------- ikonice (lucide stil, 24 viewBox) ----------
const P: Record<string, ReactNode> = {
  board: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 7v7M12 7v4M16 7v9" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M20 6 9 17l-5-5" />,
  chevDown: <path d="m6 9 6 6 6-6" />, chevUp: <path d="m18 15-6-6-6 6" />, chevLeft: <path d="m15 18-6-6 6-6" />, chevRight: <path d="m9 18 6-6-6-6" />,
  chevsUD: <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  userCircle: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="10" r="3" /><path d="M7 20.7a6 6 0 0 1 10 0" /></>,
  comment: <><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /></>,
  commentLines: <><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /><path d="M8 10h8M8 14h5" /></>,
  paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  arrowUp: <path d="M12 19V5M5 12l7-7 7 7" />,
  more: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>,
  micVocal: <><path d="m11 7.6-6 8.2a1 1 0 0 0 .1 1.3l.8.8a1 1 0 0 0 1.3.1L15.1 12" /><path d="M16.5 21.2c-1-.7-2.1-1.2-3.5-1.2-2.1 0-3.9 2.4-6 2-2.1-.4-2.8-3.4-1.5-4.5" /><circle cx="16" cy="7" r="5" /></>,
  download: <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />,
  mic: <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4" /></>,
  play: <path d="M7 4v16l13-8z" fill="currentColor" />,
  pause: <><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" /><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />,
  trash: <path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />,
  tag: <><path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z" /><circle cx="7.5" cy="7.5" r="1" fill="currentColor" /></>,
  props: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7 8h.01M11 8h6M7 12h.01M11 12h6M7 16h.01M11 16h6" /></>,
  alert: <><path d="m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4M12 17h.01" /></>,
  file: <><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z" /><path d="M14 2v6h6" /></>,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  globe: <><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></>,
  filter: <path d="M22 3H2l8 9.46V19l4 2v-8.54z" />,
  home: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></>,
};
export function Icon({ name, size = 16, className, stroke = 2 }: { name: keyof typeof P | string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg className={"ic " + (className ?? "")} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

// ---------- status ----------
export const STATUSES: Status[] = ["backlog", "todo", "in_progress", "review", "done", "canceled"];
export const STATUS_LABEL: Record<Status, string> = { backlog: "Za kasnije", todo: "Za uraditi", in_progress: "U toku", review: "Na proveri", done: "Završeno", canceled: "Otkazano" };
export const isClosed = (s: Status) => s === "done" || s === "canceled";

export function StatusIcon({ status, size = 15 }: { status: Status; size?: number }) {
  const c = 7;
  const common = { width: size, height: size, viewBox: "0 0 16 16", "aria-hidden": true as const, className: "st st-" + status };
  switch (status) {
    case "backlog": return <svg {...common}><circle cx="8" cy="8" r={c} fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.2 2" /></svg>;
    case "todo": return <svg {...common}><circle cx="8" cy="8" r={c} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>;
    case "in_progress": return <svg {...common}><circle cx="8" cy="8" r={c} fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 3.5a4.5 4.5 0 0 1 0 9z" fill="currentColor" /></svg>;
    case "review": return <svg {...common}><circle cx="8" cy="8" r={c} fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M8 3.5a4.5 4.5 0 1 1-4.5 4.5H8z" fill="currentColor" /></svg>;
    case "done": return <svg {...common}><circle cx="8" cy="8" r="8" fill="currentColor" /><path d="m4.8 8.2 2.2 2.2 4.2-4.6" fill="none" stroke="var(--bg)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
    case "canceled": return <svg {...common}><circle cx="8" cy="8" r="8" fill="currentColor" /><path d="m5.5 5.5 5 5m0-5-5 5" stroke="var(--bg)" strokeWidth="1.7" strokeLinecap="round" /></svg>;
  }
}

// ---------- prioritet ----------
export const PRIORITIES: Priority[] = [0, 1, 2, 3, 4];
export const PRIORITY_LABEL: Record<Priority, string> = { 0: "Bez prioriteta", 1: "Hitno", 2: "Visok", 3: "Srednji", 4: "Nizak" };
export function PriorityIcon({ p, size = 15 }: { p: Priority; size?: number }) {
  if (p === 0) return <svg width={size} height={size} viewBox="0 0 16 16" className="pr pr-0" aria-hidden="true"><circle cx="3" cy="8" r="1.2" fill="currentColor" /><circle cx="8" cy="8" r="1.2" fill="currentColor" /><circle cx="13" cy="8" r="1.2" fill="currentColor" /></svg>;
  if (p === 1) return <svg width={size} height={size} viewBox="0 0 16 16" className="pr pr-1" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="3.5" fill="currentColor" /><path d="M8 4.2v4.6" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><circle cx="8" cy="11.6" r="1.1" fill="#fff" /></svg>;
  const on = p === 2 ? 3 : p === 3 ? 2 : 1;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" className="pr" aria-hidden="true">
      {[0, 1, 2].map((i) => <rect key={i} x={2 + i * 4.5} y={10 - i * 3.5} width="3" height={4 + i * 3.5} rx="1" fill="currentColor" opacity={i < on ? 1 : 0.28} />)}
    </svg>
  );
}

// ---------- avatar ----------
export function Avatar({ m, size = 20 }: { m?: Member | null; size?: number }) {
  if (!m) return <span className="av av-empty" style={{ width: size, height: size }}><Icon name="userCircle" size={size} stroke={1.6} /></span>;
  return <span className="av" title={m.name} style={{ width: size, height: size, background: m.color, fontSize: Math.max(8, size * 0.42) }}>{m.initials}</span>;
}

// ---------- rok ----------
export function DueBadge({ due, closed, compact }: { due: string; closed: boolean; compact?: boolean }) {
  const tone = dueTone(due, closed);
  return (
    <span className={"due due-" + tone}>
      <Icon name={tone === "late" ? "alert" : "calendar"} size={13} />
      {tone === "late" ? (compact ? relDay(due) : `${t("Kasni")} · ${relDay(due)}`) : relDay(due)}
    </span>
  );
}
export const dueTitle = (due: string) => shortDate(due);

export function TagChip({ tag, onRemove }: { tag: Tag; onRemove?: () => void }) {
  return (
    <span className="tagchip" style={{ ["--tc" as string]: tag.color }}>
      <i />{tag.name}
      {onRemove && <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }} aria-label="x"><Icon name="x" size={11} /></button>}
    </span>
  );
}

// ---------- padajući meni (portal, pozicioniran uz okidač; na telefonu donji list) ----------
export type MenuItem = { key: string; label: ReactNode; icon?: ReactNode; checked?: boolean; hint?: string; onSelect: () => void; danger?: boolean } | { section: string } | { divider: true };

export function Popover({ anchor, open, onClose, children, width = 240, align = "start", title, desktopTitle = true }: { anchor: HTMLElement | null; open: boolean; onClose: () => void; children: ReactNode; width?: number; align?: "start" | "end"; title?: string; desktopTitle?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const mobile = useIsMobile();
  useLayoutEffect(() => {
    if (!open || !anchor || mobile) return;
    const r = anchor.getBoundingClientRect();
    const h = ref.current?.offsetHeight ?? 300;
    const up = r.bottom + h + 8 > innerHeight && r.top - h - 8 > 0;
    let left = align === "end" ? r.right - width : r.left;
    left = Math.max(8, Math.min(left, innerWidth - width - 8));
    setPos({ top: up ? r.top - h - 6 : r.bottom + 6, left, up });
  }, [open, anchor, width, align, mobile]);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    const scroll = (e: Event) => { if (!mobile && !ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("scroll", scroll, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key, true); window.removeEventListener("scroll", scroll, true); };
  }, [open, anchor, onClose, mobile]);
  if (!open) return null;
  if (mobile) {
    return createPortal(
      <div className="sheet-wrap" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="sheet" ref={ref}>
          <div className="sheet-grip" />
          {title && <div className="sheet-head"><h3>{title}</h3><button type="button" className="iconbtn round lg" onClick={onClose} aria-label={t("Zatvori")}><Icon name="x" size={18} /></button></div>}
          {children}
        </div>
      </div>, document.body);
  }
  return createPortal(
    <div ref={ref} className="pop" style={{ width, top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}>
      {title && desktopTitle && <div className="menu-title">{title}</div>}
      {children}
    </div>, document.body);
}

export function Menu({ anchor, open, onClose, items, title, sheetTitle, width, align, numbered, header }: { anchor: HTMLElement | null; open: boolean; onClose: () => void; items: MenuItem[]; title?: string; sheetTitle?: string; width?: number; align?: "start" | "end"; numbered?: boolean; header?: ReactNode }) {
  const mobile = useIsMobile();
  const [active, setActive] = useState(-1);
  const selectable = items.filter((i): i is Extract<MenuItem, { key: string }> => "key" in i);
  useEffect(() => { if (open) setActive(Math.max(0, selectable.findIndex((i) => i.checked))); // eslint-disable-next-line
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % selectable.length); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + selectable.length) % selectable.length); }
      else if (e.key === "Enter" && selectable[active]) { e.preventDefault(); selectable[active].onSelect(); onClose(); }
      else if (numbered && /^[0-9]$/.test(e.key) && selectable[Number(e.key)]) { e.preventDefault(); selectable[Number(e.key)].onSelect(); onClose(); }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, active, selectable, onClose, numbered]);
  let n = -1;
  return (
    <Popover anchor={anchor} open={open} onClose={onClose} width={width} align={align} title={mobile ? sheetTitle ?? title : title}>
      {header}
      <div className="menu" role="menu">
        {items.map((it, i) => {
          if ("divider" in it) return <div key={"d" + i} className="menu-div" />;
          if ("section" in it) return <div key={"s" + i} className="menu-section">{it.section}</div>;
          n++;
          const idx = n;
          return (
            <button key={it.key} type="button" role="menuitem" className={"menu-item" + (idx === active ? " active" : "") + (it.danger ? " danger" : "")}
              onPointerEnter={() => setActive(idx)} onClick={() => { it.onSelect(); onClose(); }}>
              {it.icon && <span className="menu-ic">{it.icon}</span>}
              <span className="menu-label">{it.label}</span>
              {numbered && !mobile && <kbd className="menu-num">{idx}</kbd>}
              {it.hint && <span className="menu-hint">{it.hint}</span>}
              <span className="menu-check">{it.checked && <Icon name="check" size={15} />}</span>
            </button>
          );
        })}
      </div>
    </Popover>
  );
}

/** Dugme + meni u jednom. */
export function useMenu() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return { anchor, open: !!anchor, toggle: (e: { currentTarget: HTMLElement }) => setAnchor((a) => (a ? null : e.currentTarget)), close: () => setAnchor(null) };
}

export function useIsMobile() {
  const q = "(max-width: 760px)";
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => { const mq = matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener("change", f); return () => mq.removeEventListener("change", f); }, []);
  return m;
}

// ---------- toast ----------
let toastSet: ((s: string | null) => void) | null = null;
export function toast(s: string) { toastSet?.(s); }
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { toastSet = setMsg; return () => { toastSet = null; }; }, []);
  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 2400); return () => clearTimeout(id); }, [msg]);
  return msg ? <div className="toast" role="status"><Icon name="check" size={15} />{msg}</div> : null;
}

export function Kbd({ children }: { children: ReactNode }) { return <kbd className="kbd">{children}</kbd>; }
