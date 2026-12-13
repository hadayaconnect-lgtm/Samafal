// Fonction Supabase " send-push " : envoie une notification push (Firebase FCM)
// quand une course est creee ou change de statut, et quand un chauffeur demande a s'inscrire
// (l'administrateur est alors prevenu).
// Appelee par un Database Webhook sur public.rides (INSERT et UPDATE) et public.drivers (INSERT).
//
// Secrets a definir (Supabase > Edge Functions > Secrets) :
//   FCM_SERVICE_ACCOUNT : contenu complet du fichier JSON " compte de service " Firebase
//   WEBHOOK_SECRET      : mot de passe de ton choix, le meme que dans l'en-tete du webhook
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement par Supabase.

import { createClient } from "npm:@supabase/supabase-js@2";

type Ride = {
  id: string;
  client_id: string;
  driver_id: string;
  client_name: string;
  price: number;
  status: string;
  scheduled_at?: string | null;
};

/** Date et heure du rendez-vous (heure de Djibouti), vide si la course est imm\u00e9diate. */
const when = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("fr-FR", { timeZone: "Africa/Djibouti", dateStyle: "medium", timeStyle: "short" }) : "";

const TEXTS: Record<string, string> = {
  accepted: "Course accept\u00e9e",
  arrived: "Votre taxi est arriv\u00e9",
  started: "Course commenc\u00e9e",
  completed: "Course termin\u00e9e",
  declined: "Course refus\u00e9e",
};

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function accessToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claim}`));
  const jwt = `${head}.${claim}.${b64url(sig)}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error("Jeton Google refus\u00e9 : " + JSON.stringify(json));
  return json.access_token as string;
}

Deno.serve(async (req) => {
  if (req.headers.get("x-webhook-secret") !== Deno.env.get("WEBHOOK_SECRET")) {
    return new Response("Interdit", { status: 401 });
  }
  const payload = await req.json();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let userIds: string[] = [];
  let title = "";
  let body = "";
  let rideId = "";
  let announce = false;

  // Annonce de l'administrateur : notification a tous les chauffeurs verifies (ou seulement ceux hors ligne).
  const isAnnounce =
    payload.table === "announcements" || (payload.record && "audience" in payload.record && "message" in payload.record);
  if (isAnnounce) {
    const a = payload.record as { message?: string; audience?: string } | undefined;
    if (payload.type !== "INSERT" || !a?.message) return new Response("rien \u00e0 envoyer");
    if (a.audience === "clients") {
      // Clients : profils clients (hors chauffeurs et hors comptes supprim\u00e9s).
      const { data: drv } = await db.from("drivers").select("id");
      const driverIds = new Set((drv ?? []).map((d: { id: string }) => d.id));
      const { data: cl } = await db.from("profiles").select("id, full_name").eq("role", "client");
      userIds = (cl ?? [])
        .filter((c: { id: string; full_name: string | null }) => !driverIds.has(c.id) && c.full_name !== "Compte supprim\u00e9")
        .map((c: { id: string }) => c.id);
    } else {
      const { data: drivers } = await db
        .from("drivers")
        .select("id, available, location_updated_at")
        .eq("status", "verified");
      const stale = Date.now() - 10 * 60 * 1000;
      userIds = (drivers ?? [])
        .filter(
          (d: { available: boolean; location_updated_at: string }) =>
            a.audience !== "offline" || !d.available || new Date(d.location_updated_at).getTime() < stale,
        )
        .map((d: { id: string }) => d.id);
    }
    title = "TaxiBell";
    body = a.message;
    announce = true;
  }

  // Le branchement existant n'envoie pas le nom de la table : on reconnait un chauffeur a sa forme.
  const isDriver =
    !isAnnounce &&
    (payload.table === "drivers" || (payload.record && "plate" in payload.record && "full_name" in payload.record));
  if (isAnnounce) {
    // userIds, title et body sont deja remplis ci-dessus
  } else if (isDriver) {
    // Nouveau chauffeur a valider : on previent tous les administrateurs.
    const drv = payload.record as { full_name?: string; plate?: string; status?: string } | undefined;
    if (payload.type !== "INSERT" || !drv || drv.status !== "pending") return new Response("rien \u00e0 envoyer");
    const { data: admins } = await db.from("profiles").select("id").eq("role", "union");
    userIds = (admins ?? []).map((a: { id: string }) => a.id);
    title = "Nouveau chauffeur \u00e0 valider";
    body = `${drv.full_name ?? "Un chauffeur"}${drv.plate ? " \u00b7 " + drv.plate : ""}`;
  } else {
  const ride = payload.record as Ride | undefined;
  const old = payload.old_record as Ride | null | undefined;
  if (!ride) return new Response("ok");
  rideId = ride.id;
  let userId: string | null = null;
  if (payload.type === "INSERT" && ride.status === "requested") {
    userId = ride.driver_id;
    title = ride.scheduled_at ? "Nouvelle r\u00e9servation" : "Nouvelle demande de course";
    body = `${ride.client_name} \u00b7 ${ride.price} FDJ${ride.scheduled_at ? " \u00b7 " + when(ride.scheduled_at) : ""}`;
  } else if (payload.type === "UPDATE" && old && old.status !== ride.status) {
    if (ride.status === "cancelled") {
      userId = ride.driver_id;
      title = "Course annul\u00e9e";
      body = ride.scheduled_at ? `${ride.client_name} \u00b7 ${when(ride.scheduled_at)}` : ride.client_name;
    } else if (TEXTS[ride.status]) {
      userId = ride.client_id;
      title = "Votre course";
      body = ride.scheduled_at ? `${TEXTS[ride.status]} \u00b7 ${when(ride.scheduled_at)}` : TEXTS[ride.status];
    }
  }
  if (userId) userIds = [userId];
  }
  if (!userIds.length) return new Response("rien \u00e0 envoyer");

  const { data: tokens } = await db.from("push_tokens").select("token").in("user_id", userIds);
  if (!tokens?.length) return new Response("aucun appareil");

  const sa = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT")!);
  const bearer = await accessToken(sa);
  const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

  for (const { token } of tokens) {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          data: { rideId },
          android: { priority: "HIGH", notification: announce ? { sound: "default", icon: "ic_stat_taxibell", color: "#1fa65b" } : { channel_id: "taxibell-rides-v2", sound: "default", icon: "ic_stat_taxibell", color: "#1fa65b" } },
        },
      }),
    });
    if (res.status === 404 || res.status === 400) {
      const txt = await res.text();
      if (txt.includes("UNREGISTERED") || txt.includes("INVALID_ARGUMENT")) {
        await db.from("push_tokens").delete().eq("token", token);
      }
    }
  }
  return new Response("envoy\u00e9");
});
