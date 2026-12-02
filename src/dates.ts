import { locale, t } from "./i18n";

/** "YYYY-MM-DD" u lokalnom (beogradskom) vremenu. */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());
export const addDays = (s: string, n: number) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const dayDiff = (a: string, b: string) => Math.round((parseYmd(a).getTime() - parseYmd(b).getTime()) / 86400000);

/** "4. dec" / "4 Dec" */
export function shortDate(s: string) {
  const d = parseYmd(s);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const f = new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).format(d);
  return f.replace(/\.$/, "").replace(/\s+/g, " ");
}
export function relDay(s: string) {
  const diff = dayDiff(s, today());
  if (diff === 0) return t("Danas");
  if (diff === 1) return t("Sutra");
  if (diff === -1) return t("Juče");
  return shortDate(s);
}
export type DueTone = "late" | "soon" | "normal";
export function dueTone(due: string, closed: boolean): DueTone {
  if (closed) return "normal";
  const diff = dayDiff(due, today());
  if (diff < 0) return "late";
  if (diff <= 3) return "soon";
  return "normal";
}
export function longDate(iso: string) {
  return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}
export function ago(iso: string) {
  const sec = (Date.now() - new Date(iso).getTime()) / 1000;
  if (sec < 60) return t("upravo");
  if (sec < 3600) return t("pre {n} min", { n: Math.floor(sec / 60) });
  if (sec < 86400) return t("pre {n} h", { n: Math.floor(sec / 3600) });
  return longDate(iso);
}
export function monthTitle(y: number, m: number) {
  const s = new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(new Date(y, m, 1));
  return (s.charAt(0).toUpperCase() + s.slice(1)).replace(/\s*g\.$/, "").replace(/\.$/, "");
}
