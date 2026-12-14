"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LatLng } from "@/lib/geo";
import type { MapDriver } from "./TaxiMap";

type Props = {
  focus: LatLng[];
  drivers: MapDriver[];
  onSelect?: (id: string) => void;
  /** Hauteur (en px) masquée en bas par la fiche du chauffeur. */
  bottomPad?: number;
};

const TAXI_SVG =
  '<svg viewBox="-17 -32 34 64" width="22" height="42" aria-hidden="true"><ellipse cx="0" cy="2" rx="15" ry="31" fill="#000" opacity=".18"/><rect x="-13" y="-12" width="3" height="6" rx="1" fill="#2c2c2a"/><rect x="10" y="-12" width="3" height="6" rx="1" fill="#2c2c2a"/><path d="M-10 -19 Q-10 -29 0 -29 Q10 -29 10 -19 L11 -8 L11 18 Q11 28 0 28 Q-11 28 -11 18 L-11 -8Z" fill="#1d9e75" stroke="#085041" stroke-width="1"/><path d="M-8 -13 Q0 -17 8 -13 L7 -6 L-7 -6Z" fill="#04342c"/><rect x="-7" y="-6" width="14" height="15" rx="2" fill="#5dcaa5"/><path d="M-7 10 L7 10 L8 17 Q0 19 -8 17Z" fill="#04342c"/><rect x="-4" y="-2" width="8" height="4" rx="1" fill="#f5b617"/><rect x="-5" y="-26" width="3" height="3" rx="1" fill="#fff"/><rect x="2" y="-26" width="3" height="3" rx="1" fill="#fff"/></svg>';

const MODE_KEY = "taxibell-map-mode";

/** Vrai si le téléphone sait dessiner une carte MapLibre (WebGL). */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Carte MapLibre de l'administrateur : plan ou satellite, taxis en direct. */
export default function AdminMapGL({ focus, drivers, onSelect, bottomPad = 0 }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, { marker: maplibregl.Marker; node: HTMLDivElement; arrow: HTMLSpanElement }>());
  const lastPos = useRef(new Map<string, { lat: number; lng: number }>());
  const headings = useRef(new Map<string, number>());
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const first = focus[0] ?? { lat: 11.5886, lng: 43.145 };
  const focusKey = JSON.stringify(focus.map((p) => [Number(p.lat.toFixed(5)), Number(p.lng.toFixed(5))]));
  const pad = Math.round(bottomPad / 40) * 40;

  useEffect(() => {
    if (!el.current || map.current) return;
    let mode: "plan" | "sat" = "plan";
    try {
      if (localStorage.getItem(MODE_KEY) === "sat") mode = "sat";
    } catch {
      /* stockage indisponible */
    }
    const m = new maplibregl.Map({
      container: el.current,
      center: [first.lng, first.lat],
      zoom: 14,
      maxZoom: 19,
      attributionControl: { compact: true },
      style: {
        version: 8,
        sources: {
          plan: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19,
            attribution: "© OpenStreetMap",
          },
          sat: {
            type: "raster",
            tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
            tileSize: 256,
            maxzoom: 18,
            attribution: "Imagery © Esri",
          },
          labels: {
            type: "raster",
            tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"],
            tileSize: 256,
            maxzoom: 18,
          },
        },
        layers: [
          { id: "plan", type: "raster", source: "plan", layout: { visibility: mode === "plan" ? "visible" : "none" } },
          { id: "sat", type: "raster", source: "sat", layout: { visibility: mode === "sat" ? "visible" : "none" } },
          { id: "labels", type: "raster", source: "labels", layout: { visibility: mode === "sat" ? "visible" : "none" } },
        ],
      },
    });
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");

    const switcher: maplibregl.IControl = {
      onAdd() {
        const box = document.createElement("div");
        box.className = "maplibregl-ctrl tx-mode";
        const mk = (label: string) => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = label;
          box.appendChild(b);
          return b;
        };
        const bPlan = mk("Plan");
        const bSat = mk("Satellite");
        const paint = () => {
          bPlan.className = mode === "plan" ? "on" : "";
          bSat.className = mode === "sat" ? "on" : "";
          bPlan.setAttribute("aria-pressed", String(mode === "plan"));
          bSat.setAttribute("aria-pressed", String(mode === "sat"));
        };
        const set = (next: "plan" | "sat") => {
          if (next === mode) return;
          mode = next;
          m.setLayoutProperty("plan", "visibility", mode === "plan" ? "visible" : "none");
          m.setLayoutProperty("sat", "visibility", mode === "sat" ? "visible" : "none");
          m.setLayoutProperty("labels", "visibility", mode === "sat" ? "visible" : "none");
          try {
            localStorage.setItem(MODE_KEY, mode);
          } catch {
            /* stockage indisponible */
          }
          paint();
        };
        bPlan.addEventListener("click", () => set("plan"));
        bSat.addEventListener("click", () => set("sat"));
        paint();
        return box;
      },
      onRemove() {},
    };
    m.addControl(switcher, "top-right");
    map.current = m;
    const nodes = markers.current;
    return () => {
      nodes.forEach((x) => x.marker.remove());
      nodes.clear();
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || focus.length === 0) return;
    const b = new maplibregl.LngLatBounds();
    focus.forEach((p) => b.extend([p.lng, p.lat]));
    m.fitBounds(b, { padding: { top: 76, bottom: pad + 24, left: 28, right: 28 }, maxZoom: 15, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, pad]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const seen = new Set<string>();
    for (const d of drivers) {
      seen.add(d.id);
      const prev = lastPos.current.get(d.id);
      let heading = headings.current.get(d.id) ?? 0;
      if (prev) {
        const dLat = d.lat - prev.lat;
        const dLng = (d.lng - prev.lng) * Math.cos((d.lat * Math.PI) / 180);
        if (Math.hypot(dLat, dLng) > 0.00004) heading = (Math.atan2(dLng, dLat) * 180) / Math.PI;
      }
      headings.current.set(d.id, heading);
      lastPos.current.set(d.id, { lat: d.lat, lng: d.lng });
      let entry = markers.current.get(d.id);
      if (!entry) {
        const node = document.createElement("div");
        const arrow = document.createElement("span");
        arrow.style.cssText = "display:block;line-height:0";
        arrow.innerHTML = TAXI_SVG;
        node.appendChild(arrow);
        node.addEventListener("click", () => onSelectRef.current?.(d.id));
        const marker = new maplibregl.Marker({ element: node }).setLngLat([d.lng, d.lat]).addTo(m);
        entry = { marker, node, arrow };
        markers.current.set(d.id, entry);
      }
      entry.marker.setLngLat([d.lng, d.lat]);
      // On ajoute/retire seulement nos classes : celles de MapLibre (position sur la carte) doivent rester.
      const cl = entry.node.classList;
      cl.add("tx-taxi");
      cl.toggle("tx-taxi--on", Boolean(d.selected));
      cl.toggle("tx-taxi--busy", d.tone === "busy");
      cl.toggle("tx-taxi--off", d.tone === "off");
      entry.node.title = d.label;
      entry.node.style.cursor = "pointer";
      entry.node.style.zIndex = d.selected ? "10" : "1";
      entry.arrow.style.transform = `rotate(${Math.round(heading)}deg)`;
    }
    markers.current.forEach((x, id) => {
      if (!seen.has(id)) {
        x.marker.remove();
        markers.current.delete(id);
      }
    });
  }, [drivers]);

  return <div ref={el} dir="ltr" className="h-full w-full" />;
}
