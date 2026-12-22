"use client";

import { useEffect, useRef, useState } from "react";
import { distanceKm, type LatLng } from "./geo";

export type RouteInfo = { coords: [number, number][]; km: number; min: number };

/**
 * Itinéraire sur les routes entre deux points (service gratuit OSRM).
 * Se recalcule si le départ s'éloigne de plus de 80 m (au plus toutes les 10 s) ou si l'arrivée change.
 * En cas d'échec, renvoie null : l'appli garde alors l'estimation à vol d'oiseau.
 */
export function useRoute(from: LatLng | null | undefined, to: LatLng | null | undefined, enabled: boolean): RouteInfo | null {
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const last = useRef<{ from: LatLng; to: LatLng; at: number } | null>(null);

  const ok = enabled && !!from && !!to && Number.isFinite(from.lat) && Number.isFinite(from.lng) && Number.isFinite(to.lat) && Number.isFinite(to.lng);
  const fLat = from?.lat ?? 0;
  const fLng = from?.lng ?? 0;
  const tLat = to?.lat ?? 0;
  const tLng = to?.lng ?? 0;

  useEffect(() => {
    if (!ok) {
      last.current = null;
      setRoute(null);
      return;
    }
    const f = { lat: fLat, lng: fLng };
    const t = { lat: tLat, lng: tLng };
    const prev = last.current;
    if (prev && distanceKm(prev.to, t) < 0.03 && distanceKm(prev.from, f) < 0.08) return;
    if (prev && distanceKm(prev.to, t) < 0.03 && Date.now() - prev.at < 10000) return;
    last.current = { from: f, to: t, at: Date.now() };
    const ctrl = new AbortController();
    const url = `https://router.project-osrm.org/route/v1/driving/${f.lng},${f.lat};${t.lng},${t.lat}?overview=full&geometries=geojson`;
    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("route"))))
      .then((j) => {
        const r = j?.routes?.[0];
        if (!r?.geometry?.coordinates?.length) return;
        setRoute({
          coords: (r.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng] as [number, number]),
          km: r.distance / 1000,
          min: Math.max(1, Math.round(r.duration / 60)),
        });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setRoute(null);
      });
    return () => ctrl.abort();
  }, [ok, fLat, fLng, tLat, tLng]);

  return ok ? route : null;
}
