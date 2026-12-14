"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type NewClient = { id: string; name: string; phone: string; at: number };

const KEY = "taxibell-clients-seen";
const POLL_MS = 30000;

const readSeen = (): number => {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
};
const writeSeen = (ts: number) => {
  try {
    localStorage.setItem(KEY, String(ts));
  } catch {
    /* stockage indisponible */
  }
};

const fmtPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 11 && d.startsWith("253") ? `+253 ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}` : p;
};

const ago = (ts: number, now: number) => {
  const m = Math.max(0, Math.round((now - ts) / 60000));
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "hier" : `il y a ${d} jours`;
};

/** Cloche de l'administrateur : nouveaux clients inscrits depuis sa dernière visite. */
export function NewClientsBell() {
  const [list, setList] = useState<NewClient[]>([]);
  const [seen, setSeen] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, phone, created_at")
      .eq("role", "client")
      .or("space.eq.client,space.is.null")
      .order("created_at", { ascending: false })
      .limit(40);
    if (error || !data) return;
    setList(
      data
        .filter((x) => {
          const n = ((x.full_name as string | null) ?? "").trim();
          return n !== "" && n !== "Compte supprimé";
        })
        .map((x) => ({
          id: x.id as string,
          name: ((x.full_name as string | null) ?? "").trim(),
          phone: (x.phone as string | null) ?? "",
          at: new Date(x.created_at as string).getTime(),
        }))
        .slice(0, 15),
    );
    setNow(Date.now());
  }, []);

  useEffect(() => {
    let s = readSeen();
    if (!s) {
      // Première utilisation sur cet appareil : on part de maintenant, sans fausse alerte.
      s = Date.now();
      writeSeen(s);
    }
    setSeen(s);
    void load();
    const id = setInterval(() => void load(), POLL_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const s = seen ?? Number.MAX_SAFE_INTEGER;
  const fresh = list.filter((c) => c.at > s).length;

  const markSeen = () => {
    const ts = Date.now();
    writeSeen(ts);
    setSeen(ts);
  };

  return (
    <div ref={box}>
      <button
        type="button"
        aria-label={fresh > 0 ? `${fresh} nouveau(x) client(s)` : "Nouveaux clients"}
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          void load();
        }}
        className="relative grid h-10 w-10 place-items-center rounded-full border border-line bg-white"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {fresh > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
            {fresh > 99 ? "99+" : fresh}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-[4.9rem] z-50 mx-auto max-w-sm rounded-2xl border border-line bg-white p-3 text-ink shadow-[0_12px_32px_rgba(11,58,38,0.22)]">
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="text-sm font-bold">Nouveaux clients</p>
            {fresh > 0 && (
              <button type="button" className="text-xs font-semibold text-green-dark underline" onClick={markSeen}>
                Tout marquer comme vu
              </button>
            )}
          </div>
          {list.length === 0 ? (
            <p className="py-3 text-sm text-ink/60">Aucun client pour le moment.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {list.map((c) => (
                <li key={c.id} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-mist text-sm font-bold">
                    {(c.name || "?").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{c.name}</span>
                    <span className="block truncate text-xs text-ink/60">
                      {c.phone ? `${fmtPhone(c.phone)} · ` : ""}
                      {ago(c.at, now)}
                    </span>
                  </span>
                  {c.at > s && <span className="flex-none rounded-lg bg-green/15 px-2 py-0.5 text-xs font-bold text-green-dark">Nouveau</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
