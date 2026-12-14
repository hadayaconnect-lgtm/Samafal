"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { NAV_H } from "./BottomNav";
import { DriverAvatar } from "./Avatar";
import { useApp } from "@/lib/useApp";
import type { LatLng } from "@/lib/geo";
import { isLive } from "@/lib/live";

const TaxiMap = dynamic(() => import("@/components/TaxiMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-mist" />,
});
const AdminMapGL = dynamic(() => import("@/components/AdminMapGL"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-mist" />,
});

const DJIBOUTI: LatLng = { lat: 11.5886, lng: 43.145 };

function ago(ms: number, now: number) {
  if (!ms) return "position inconnue";
  const m = Math.max(0, Math.round((now - ms) / 60000));
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`;
}

/** Carte en direct de l'administrateur : tous les taxis vérifiés, vert / jaune / gris. */
export function AdminMap({ onProfile }: { onProfile: (id: string) => void }) {
  const app = useApp();
  const [now, setNow] = useState(() => Date.now());
  const [showOff, setShowOff] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const rows = useMemo(() => {
    const busy = new Set(app.rides.filter((r) => ["accepted", "arrived", "started"].includes(r.status)).map((r) => r.driverId));
    return app.drivers
      .filter((d) => d.verified && !d.suspended && !d.deleted && d.lat && d.lng)
      .map((d) => {
        const live = isLive(d, now);
        const state: "free" | "busy" | "off" = busy.has(d.id) && live ? "busy" : live ? "free" : "off";
        return { d, state };
      });
  }, [app.drivers, app.rides, now]);

  const count = (s: string) => rows.filter((r) => r.state === s).length;
  const shown = rows.filter((r) => showOff || r.state !== "off");
  const sel = rows.find((r) => r.d.id === selId);

  // Cadrage : une seule fois, sur les taxis visibles au premier chargement (ensuite la carte reste où l'administrateur la met).
  const [focus, setFocus] = useState<LatLng[]>([DJIBOUTI]);
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !app.ready) return;
    const live = rows.filter((r) => r.state !== "off");
    if (live.length === 0) return;
    fitted.current = true;
    setFocus(live.map((r) => ({ lat: r.d.lat, lng: r.d.lng })));
  }, [rows, app.ready]);

  // MapLibre dessine la carte avec WebGL : si le téléphone ne sait pas, on garde l'ancienne carte.
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      setGl(Boolean(c.getContext("webgl2") || c.getContext("webgl")));
    } catch {
      setGl(false);
    }
  }, []);
  const mapDrivers = useMemo(
    () =>
      shown.map(({ d, state }) => ({
        id: d.id,
        lat: d.lat,
        lng: d.lng,
        label: d.name,
        selected: d.id === selId,
        tone: (state === "busy" ? "busy" : state === "off" ? "off" : undefined) as "busy" | "off" | undefined,
      })),
    [shown, selId],
  );

  const chip = "rounded-full px-3 py-1.5 text-xs font-bold shadow-sm";
  const order = { free: 0, busy: 1, off: 2 } as const;
  const list = [...shown].sort((a, b) => order[a.state] - order[b.state] || b.d.seenAt - a.d.seenAt);
  const dot = (st: string) => (st === "free" ? "bg-green" : st === "busy" ? "bg-taxi" : "bg-ink/30");
  const pick = (r: { d: { id: string; lat: number; lng: number } }) => {
    setSelId(r.d.id);
    setFocus([{ lat: r.d.lat, lng: r.d.lng }]);
  };
  return (
    <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-3 overflow-x-hidden p-3" style={{ paddingBottom: `calc(${NAV_H} + 1rem)` }}>
      <div className="flex flex-wrap gap-2">
        <span className={`${chip} bg-green-soft text-green-dark`}>{count("free")} disponibles</span>
        <span className={`${chip} bg-taxi/30 text-[#5a4000]`}>{count("busy")} en course</span>
        <button type="button" aria-pressed={showOff} className={`${chip} border ${showOff ? "border-green bg-white text-green-dark" : "border-line bg-white/90 text-ink/60"}`} onClick={() => setShowOff(!showOff)}>
          {count("off")} hors ligne {showOff ? "· masquer" : "· afficher"}
        </button>
      </div>
      <div className="relative isolate h-[50dvh] min-h-[280px] w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-line">
        {gl === null ? (
          <div className="h-full w-full bg-mist" />
        ) : gl ? (
          <AdminMapGL focus={focus} drivers={mapDrivers} onSelect={setSelId} />
        ) : (
          <TaxiMap satellite focus={focus} drivers={mapDrivers} onSelect={setSelId} />
        )}
      </div>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {list.length === 0 && <li className="rounded-2xl bg-white p-3 text-sm text-ink/60">Aucun taxi à afficher.</li>}
        {list.map((r) => {
          const on = r.d.id === selId;
          return (
            <li key={r.d.id} className={`rounded-2xl border bg-white p-3 ${on ? "border-green" : "border-line"}`}>
              <button type="button" className="flex w-full items-center gap-3 text-start" aria-pressed={on} onClick={() => pick(r)}>
                <DriverAvatar driver={r.d} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {r.d.name} · <span dir="ltr">{r.d.plate}</span>
                  </span>
                  <span className="block text-xs text-ink/70">
                    {r.state === "free" ? "Disponible" : r.state === "busy" ? "En course" : "Hors ligne"} · position {ago(r.d.seenAt, now)}
                  </span>
                </span>
                <span className={`h-3 w-3 flex-none rounded-full ${dot(r.state)}`} aria-hidden="true" />
              </button>
              {on && (
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => onProfile(r.d.id)}>Profil</button>
                  {r.d.phone && (
                    <a className="btn btn-sm border border-line bg-white" href={`tel:${r.d.phone.startsWith("+") ? r.d.phone : `+${r.d.phone.replace(/\D/g, "")}`}`}>Appeler</a>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
