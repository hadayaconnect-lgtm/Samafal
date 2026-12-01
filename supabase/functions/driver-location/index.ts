// Fonction Supabase « driver-location » : reçoit les positions envoyées par le service GPS natif
// de l'application Android, même quand l'écran est verrouillé (le site web est alors endormi).
//
// Le téléphone envoie un POST JSON (latitude, longitude, accuracy, time, simulated…) avec deux en-têtes :
//   x-driver : identifiant du chauffeur
//   x-secret : son secret de localisation (valable 16 h, délivré par « tracking-secret »)
//
// Vérifications : secret valable (comparé par empreinte), chauffeur validé et disponible (ou en course),
// coordonnées plausibles, précision correcte, position récente, fréquence limitée.
// Elle met à jour public.drivers (lat, lng, location_updated_at) : la table existante est réutilisée.
//
// Déploiement : cette fonction n'utilise pas le jeton de connexion (le téléphone en arrière-plan n'en a plus) :
//   supabase functions deploy driver-location --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";

const MIN_GAP_MS = 4000; // au plus une écriture toutes les 4 s par chauffeur
const MAX_AGE_MS = 10 * 60 * 1000; // une position plus vieille que 10 min est ignorée
const MAX_ACCURACY_M = 200; // précision GPS trop mauvaise : ignorée
// Zone plausible (Corne de l'Afrique) : protège contre les valeurs absurdes.
const LAT = [9, 15];
const LNG = [40, 46];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const sha256Hex = async (text: string) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
};

const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const driverId = (req.headers.get("x-driver") ?? "").toLowerCase();
  const secret = req.headers.get("x-secret") ?? "";
  if (!UUID.test(driverId) || secret.length < 32) return json({ error: "unauthorized" }, 401);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // 1. Le secret : valable, non expiré, propre à ce chauffeur.
  const { data: s } = await admin
    .from("driver_tracking_secrets")
    .select("secret_hash, expires_at")
    .eq("driver_id", driverId)
    .maybeSingle();
  if (!s || new Date(s.expires_at).getTime() <= Date.now() || !sameText(s.secret_hash, await sha256Hex(secret))) {
    return json({ error: "unauthorized" }, 401);
  }

  // 2. Le chauffeur : validé (pas suspendu) et disponible, ou en course.
  const { data: d } = await admin
    .from("drivers")
    .select("status, available, location_updated_at")
    .eq("id", driverId)
    .maybeSingle();
  if (!d || d.status !== "verified") return json({ error: "not_allowed" }, 403);
  if (!d.available) {
    const { count } = await admin
      .from("rides")
      .select("id", { count: "exact", head: true })
      .eq("driver_id", driverId)
      .in("status", ["accepted", "arrived", "started"]);
    if (!count) return json({ error: "not_available" }, 403);
  }

  // 3. La position : cohérente, précise, récente.
  let p: Record<string, unknown>;
  try {
    p = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const lat = Number(p.latitude);
  const lng = Number(p.longitude);
  const accuracy = p.accuracy == null ? null : Number(p.accuracy);
  const time = Number(p.time);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < LAT[0] || lat > LAT[1] || lng < LNG[0] || lng > LNG[1]) {
    return json({ ok: true, ignored: "coords" });
  }
  if (p.simulated === true) return json({ ok: true, ignored: "simulated" });
  if (accuracy !== null && Number.isFinite(accuracy) && accuracy > MAX_ACCURACY_M) return json({ ok: true, ignored: "accuracy" });
  if (Number.isFinite(time)) {
    const age = Date.now() - time;
    if (age > MAX_AGE_MS || age < -60000) return json({ ok: true, ignored: "time" });
  }

  // 4. Fréquence : pas plus d'une écriture toutes les 4 s.
  if (d.location_updated_at && Date.now() - new Date(d.location_updated_at).getTime() < MIN_GAP_MS) {
    return json({ ok: true, ignored: "rate" });
  }

  const { error } = await admin
    .from("drivers")
    .update({ lat, lng, location_updated_at: new Date().toISOString() })
    .eq("id", driverId);
  if (error) return json({ error: "server" }, 500);

  return json({ ok: true });
});
