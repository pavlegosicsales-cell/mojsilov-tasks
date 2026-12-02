import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { MENTION, fileSrc, getState, upload, useStore, type Attachment, type Member } from "./store";
import { t } from "./i18n";
import { Avatar, Icon, Popover, toast, useIsMobile } from "./ui";

// ---------- oznake: u bazi @[Ime](id), u polju za kucanje @Ime ----------
export const toPlain = (s: string) => s.replace(MENTION, "@$1");
export function toMarkup(s: string, members: Member[]) {
  const sorted = [...members].sort((a, b) => b.name.length - a.name.length);
  let out = s;
  for (const m of sorted) {
    const esc = m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp("(^|[^\\[])@" + esc + "(?![\\]\\w])", "g"), `$1@[${m.name}](${m.id})`);
  }
  return out;
}

// ---------- prikaz teksta ----------
const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]"'])/g;
export function RichText({ text }: { text: string }) {
  const members = useStore((s) => s.members);
  const parts: ReactNode[] = [];
  let last = 0; let k = 0;
  const pushText = (s: string) => {
    let l = 0;
    for (const m of s.matchAll(URL_RE)) {
      if (m.index! > l) parts.push(s.slice(l, m.index));
      parts.push(<a key={"u" + k++} href={m[0]} target="_blank" rel="noreferrer" className="lnk">{m[0].replace(/^https?:\/\//, "")}</a>);
      l = m.index! + m[0].length;
    }
    if (l < s.length) parts.push(s.slice(l));
  };
  for (const m of text.matchAll(MENTION)) {
    if (m.index! > last) pushText(text.slice(last, m.index));
    const mem = members.find((x) => x.id === m[2]);
    parts.push(<span key={"m" + k++} className="mention">@{mem?.name ?? m[1]}</span>);
    last = m.index! + m[0].length;
  }
  if (last < text.length) pushText(text.slice(last));
  return <div className="rich">{parts}</div>;
}

// ---------- prilozi ----------
export function Attachments({ items, onRemove }: { items: Attachment[]; onRemove?: (a: Attachment) => void }) {
  const [big, setBig] = useState<string | null>(null);
  if (!items.length) return null;
  const imgs = items.filter((a) => a.type.startsWith("image/"));
  const voices = items.filter((a) => a.type.startsWith("audio/"));
  const files = items.filter((a) => !a.type.startsWith("image/") && !a.type.startsWith("audio/"));
  return (
    <div className="atts">
      {voices.map((a) => <div key={a.url} className="att-voice"><VoicePlayer a={a} />{onRemove && <RemoveBtn onClick={() => onRemove(a)} />}</div>)}
      {imgs.length > 0 && (
        <div className="att-imgs">
          {imgs.map((a) => (
            <div key={a.url} className="att-img">
              <button type="button" onClick={() => setBig(fileSrc(a.url))}><img src={fileSrc(a.url)} alt={a.name} loading="lazy" /></button>
              {onRemove && <RemoveBtn onClick={() => onRemove(a)} />}
            </div>
          ))}
        </div>
      )}
      {files.map((a) => {
        const ext = (a.name.split(".").pop() || "").toUpperCase().slice(0, 4) || "FAJL";
        return (
          <div key={a.url} className="att-file">
            <span className={"att-file-ic" + (ext === "PDF" ? " pdf" : "")}>{ext.length <= 4 ? ext : <Icon name="file" size={18} />}</span>
            <a className="att-file-meta" href={fileSrc(a.url)} target="_blank" rel="noreferrer">
              <b>{a.name}</b><span>{ext}{a.size ? " · " + fmtSize(a.size) : ""}</span>
            </a>
            <a className="iconbtn round" href={fileSrc(a.url)} download={a.name} aria-label="Download"><Icon name="download" size={15} /></a>
            {onRemove && <RemoveBtn onClick={() => onRemove(a)} />}
          </div>
        );
      })}
      {big && <div className="lightbox" onClick={() => setBig(null)}><img src={big} alt="" /></div>}
    </div>
  );
}
const fmtSize = (b: number) => (b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + " KB" : (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0).replace(".0", "") + " MB");
const RemoveBtn =({ onClick }: { onClick: () => void }) => <button type="button" className="att-x" onClick={onClick} aria-label={t("Obriši")}><Icon name="x" size={12} /></button>;

// ---------- glasovna poruka: plejer ----------
function bars(seed: string, n: number) {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Array.from({ length: n }, () => { h = (h * 1103515245 + 12345) | 0; return 0.25 + ((h >>> 16) % 100) / 133; });
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export function VoicePlayer({ a }: { a: Attachment }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(a.duration ?? 0);
  const b = bars(a.url, 36);
  useEffect(() => () => audio.current?.pause(), []);
  const ensure = () => {
    if (!audio.current) {
      const el = new Audio(fileSrc(a.url));
      el.addEventListener("timeupdate", () => setPos(el.currentTime));
      el.addEventListener("loadedmetadata", () => { if (isFinite(el.duration)) setDur(el.duration); });
      el.addEventListener("ended", () => { setPlaying(false); setPos(0); });
      audio.current = el;
    }
    return audio.current;
  };
  const toggle = () => { const el = ensure(); if (playing) { el.pause(); setPlaying(false); } else { void el.play(); setPlaying(true); } };
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(); const el = ensure();
    const d = isFinite(el.duration) ? el.duration : dur; if (!d) return;
    el.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d; setPos(el.currentTime);
  };
  const p = dur ? pos / dur : 0;
  return (
    <div className="voice">
      <button type="button" className="voice-btn" onClick={toggle} aria-label={t("Glasovna poruka")}><Icon name={playing ? "pause" : "play"} size={14} /></button>
      <div className="voice-wave" onPointerDown={seek}>
        {b.map((h, i) => <i key={i} style={{ height: `${h * 100}%` }} className={i / b.length < p ? "on" : ""} />)}
      </div>
      <span className="voice-time">{fmt(playing || pos ? pos : dur)}</span>
    </div>
  );
}

// ---------- snimanje ----------
export function useRecorder(onDone: (a: Attachment) => void) {
  const [rec, setRec] = useState<{ start: number; levels: number[] } | null>(null);
  const [asking, setAsking] = useState(false);
  const [, tick] = useState(0);
  const r = useRef<{ mr: MediaRecorder; stream: MediaStream; chunks: Blob[]; cancel: boolean; ctx: AudioContext; raf: number } | null>(null);
  const start = async () => {
    setAsking(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setAsking(false);
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((x) => MediaRecorder.isTypeSupported(x)) ?? "";
      const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const ctx = new AudioContext(); const an = ctx.createAnalyser(); an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      const state = { mr, stream, chunks: [] as Blob[], cancel: false, ctx, raf: 0 };
      r.current = state;
      const begin = Date.now();
      const levels: number[] = [];
      const loop = () => {
        an.getByteTimeDomainData(data);
        let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        levels.push(Math.min(1, 0.12 + peak / 70)); if (levels.length > 24) levels.shift();
        setRec({ start: begin, levels: [...levels] }); tick((x) => x + 1);
        state.raf = requestAnimationFrame(loop);
      };
      mr.ondataavailable = (e) => { if (e.data.size) state.chunks.push(e.data); };
      mr.onstop = async () => {
        cancelAnimationFrame(state.raf); stream.getTracks().forEach((x) => x.stop()); void ctx.close();
        const duration = (Date.now() - begin) / 1000;
        setRec(null);
        if (state.cancel || duration < 0.6) return;
        const blob = new Blob(state.chunks, { type: (mr.mimeType || "audio/webm").split(";")[0] });
        try { const a = await upload(blob, "glasovna-poruka"); onDone({ ...a, duration }); } catch { toast("Upload nije uspeo"); }
      };
      mr.start(250);
      loop();
    } catch { setAsking(false); toast(t("Mikrofon nije dostupan")); }
  };
  const stop = (cancel = false) => { if (r.current) { r.current.cancel = cancel; r.current.mr.stop(); r.current = null; } };
  useEffect(() => () => stop(true), []);
  return { rec, asking, start, stop, cancelAsk: () => setAsking(false) };
}

/** Traka dok se snima: X | tačkice glasnoće | crvena tačka 0:01 | Završi */
export function RecordingBar({ r }: { r: ReturnType<typeof useRecorder> }) {
  if (r.asking && !r.rec) {
    return (
      <div className="recbar">
        <button type="button" className="iconbtn round lg" aria-label={t("Otkaži")} onClick={r.cancelAsk}><Icon name="x" size={18} /></button>
        <span className="recbar-ask">{t("Dozvoli mikrofon...")}</span>
      </div>
    );
  }
  if (!r.rec) return null;
  const lv = [...Array(Math.max(0, 24 - r.rec.levels.length)).fill(0.12), ...r.rec.levels];
  return (
    <div className="recbar">
      <button type="button" className="iconbtn round lg" aria-label={t("Otkaži")} onClick={() => r.stop(true)}><Icon name="x" size={18} /></button>
      <div className="recbar-wave">{lv.map((l, i) => <i key={i} style={{ height: Math.max(4, l * 22) }} />)}</div>
      <span className="rec-dot" />
      <span className="rec-time">{fmt((Date.now() - r.rec.start) / 1000)}</span>
      <button type="button" className="btn primary pill" onClick={() => r.stop(false)}><Icon name="stop" size={12} />{t("Završi")}</button>
    </div>
  );
}
export function MicButton({ r }: { r: ReturnType<typeof useRecorder> }) {
  return <button type="button" className="iconbtn round" title={t("Glasovna poruka")} aria-label={t("Glasovna poruka")} onClick={() => void r.start()}><Icon name="micVocal" size={16} /></button>;
}

// ---------- polje sa @ oznakama ----------
export type MentionHandle = { focus: () => void; insert: (s: string) => void };
type MTProps = { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; autoFocus?: boolean; onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void; onBlur?: () => void; onPasteFiles?: (f: File[]) => void; minRows?: number };
export const MentionTextarea = forwardRef<MentionHandle, MTProps>(function MentionTextarea({ value, onChange, placeholder, className, autoFocus, onKeyDown, onBlur, onPasteFiles, minRows = 1 }, ref) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const members = useStore((s) => s.members);
  const [q, setQ] = useState<{ start: number; text: string } | null>(null);
  const [active, setActive] = useState(0);
  const mobile = useIsMobile();
  useImperativeHandle(ref, () => ({
    focus: () => ta.current?.focus(),
    insert: (s: string) => { const el = ta.current; if (!el) return; const p = el.selectionStart ?? value.length; const v = value.slice(0, p) + s + value.slice(p); onChange(v); requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = p + s.length; }); },
  }));
  useEffect(() => { const el = ta.current; if (!el) return; el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; }, [value]);
  // Bez dijakritike i velikih slova: „@dusan" nalazi „Dušan", „@kim" nalazi „Kimmiy"; poklapa se i bilo koja reč imena.
  const norm = (s: string) => s.toLowerCase().replace(/đ/g, "dj").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const matches = q ? members.filter((m) => { const n = norm(q.text); return !n || norm(m.name).split(/\s+/).some((w) => w.startsWith(n)) || norm(m.name).includes(n) || m.id.startsWith(n); }) : [];
  const detect = (v: string, caret: number) => {
    const before = v.slice(0, caret);
    const m = before.match(/(^|\s)@([^\s@]{0,20})$/);
    if (m) { setQ({ start: caret - m[2].length - 1, text: m[2] }); setActive(0); } else setQ(null);
  };
  const pick = (m: Member) => {
    if (!q || !ta.current) return;
    const caret = ta.current.selectionStart;
    const v = value.slice(0, q.start) + "@" + m.name + " " + value.slice(caret);
    onChange(v); setQ(null);
    const pos = q.start + m.name.length + 2;
    requestAnimationFrame(() => { ta.current!.focus(); ta.current!.selectionStart = ta.current!.selectionEnd = pos; });
  };
  return (
    <>
      <textarea ref={ta} className={"mt " + (className ?? "")} spellCheck={false} autoCapitalize="sentences" rows={minRows} value={value} placeholder={placeholder} autoFocus={autoFocus}
        onChange={(e) => { onChange(e.target.value); detect(e.target.value, e.target.selectionStart); }}
        onBlur={() => { setTimeout(() => setQ(null), 150); onBlur?.(); }}
        onPaste={(e) => { const files = [...e.clipboardData.files]; if (files.length && onPasteFiles) { e.preventDefault(); onPasteFiles(files); } }}
        onKeyDown={(e) => {
          if (q && matches.length) {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % matches.length); return; }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + matches.length) % matches.length); return; }
            if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(matches[active]); return; }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setQ(null); return; }
          }
          onKeyDown?.(e);
        }} />
      {/* Telefon: predlozi odmah ispod teksta (lista na dnu ekrana bi bila ispod tastature). */}
      {mobile && q && matches.length > 0 && (
        <div className="mention-chips" role="listbox" aria-label={t("Član tima")}>
          {matches.map((m, i) => (
            <button key={m.id} type="button" className={"mention-chip" + (i === active ? " active" : "")} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(m)}>
              <Avatar m={m} size={20} /><span>{m.name}</span>
            </button>
          ))}
        </div>
      )}
      <Popover anchor={ta.current} open={!mobile && !!q && matches.length > 0} onClose={() => setQ(null)} width={240}>
        <div className="menu-section">{t("Član tima")}</div>
        <div className="menu">
          {matches.map((m, i) => (
            <button key={m.id} type="button" className={"menu-item" + (i === active ? " active" : "")} onPointerDown={(e) => e.preventDefault()} onClick={() => pick(m)}>
              <span className="menu-ic"><Avatar m={m} size={18} /></span><span className="menu-label">{m.name}</span>
            </button>
          ))}
        </div>
      </Popover>
    </>
  );
});

// ---------- dugmad: prilog + link ----------
export function useUploads() {
  const [pending, setPending] = useState(0);
  const send = async (files: File[]) => {
    setPending((p) => p + files.length);
    const out: Attachment[] = [];
    for (const f of files) { try { out.push(await upload(f, f.name)); } catch { toast("Upload nije uspeo: " + f.name); } finally { setPending((p) => p - 1); } }
    return out;
  };
  return { pending, send };
}
export function AttachButton({ onFiles }: { onFiles: (f: File[]) => void }) {
  const inp = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="iconbtn round" title={t("Prikači fajl")} aria-label={t("Prikači fajl")} onClick={() => inp.current?.click()}><Icon name="paperclip" size={15} /></button>
      <input ref={inp} type="file" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) onFiles(f); }} />
    </>
  );
}
export function LinkButton({ onLink }: { onLink: (url: string) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [v, setV] = useState("");
  const done = () => { const u = v.trim(); if (u) onLink(/^https?:\/\//.test(u) ? u : "https://" + u); setV(""); setAnchor(null); };
  return (
    <>
      <button type="button" className="iconbtn round" title={t("Dodaj link")} aria-label={t("Dodaj link")} onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}><Icon name="link" size={15} /></button>
      <Popover anchor={anchor} open={!!anchor} onClose={() => setAnchor(null)} width={300}>
        <div className="menu-title">{t("Dodaj link")}</div>
        <div className="pop-row">
          <input className="pop-input" autoFocus placeholder={t("Nalepi adresu linka")} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); done(); } }} />
          <button type="button" className="btn primary sm" onClick={done}>{t("Dodaj")}</button>
        </div>
      </Popover>
    </>
  );
}

// ---------- komentar / odgovor ----------
export function Composer({ placeholder, onSubmit, compact, autoFocus, composerRef }: { placeholder: string; onSubmit: (text: string, att: Attachment[]) => Promise<void>; compact?: boolean; autoFocus?: boolean; composerRef?: React.Ref<{ focus: () => void }> }) {
  const [text, setText] = useState("");
  const [att, setAtt] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const field = useRef<MentionHandle>(null);
  useImperativeHandle(composerRef, () => ({ focus: () => field.current?.focus() }));
  const up = useUploads();
  const addFiles = async (f: File[]) => { const a = await up.send(f); setAtt((x) => [...x, ...a]); };
  const submit = async (extra: Attachment[] = []) => {
    const all = [...att, ...extra];
    if ((!text.trim() && !all.length) || busy) return;
    setBusy(true);
    try { await onSubmit(toMarkup(text.trim(), getState().members), all); setText(""); setAtt([]); } finally { setBusy(false); }
  };
  const recorder = useRecorder((a) => setAtt((x) => [...x, a]));
  const me = useStore((s) => s.members.find((m) => m.id === s.meId));
  const can = !!(text.trim() || att.length) && !busy && !up.pending;
  const recording = !!recorder.rec || recorder.asking;
  return (
    <div className={"composer" + (compact ? " compact" : "") + (drag ? " drag" : "") + (recording ? " is-rec" : "")}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = [...e.dataTransfer.files]; if (f.length) void addFiles(f); }}>
      <div className="composer-row">
        {compact && <Avatar m={me} size={20} />}
        <div className="composer-body">
          <MentionTextarea ref={field} value={text} onChange={setText} placeholder={placeholder} autoFocus={autoFocus} minRows={compact ? 1 : 2}
            onPasteFiles={(f) => void addFiles(f)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); } }} />
        </div>
        {compact && !recording && (
          <div className="composer-actions">
            <AttachButton onFiles={(f) => void addFiles(f)} />
            <MicButton r={recorder} />
            <button type="button" className={"iconbtn round send" + (can ? " on" : "")} disabled={!can} aria-label={t("Pošalji")} onClick={() => void submit()}><Icon name="arrowUp" size={16} /></button>
          </div>
        )}
      </div>
      {(att.length > 0 || up.pending > 0) && (
        <div className="composer-atts">
          <Attachments items={att} onRemove={(a) => setAtt((x) => x.filter((y) => y !== a))} />
          {up.pending > 0 && <div className="uploading">{t("Učitavanje...")}</div>}
        </div>
      )}
      {recording ? <RecordingBar r={recorder} /> : !compact && (
        <div className="composer-actions end">
          <AttachButton onFiles={(f) => void addFiles(f)} />
          <MicButton r={recorder} />
          <button type="button" className={"iconbtn round send" + (can ? " on" : "")} disabled={!can} aria-label={t("Pošalji")} onClick={() => void submit()}><Icon name="arrowUp" size={16} /></button>
        </div>
      )}
    </div>
  );
}
