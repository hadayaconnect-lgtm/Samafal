/** Nom de rue et de quartier à partir du GPS (OpenStreetMap / Nominatim, gratuit). Renvoie "" si introuvable. */
const cache = new Map<string, string>();

type Addr = { address?: Record<string, string>; display_name?: string };

async function ask(lat: number, lng: number, lang: string, zoom: number, signal: AbortSignal): Promise<Addr | null> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=${zoom}&addressdetails=1&accept-language=${lang}&lat=${lat}&lon=${lng}`;
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  return res.ok ? ((await res.json()) as Addr) : null;
}

type Pt = { lat: number; lon: number };

/** Distance en mètres d'un point à une ligne (projection locale, suffisante pour quelques dizaines de mètres). */
function distToLine(lat: number, lng: number, line: Pt[]): number {
  const k = Math.cos((lat * Math.PI) / 180);
  const px = lng * 111320 * k;
  const py = lat * 110540;
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = line[i].lon * 111320 * k, ay = line[i].lat * 110540;
    const bx = line[i + 1].lon * 111320 * k, by = line[i + 1].lat * 110540;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

/** Rue nommée la plus proche du point (Overpass / OpenStreetMap), dans un rayon de 60 m. */
async function nearestStreet(lat: number, lng: number, signal: AbortSignal): Promise<string | null> {
  const q = `[out:json][timeout:8];way(around:60,${lat},${lng})["highway"]["name"];out tags geom;`;
  const res = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) return null;
  const j = (await res.json()) as { elements?: { tags?: Record<string, string>; geometry?: Pt[] }[] };
  let best = "";
  let bestD = Infinity;
  for (const e of j.elements ?? []) {
    const name = e.tags?.name;
    if (!name || !e.geometry || e.geometry.length < 2) continue;
    const d = distToLine(lat, lng, e.geometry);
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

export async function reverseAddress(lat: number, lng: number, lang = "fr"): Promise<string> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)},${lang}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    // En parallèle : la rue la plus proche (précis) et le quartier (Nominatim).
    const [street, near] = await Promise.all([
      nearestStreet(lat, lng, ctl.signal).catch(() => null),
      ask(lat, lng, lang, 18, ctl.signal).catch(() => null),
    ]);
    const a = near?.address ?? {};
    // Rue trouvée à moins de 60 m : on la garde. Aucune rue proche : on n'invente pas, on garde le quartier seul.
    // Service Overpass indisponible (null) : on se rabat sur le nom de rue de Nominatim.
    const road = street !== null ? street : a.road || a.pedestrian || a.footway || a.path || "";
    const area = a.neighbourhood || a.suburb || a.quarter || a.city_district || a.hamlet || "";
    let text = [road, area].filter((p, i, arr) => p && arr.indexOf(p) === i).join(", ");
    if (!text && near?.display_name) text = near.display_name.split(",").slice(0, 2).join(",").trim();
    text = text.slice(0, 80);
    if (text) cache.set(key, text);
    return text;
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
