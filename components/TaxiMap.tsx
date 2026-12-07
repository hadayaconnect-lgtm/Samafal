"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "@/lib/geo";

export type MapDriver = { id: string; lat: number; lng: number; label: string; selected?: boolean; photo?: string | null };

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
};

const TAXI_SVG =
  '<svg viewBox="10 8 280 128" width="50" height="23" aria-hidden="true"><rect x="116" y="12" width="62" height="20" rx="6" fill="#f5b617"/><rect x="140" y="30" width="14" height="6" fill="#0b3a26"/><path d="M18 104 C16 90 24 82 40 78 L82 68 C94 50 112 40 132 40 L176 40 C198 40 214 52 224 68 L258 76 C272 80 280 90 280 104 L280 114 L18 114 Z" fill="#0f5a3a"/><path d="M18 98 C18 90 26 84 40 80 L82 70 L224 70 L258 78 C272 82 280 90 280 100 L18 100 Z" fill="#13724a"/><path d="M18 104 L280 104 L280 114 L18 114 Z" fill="#0b3a26"/><path d="M90 66 C100 52 114 46 132 46 L142 46 L142 66 Z" fill="#17231e"/><path d="M150 46 L176 46 C192 46 204 54 214 66 L150 66 Z" fill="#17231e"/><rect x="142" y="46" width="8" height="20" fill="#0f5a3a"/><path d="M142 70 L142 106 M222 72 L226 106 M96 72 L98 106" stroke="#0b3a26" stroke-width="2" fill="none"/><path d="M24 84 L46 78 L46 90 L24 92 Z" fill="#fff6d6"/><rect x="270" y="84" width="10" height="8" rx="3" fill="#e24b4a"/><circle cx="76" cy="114" r="20" fill="#161616"/><circle cx="76" cy="114" r="11" fill="#c9ccc7"/><circle cx="222" cy="114" r="20" fill="#161616"/><circle cx="222" cy="114" r="11" fill="#c9ccc7"/></svg>';

const PIN_SVG =
  '<svg viewBox="0 0 60 60" width="42" height="42" aria-hidden="true"><path d="M30 57 C18 43 12 35 12 25 A18 18 0 0 1 48 25 C48 35 42 43 30 57 Z" fill="#f5b617" stroke="#fff" stroke-width="3"/><circle cx="30" cy="21" r="5.5" fill="#0b3a26"/><path d="M20.5 35 C22 28 38 28 39.5 35 Z" fill="#0b3a26"/></svg>';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

export default function TaxiMap({ focus, user, dest, userLabel, userKind, destLabel, drivers, onSelect, bottomPad = 0 }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const first = focus[0] ?? { lat: 11.5886, lng: 43.145 };
  const focusKey = JSON.stringify(focus.map((p) => [Number(p.lat.toFixed(5)), Number(p.lng.toFixed(5))]));
  const pad = Math.round(bottomPad / 40) * 40;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false }).setView([first.lat, first.lng], 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    }).addTo(m);
    L.control.zoom({ position: "topright" }).addTo(m);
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
    if (user && dest) {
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
      const marker = L.marker([d.lat, d.lng], {
        icon: L.divIcon({
          className: "",
          html: `<div class="tx-taxi ${d.selected ? "tx-taxi--on" : ""}">${TAXI_SVG}</div>`,
          iconSize: [58, 31],
          iconAnchor: [29, 15],
        }),
        keyboard: false,
        zIndexOffset: d.selected ? 1000 : 0,
      });
      marker.bindTooltip(d.label, { direction: "top", offset: [0, -14] });
      marker.on("click", () => onSelectRef.current?.(d.id));
      marker.addTo(g);
    }
  }, [drivers, user, dest, userLabel, userKind, destLabel]);

  return <div ref={el} dir="ltr" className="h-full w-full" />;
}
