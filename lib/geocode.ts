/** Nom de rue et de quartier à partir du GPS (OpenStreetMap / Nominatim, gratuit). Renvoie "" si introuvable. */
const cache = new Map<string, string>();

type Addr = { address?: Record<string, string>; display_name?: string };

async function ask(lat: number, lng: number, lang: string, zoom: number, signal: AbortSignal): Promise<Addr | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=${zoom}&addressdetails=1&accept-language=${lang}&lat=${lat}&lon=${lng}`;
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  return res.ok ? ((await res.json()) as Addr) : null;
}

export async function reverseAddress(lat: number, lng: number, lang = "fr"): Promise<string> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)},${lang}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    // Niveau « rue » d'abord (nom de la rue la plus proche), puis niveau « bâtiment » si aucune rue n'est nommée.
    let road = "";
    let area = "";
    let fallback = "";
    for (const zoom of [17, 18]) {
      const j = await ask(lat, lng, lang, zoom, ctl.signal);
      if (!j) continue;
      const a = j.address ?? {};
      road = road || a.road || a.pedestrian || a.footway || a.path || "";
      area = area || a.neighbourhood || a.suburb || a.quarter || a.city_district || a.hamlet || "";
      fallback = fallback || (j.display_name ? j.display_name.split(",").slice(0, 2).join(",").trim() : "");
      if (road && area) break;
    }
    let text = [road, area].filter((p, i, arr) => p && arr.indexOf(p) === i).join(", ");
    if (!text) text = fallback;
    text = text.slice(0, 80);
    if (text) cache.set(key, text);
    return text;
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
