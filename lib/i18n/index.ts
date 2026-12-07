import { fr, type Key } from "./fr";
import { so } from "./so";
import { ar } from "./ar";
import { en } from "./en";

export type Lang = "fr" | "en" | "so" | "ar";
export type { Key };

export const LANGS: { id: Lang; label: string; dir: "ltr" | "rtl" }[] = [
  { id: "fr", label: "Français", dir: "ltr" },
  { id: "en", label: "English", dir: "ltr" },
  { id: "so", label: "Soomaali", dir: "ltr" },
  { id: "ar", label: "العربية", dir: "rtl" },
];

const DICTS: Record<Lang, Partial<Record<Key, string>>> = { fr, en, so, ar };

export function translate(lang: Lang, key: Key, vars?: Record<string, string | number>): string {
  let s: string = DICTS[lang][key] ?? fr[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}
