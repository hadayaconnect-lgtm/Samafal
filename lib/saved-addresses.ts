export type SavedAddr = { id: string; kind: "home" | "work" | "other"; name: string; text: string };
const KEY = "taxibell:addrs";

export function loadAddrs(): SavedAddr[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? (v as SavedAddr[]).filter((a) => a && typeof a.text === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function saveAddrs(list: SavedAddr[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 10)));
  } catch {
    /* stockage indisponible */
  }
}

export const addrIcon = (k: SavedAddr["kind"]) => (k === "home" ? "🏠" : k === "work" ? "🏢" : "📍");
