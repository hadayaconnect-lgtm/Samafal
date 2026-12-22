"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "@/lib/geo";

export type MapDriver = { id: string; lat: number; lng: number; label: string; selected?: boolean; photo?: string | null; tone?: "busy" | "off" };

type Props = {
  /** Points à garder visibles (départ, destination, taxi choisi). */
  focus: LatLng[];
  user?: LatLng | null;
  dest?: LatLng | null;
  /** Textes affichés au-dessus des repères de départ et de destination. */
  userLabel?: string;
  /** « client » : épingle dorée avec une personne ; sinon simple point. */
  userKind?: "client" | "dot";
  destLabel?: string;
  drivers: MapDriver[];
  onSelect?: (id: string) => void;
  /** Hauteur (en px) masquée en bas par la feuille de réservation. */
  bottomPad?: number;
  /** Affiche le bouton Plan / Satellite (réservé pour l'instant à l'administrateur). */
  satellite?: boolean;
  /** Itinéraire sur les routes (tracé + temps et distance). */
  route?: { coords: [number, number][]; km: number; min: number } | null;
};

const TAXI_SVG =
  '<svg viewBox="-17 -32 34 64" width="22" height="42" aria-hidden="true"><ellipse cx="0" cy="2" rx="15" ry="31" fill="#000" opacity=".18"/><rect x="-13" y="-12" width="3" height="6" rx="1" fill="#2c2c2a"/><rect x="10" y="-12" width="3" height="6" rx="1" fill="#2c2c2a"/><path d="M-10 -19 Q-10 -29 0 -29 Q10 -29 10 -19 L11 -8 L11 18 Q11 28 0 28 Q-11 28 -11 18 L-11 -8Z" fill="#1d9e75" stroke="#085041" stroke-width="1"/><path d="M-8 -13 Q0 -17 8 -13 L7 -6 L-7 -6Z" fill="#04342c"/><rect x="-7" y="-6" width="14" height="15" rx="2" fill="#5dcaa5"/><path d="M-7 10 L7 10 L8 17 Q0 19 -8 17Z" fill="#04342c"/><rect x="-4" y="-2" width="8" height="4" rx="1" fill="#f5b617"/><rect x="-5" y="-26" width="3" height="3" rx="1" fill="#fff"/><rect x="2" y="-26" width="3" height="3" rx="1" fill="#fff"/></svg>';

const PIN_SVG =
  '<svg viewBox="0 0 60 60" width="42" height="42" aria-hidden="true"><path d="M30 57 C18 43 12 35 12 25 A18 18 0 0 1 48 25 C48 35 42 43 30 57 Z" fill="#f5b617" stroke="#fff" stroke-width="3"/><circle cx="30" cy="21" r="5.5" fill="#0b3a26"/><path d="M20.5 35 C22 28 38 28 39.5 35 Z" fill="#0b3a26"/></svg>';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

export default function TaxiMap({ focus, user, dest, userLabel, userKind, destLabel, drivers, onSelect, bottomPad = 0, satellite = false, route = null }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const lastPos = useRef(new Map<string, { lat: number; lng: number }>());
  const headings = useRef(new Map<string, number>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const first = focus[0] ?? { lat: 11.5886, lng: 43.145 };
  const focusKey = JSON.stringify(focus.map((p) => [Number(p.lat.toFixed(5)), Number(p.lng.toFixed(5))]));
  const pad = Math.round(bottomPad / 40) * 40;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false }).setView([first.lat, first.lng], 14);
    const plan = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    });
    const sat = L.layerGroup([
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19,
        maxNativeZoom: 18,
        attribution: "Imagery © Esri",
      }),
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19,
        maxNativeZoom: 18,
      }),
    ]);
    let mode: "plan" | "sat" = "plan";
    try {
      if (satellite && localStorage.getItem("taxibell-map-mode") === "sat") mode = "sat";
    } catch {
      /* stockage indisponible */
    }
    (mode === "sat" ? sat : plan).addTo(m);
    L.control.zoom({ position: "topright" }).addTo(m);
    if (satellite) {
    const switcher = new L.Control({ position: "topright" });
    switcher.onAdd = () => {
      const box = L.DomUtil.create("div", "leaflet-bar tx-mode");
      const mk = (id: "plan" | "sat", label: string) => {
        const b = L.DomUtil.create("button", "", box) as HTMLButtonElement;
        b.type = "button";
        b.textContent = label;
        b.dataset.mode = id;
        return b;
      };
      const bPlan = mk("plan", "Plan");
      const bSat = mk("sat", "Satellite");
      const paint = () => {
        bPlan.className = mode === "plan" ? "on" : "";
        bSat.className = mode === "sat" ? "on" : "";
        bPlan.setAttribute("aria-pressed", String(mode === "plan"));
        bSat.setAttribute("aria-pressed", String(mode === "sat"));
      };
      const set = (next: "plan" | "sat") => {
        if (next === mode) return;
        m.removeLayer(mode === "sat" ? sat : plan);
        mode = next;
        (mode === "sat" ? sat : plan).addTo(m);
        try {
          localStorage.setItem("taxibell-map-mode", mode);
        } catch {
          /* stockage indisponible */
        }
        paint();
      };
      L.DomEvent.disableClickPropagation(box);
      L.DomEvent.on(bPlan, "click", () => set("plan"));
      L.DomEvent.on(bSat, "click", () => set("sat"));
      paint();
      return box;
    };
    switcher.addTo(m);
    }
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      layer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || focus.length === 0) return;
    const bounds = L.latLngBounds(focus.map((p) => [p.lat, p.lng] as [number, number]));
    m.fitBounds(bounds, {
      paddingTopLeft: [28, 76],
      paddingBottomRight: [28, pad + 24],
      maxZoom: 15,
      animate: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, pad]);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    if (route && route.coords.length > 1) {
      L.polyline(route.coords, { color: "#fff", weight: 9, opacity: 0.9, interactive: false }).addTo(g);
      L.polyline(route.coords, { color: "#1f7ae0", weight: 5, opacity: 0.95, interactive: false }).addTo(g);
      const mid = route.coords[Math.floor(route.coords.length / 2)];
      const km = route.km < 1 ? `${Math.max(10, Math.round((route.km * 1000) / 10) * 10)} m` : `${route.km.toFixed(1)} km`;
      L.marker(mid, {
        icon: L.divIcon({ className: "", html: `<span class="tx-tag">${route.min} min · ${km}</span>`, iconSize: [0, 0] }),
        interactive: false,
      }).addTo(g);
    } else if (user && dest) {
      L.polyline(
        [
          [user.lat, user.lng],
          [dest.lat, dest.lng],
        ],
        { color: "#0f7a43", weight: 3, opacity: 0.7, dashArray: "6 8", interactive: false },
      ).addTo(g);
    }
    if (user) {
      L.marker([user.lat, user.lng], {
        icon:
          userKind === "client"
            ? L.divIcon({ className: "", html: `<div class="tx-me">${PIN_SVG}</div>${userLabel ? `<span class="tx-tag">${esc(userLabel)}</span>` : ""}`, iconSize: [42, 42], iconAnchor: [21, 40] })
            : L.divIcon({ className: "", html: `<div class="tx-user"></div>${userLabel ? `<span class="tx-tag">${esc(userLabel)}</span>` : ""}`, iconSize: [16, 16], iconAnchor: [8, 8] }),
        interactive: false,
      }).addTo(g);
    }
    if (dest) {
      L.marker([dest.lat, dest.lng], {
        icon: L.divIcon({ className: "", html: `<div class="tx-dest"></div>${destLabel ? `<span class="tx-tag">${esc(destLabel)}</span>` : ""}`, iconSize: [18, 18], iconAnchor: [9, 9] }),
        interactive: false,
      }).addTo(g);
    }
    for (const d of drivers) {
      // Direction du taxi : calculée d'après son dernier déplacement (vers le haut tant qu'il n'a pas bougé).
      const prev = lastPos.current.get(d.id);
      let heading = headings.current.get(d.id) ?? 0;
      if (prev) {
        const dLat = d.lat - prev.lat;
        const dLng = (d.lng - prev.lng) * Math.cos((d.lat * Math.PI) / 180);
        if (Math.hypot(dLat, dLng) > 0.00004) heading = (Math.atan2(dLng, dLat) * 180) / Math.PI;
      }
      headings.current.set(d.id, heading);
      lastPos.current.set(d.id, { lat: d.lat, lng: d.lng });
      const marker = L.marker([d.lat, d.lng], {
        icon: L.divIcon({
          className: "",
          html: `<div class="tx-taxi ${d.selected ? "tx-taxi--on" : ""} ${d.tone ? `tx-taxi--${d.tone}` : ""}"><span style="display:block;line-height:0;transform:rotate(${Math.round(heading)}deg)">${TAXI_SVG}</span></div>`,
          iconSize: [52, 52],
          iconAnchor: [26, 26],
        }),
        keyboard: false,
        zIndexOffset: d.selected ? 1000 : 0,
      });
      marker.bindTooltip(d.label, { direction: "top", offset: [0, -22] });
      marker.on("click", () => onSelectRef.current?.(d.id));
      marker.addTo(g);
    }
  }, [drivers, user, dest, userLabel, userKind, destLabel, route]);

  return <div ref={el} dir="ltr" className="h-full w-full" />;
}
