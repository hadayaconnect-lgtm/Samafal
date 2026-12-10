"use client";

import { useState } from "react";
import { requestTaxiPhoto } from "@/lib/store";

/** Administration : redemander la photo du taxi (ex. un visage a été envoyé à la place de la voiture). */
export function RequestTaxiPhoto({ id }: { id: string }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  if (!ask)
    return (
      <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => setAsk(true)}>
        Redemander la photo du taxi
      </button>
    );
  return (
    <div className="grid w-full gap-2 rounded-xl bg-mist p-3 text-sm">
      <p>La photo actuelle sera retirée et le chauffeur devra envoyer une nouvelle photo de son taxi. Continuer ?</p>
      {err && <p className="text-xs text-bad">Impossible. Le SQL « migration-photos » est-il lancé ?</p>}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-sm bg-ink text-white"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(false);
            try {
              await requestTaxiPhoto(id);
              setAsk(false);
            } catch {
              setErr(true);
            }
            setBusy(false);
          }}
        >
          Oui, redemander
        </button>
        <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => setAsk(false)}>
          Annuler
        </button>
      </div>
    </div>
  );
}
