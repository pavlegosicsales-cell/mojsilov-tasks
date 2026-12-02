import { useSyncExternalStore } from "react";

export type Lang = "sr" | "en";
// Podrazumevano engleski za sve (Kimmiy); stari izbor „sr" se ne prenosi (novi ključ).
let lang: Lang = (localStorage.getItem("pz:lang2") as Lang) || "en";
const subs = new Set<() => void>();
export function setLang(l: Lang) { lang = l; localStorage.setItem("pz:lang2", l); document.documentElement.lang = l === "sr" ? "sr-Latn" : "en"; subs.forEach((s) => s()); }
export const getLang = () => lang;
export function useLang() { return useSyncExternalStore((s) => { subs.add(s); return () => subs.delete(s); }, () => lang); }
export const locale = () => (lang === "sr" ? "sr-Latn-RS" : "en-GB");

// Ključ = srpski tekst. {x} = zamena.
const EN: Record<string, string> = {
  "Zadaci": "Tasks", "Pretraga": "Search", "Podešavanja": "Settings", "Obaveštenja": "Notifications", "Odjavi se": "Sign out",
  "Nov zadatak": "New task", "Svi timovi": "All teams", "Naslov ili broj": "Title or number", "Samo moji": "Only mine",
  "Izvršilac": "Assignee", "Označen": "Mentioned", "Prioritet": "Priority", "Tag": "Tag", "Tagovi": "Tags", "Svi": "All", "Poništi": "Reset",
  "Bez izvršioca": "Unassigned", "Član tima": "Team member", "Ja": "Me", "Bez taga": "No tag",
  "Za kasnije": "Backlog", "Za uraditi": "To do", "U toku": "In progress", "Na proveri": "In review", "Završeno": "Done", "Otkazano": "Canceled",
  "Bez prioriteta": "No priority", "Hitno": "Urgent", "Visok": "High", "Srednji": "Medium", "Nizak": "Low",
  "Prazne kolone": "Empty columns", "Ručno": "Manual", "Rok": "Due date", "Najnovije": "Newest", "Naslov": "Title", "Poslednja izmena": "Last updated",
  "Kasni": "Overdue", "Danas": "Today", "Sutra": "Tomorrow", "Juče": "Yesterday",
  "Tabla": "Board", "Lista": "List", "Kalendar": "Calendar",
  "{n} zadatak bez roka nije prikazan": "{n} task without a due date is not shown",
  "{n} zadatka bez roka nisu prikazana": "{n} tasks without a due date are not shown",
  "{n} zadataka bez roka nije prikazano": "{n} tasks without a due date are not shown",
  "Pon": "Mon", "Uto": "Tue", "Sre": "Wed", "Čet": "Thu", "Pet": "Fri", "Sub": "Sat", "Ned": "Sun",
  "Svojstva": "Properties", "Aktivnost": "Activity", "Napravio": "Created by", "izmenjen": "updated",
  "Dodaj rok": "Add due date", "Ukloni rok": "Remove due date", "Dodaj tag": "Add tag", "Tim": "Team",
  "Naslov zadatka": "Task title", "Dodaj opis... @ za člana tima, slike i fajlove nalepi ili prevuci.": "Add description... @ for a team member, paste or drop images and files.",
  "Napiši komentar...": "Write a comment...", "Napiši odgovor...": "Write a reply...",
  "Napravi zadatak": "Create task", "Napravi još": "Create more",
  "napravljen zadatak": "created the task", "status": "status", "prioritet": "priority", "izvršilac": "assignee", "rok": "due date", "tim": "team",
  "uklonjen": "removed", "preko Claude": "via Claude",
  "Kopiraj link": "Copy link", "Link je kopiran": "Link copied", "Obriši zadatak": "Delete task", "Obrisati zadatak?": "Delete this task?",
  "Kopiraj broj": "Copy number", "Obriši": "Delete", "Otkaži": "Cancel", "Sačuvaj": "Save", "Nazad": "Back",
  "Promeni status": "Change status", "Promeni prioritet": "Change priority", "Dodeli": "Assign",
  "Označi sve kao pročitano": "Mark all as read", "Nema obaveštenja": "No notifications",
  "te je označio u": "mentioned you in", "ti je dodelio": "assigned you", "je komentarisao": "commented on", "je promenio status": "changed the status of",
  "Ko si ti?": "Who are you?", "Izaberi svoj nalog da uđeš.": "Pick your account to sign in.",
  "Jezik": "Language", "Tema": "Theme", "Tamna": "Dark", "Svetla": "Light", "Profil": "Profile", "Ime": "Name", "Uloga": "Role", "Boja": "Color",
  "Timovi": "Teams", "Dodaj tim": "Add team", "Naziv": "Name", "Oznaka": "Key", "Dodaj": "Add", "Novi tag": "New tag",
  "Glasovna poruka": "Voice message", "Snimam": "Recording", "Pošalji": "Send", "Mikrofon nije dostupan": "Microphone is not available",
  "Prikači fajl": "Attach file", "Dodaj link": "Add link", "Nalepi adresu linka": "Paste the link address",
  "Pretraži zadatke...": "Search tasks...", "Nema rezultata": "No results", "Idi na": "Go to",
  "Zadatak nije pronađen": "Task not found", "Nema zadataka": "No tasks", "Učitavanje...": "Loading...",
  "pre {n} min": "{n} min ago", "pre {n} h": "{n} h ago", "upravo": "just now",
  "Odgovori": "Reply", "Više": "More", "Izaberi datum": "Pick a date", "Sledeće nedelje": "Next week",
  "Kasni zadaci": "Overdue tasks", "Prečice": "Shortcuts", "Otvori": "Open", "Danas je": "Today is",
  "Zatvori": "Close", "Na telefonu": "On the phone", "Moji zadaci": "My tasks", "Sortiraj": "Sort",
  "Filteri": "Filters", "Sve": "All", "Nepročitano": "Unread", "Prikaz": "View",
  "fajl": "file", "fajla": "files", "Kopiraj": "Copy", "Kopirano": "Copied", "Napiši komentar": "Write a comment",
  "Dozvoli mikrofon...": "Allow the microphone...", "Završi": "Finish", "Snimi razgovor": "Record a conversation", "Moji": "Mine",
  "Kraj nedelje": "End of week", "Za nedelju dana": "In a week", "Izaberi datum...": "Pick a date...", "Bez naslova": "Untitled",
  "Upload nije uspeo": "Upload failed",
  "Linkovi za ulaz": "Sign-in links", "Napravi link": "Create link",
  "Svako ulazi preko svog ličnog linka, bez šifre. Nov link poništava stari. Link se vidi samo sada, pošalji ga odmah.": "Everyone signs in with a personal link, no password. A new link cancels the old one. The link is shown only now, send it right away.",
  "Ovaj link više ne važi. Zatraži nov od Pavla.": "This link is no longer valid. Ask Pavle for a new one.",
  "Uđi preko svog ličnog linka. Dobićeš ga od Pavla, jedan klik i ostaješ prijavljen.": "Sign in with your personal link. Pavle will send it to you, one tap and you stay signed in.",
};

export function t(key: string, vars?: Record<string, string | number>) {
  let s = lang === "en" ? EN[key] ?? key : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace("{" + k + "}", String(v));
  return s;
}
/** Srpska množina: 1 zadatak, 2–4 zadatka, 5+ zadataka (11–14 su "zadataka"). */
export function plural(n: number, one: string, few: string, many: string) {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}
