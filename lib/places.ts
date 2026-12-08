/** Suggestions de destination : liste locale (instantanée, dès la 1re lettre) + OpenStreetMap via Photon (dès la 2e lettre). */
const LOCAL = [
  "Aéroport international d'Ambouli", "Port de Djibouti", "Centre-ville", "Place Ménélik", "Place Mahmoud Harbi",
  "Marché central", "Gare de Djibouti", "Hôpital Peltier", "Hôpital général de Balbala", "Université de Djibouti",
  "Stade du Ras Dika", "Palais du Peuple", "Plateau du Serpent", "Haramous", "Héron", "Boulaos", "Arhiba", "Balbala",
  "Ambouli", "Gabode", "Salines", "Cité Nagad", "PK12", "PK13", "Plage de Khor Ambado", "Doraleh", "Tadjourah",
  "Hôpital Bouffard", "Hôpital Cheikh Zayed", "Djibouti Palace Kempinski", "Port de Doraleh", "Plage de Siesta",
  "Cité Hodan", "Cité Barwaqo", "Cité Wadajir", "Hayableh", "Einguela", "Warabaley", "Djebel", "Ras Dika",
  "Arta", "Ali Sabieh", "Dikhil", "Obock",
  "Quartier 1", "Quartier 2", "Quartier 3", "Quartier 4", "Quartier 5", "Quartier 6", "Quartier 7", "Quartier 7 bis",
];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function localPlaces(q: string): string[] {
  const n = norm(q);
  if (!n) return [];
  const starts = LOCAL.filter((p) => norm(p).startsWith(n));
  const words = LOCAL.filter((p) => !starts.includes(p) && norm(p).split(/[\s'-]+/).some((w) => w.startsWith(n)));
  const inside = LOCAL.filter((p) => !starts.includes(p) && !words.includes(p) && n.length >= 2 && norm(p).includes(n));
  return [...starts, ...words, ...inside].slice(0, 20);
}

export async function searchPlaces(q: string, near: { lat: number; lng: number }, signal: AbortSignal): Promise<string[]> {
  if (norm(q).length < 2) return [];
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=20&lang=fr&lat=${near.lat}&lon=${near.lng}&bbox=41.7,10.9,43.5,12.8`;
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const j = (await res.json()) as { features?: { properties?: Record<string, string> }[] };
    const out: string[] = [];
    for (const f of j.features ?? []) {
      const p = f.properties ?? {};
      const name = p.name || p.street;
      if (!name) continue;
      const area = p.district || p.suburb || p.locality || "";
      const label = area && area !== name ? `${name}, ${area}` : name;
      if (!out.includes(label)) out.push(label);
    }
    return out;
  } catch {
    return [];
  }
}

/** Coordonnées de la première adresse trouvée (OpenStreetMap via Photon), ou null. */
export async function geocodePlace(q: string, near: { lat: number; lng: number }, signal: AbortSignal): Promise<{ lat: number; lng: number } | null> {
  if (norm(q).length < 3) return null;
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1&lang=fr&lat=${near.lat}&lon=${near.lng}&bbox=41.7,10.9,43.5,12.8`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const j = (await res.json()) as { features?: { geometry?: { coordinates?: number[] } }[] };
    const c = j.features?.[0]?.geometry?.coordinates;
    return c && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? { lat: c[1], lng: c[0] } : null;
  } catch {
    return null;
  }
}
