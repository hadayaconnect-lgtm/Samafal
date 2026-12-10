"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

/** Administration : corriger le nom d'un client ou d'un chauffeur (ex. numéro écrit à la place du nom). */
export function RenameBox({ id, current, onDone }: { id: string; current: string; onDone: () => void | Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const bad = name.trim().length < 2 || /@/.test(name) || (name.match(/\d/g) ?? []).length >= 4;

  if (!open)
    return (
      <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => setOpen(true)}>
        Modifier le nom
      </button>
    );
  return (
    <form
      className="grid w-full gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (bad) return;
        setBusy(true);
        setErr(false);
        const { error } = await supabase.rpc("admin_set_name", { p_id: id, p_name: name.trim() });
        setBusy(false);
        if (error) {
          setErr(true);
          return;
        }
        setOpen(false);
        await onDone();
      }}
    >
      <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom et prénom" aria-label="Nom et prénom" />
      {err && <p className="text-xs text-bad">Impossible d'enregistrer. Le SQL « migration-clients » est-il lancé ?</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-sm bg-ink text-white" disabled={busy || bad}>
          Enregistrer
        </button>
        <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => setOpen(false)}>
          Annuler
        </button>
      </div>
    </form>
  );
}
