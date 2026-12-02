import { useSyncExternalStore } from "react";

const subs = new Set<() => void>();
window.addEventListener("popstate", () => subs.forEach((s) => s()));

export function navigate(to: string, replace = false) {
  if (to === location.pathname + location.search) return;
  history[replace ? "replaceState" : "pushState"](null, "", to);
  subs.forEach((s) => s());
  if (!replace) window.scrollTo(0, 0);
}
export function useLocation() {
  const href = useSyncExternalStore((s) => { subs.add(s); return () => subs.delete(s); }, () => location.pathname + location.search);
  const u = new URL(href, location.origin);
  return { path: u.pathname, params: u.searchParams };
}
export function setParams(patch: Record<string, string | null>) {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries(patch)) { if (v === null || v === "") u.searchParams.delete(k); else u.searchParams.set(k, v); }
  navigate(u.pathname + u.search, true);
}
