"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

const CLIENT_MSG = "Besoin d'un taxi ? Ouvrez TaxiBell, indiquez votre destination, proposez votre prix et choisissez un taxi proche. C'est simple et gratuit.";
const DEFAULT_MSG = "Chers chauffeurs, les clients vous attendent sur TaxiBell ! Restez disponibles le plus longtemps possible pour qu'ils vous voient. Mettez-vous en disponible depuis l'appli. Bonne route !";

/** Annonce de l'administrateur : notification sur le téléphone des chauffeurs (même appli fermée). */
export function AnnounceBox() {
  const [msg, setMsg] = useState(DEFAULT_MSG);
  const [audience, setAudience] = useState<"all" | "offline" | "clients">("all");
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState(false);

  const send = async () => {
    setBusy(true);
    setErr(false);
    setResult(null);
    const { data, error } = await supabase.rpc("admin_send_announcement", { p_message: msg, p_audience: audience });
    setBusy(false);
    setAsk(false);
    if (error) {
      setErr(true);
      return;
    }
    setResult(`Annonce envoyée à ${Number(data ?? 0)} ${audience === "clients" ? "client(s)" : "chauffeur(s)"}.`);
  };

  const pill = (on: boolean) => `rounded-full px-3 py-2 text-sm font-semibold ${on ? "bg-green text-white" : "border border-line bg-white"}`;
  return (
    <section className="card grid gap-3 p-4">
      <h2 className="font-bold">Annonces</h2>
      <p className="text-sm text-ink/70">Notification sur leur téléphone, même si l'application est fermée.</p>
      <label className="sr-only" htmlFor="announce-msg">Message</label>
      <textarea
        id="announce-msg"
        className="field min-h-24"
        maxLength={200}
        value={msg}
        onChange={(e) => {
          setMsg(e.target.value);
          setResult(null);
        }}
      />
      <p className="text-end text-xs text-ink/60 tabular-nums">{msg.length} / 200</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={pill(audience === "all")} aria-pressed={audience === "all"} onClick={() => {
            setAudience("all");
            if (msg === CLIENT_MSG) setMsg(DEFAULT_MSG);
          }}>
          Tous les chauffeurs
        </button>
        <button type="button" className={pill(audience === "offline")} aria-pressed={audience === "offline"} onClick={() => {
            setAudience("offline");
            if (msg === CLIENT_MSG) setMsg(DEFAULT_MSG);
          }}>
          Hors ligne seulement
        </button>
        <button
          type="button"
          className={pill(audience === "clients")}
          aria-pressed={audience === "clients"}
          onClick={() => {
            setAudience("clients");
            if (msg === DEFAULT_MSG) setMsg(CLIENT_MSG);
          }}
        >
          Clients
        </button>
      </div>
      {ask ? (
        <div className="grid gap-2 rounded-2xl bg-mist p-3">
          <p className="text-sm font-semibold">Envoyer cette annonce {audience === "all" ? "à tous les chauffeurs vérifiés" : audience === "offline" ? "aux chauffeurs hors ligne" : "à tous les clients"} ?</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void send()}>
              {busy ? "Envoi…" : "Envoyer"}
            </button>
            <button type="button" className="btn btn-sm border border-line bg-white" disabled={busy} onClick={() => setAsk(false)}>
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-primary" disabled={!msg.trim()} onClick={() => setAsk(true)}>
          Envoyer l'annonce
        </button>
      )}
      {result && <p className="text-sm font-semibold text-green-dark" role="status">{result}</p>}
      {err && <p className="text-sm font-semibold text-red-700" role="alert">Envoi impossible. Vérifie que la mise à jour Supabase a été faite.</p>}
    </section>
  );
}
