// Fonction Supabase « tracking-secret » : délivre ou révoque le secret de localisation d'un chauffeur.
//
// - { "action": "start" }  : le chauffeur (connecté, validé) commence à partager sa position.
//                            Un nouveau secret aléatoire est créé, valable 16 h. L'ancien est remplacé.
// - { "action": "revoke" } : le chauffeur arrête. Le secret est supprimé, plus aucun envoi n'est accepté.
//
// Le secret n'est renvoyé qu'une fois, au téléphone. Le serveur n'en garde que l'empreinte SHA-256.
// Déploiement (JWT vérifié, c'est le comportement par défaut) :
//   supabase functions deploy tracking-secret

import { createClient } from "npm:@supabase/supabase-js@2";

const VALID_HOURS = 16;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const sha256Hex = async (text: string) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? serviceKey;

  // Qui appelle ? On lit l'utilisateur à partir de son jeton de connexion.
  const auth = req.headers.get("Authorization") ?? "";
  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: auth } } });
  const { data: u } = await asUser.auth.getUser();
  const uid = u?.user?.id;
  if (!uid) return json({ error: "unauthorized" }, 401);

  let action = "";
  try {
    action = String((await req.json())?.action ?? "");
  } catch {
    return json({ error: "bad_request" }, 400);
  }

  const admin = createClient(url, serviceKey);

  if (action === "revoke") {
    await admin.from("driver_tracking_secrets").delete().eq("driver_id", uid);
    return json({ ok: true });
  }

  if (action !== "start") return json({ error: "bad_action" }, 400);

  // Seul un chauffeur validé peut partager sa position (jamais un client ni un administrateur).
  const { data: d } = await admin.from("drivers").select("id, status").eq("id", uid).maybeSingle();
  if (!d || d.status !== "verified") return json({ error: "not_allowed" }, 403);

  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const secret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const expiresAt = new Date(Date.now() + VALID_HOURS * 3600 * 1000).toISOString();

  const { error } = await admin
    .from("driver_tracking_secrets")
    .upsert({ driver_id: uid, secret_hash: await sha256Hex(secret), expires_at: expiresAt, created_at: new Date().toISOString() });
  if (error) return json({ error: "server" }, 500);

  return json({ secret, expiresAt });
});
