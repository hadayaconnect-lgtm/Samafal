/** Nom de rue et de quartier à partir du GPS (OpenStreetMap / Nominatim, gratuit). Renvoie "" si introuvable. */
const cache = new Map<string, string>();

export async function reverseAddress(lat: number, lng: number, lang = "fr"): Promise<string> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)},${lang}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=${lang}&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: "application/json" } });
    if (!res.ok) return "";
    const j = (await res.json()) as { address?: Record<string, string>; display_name?: string };
    const a = j.address ?? {};
    const road = a.road || a.pedestrian || a.footway || a.path || "";
    const area = a.neighbourhood || a.suburb || a.quarter || a.city_district || a.hamlet || "";
    const parts = [road, area].filter((p, i, arr) => p && arr.indexOf(p) === i);
    let text = parts.join(", ");
    if (!text && j.display_name) text = j.display_name.split(",").slice(0, 2).join(",").trim();
    text = text.slice(0, 80);
    if (text) cache.set(key, text);
    return text;
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
