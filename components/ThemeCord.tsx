"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "./LangProvider";
import type { Theme } from "@/lib/theme";

const PULL = 22; // étirement qui déclenche le changement

/** Petite corde de lampe : on la tire (ou on la touche) pour passer du clair au sombre. */
export function ThemeCord({ theme, onToggle, side = "end", length = 96 }: { theme: Theme; onToggle: () => void; side?: "start" | "end"; length?: number }) {
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const dark = theme === "dark";
  const { t } = useT();
  const [tip, setTip] = useState(false);
  const first = useRef(true);
  // Étiquette de 2 secondes à chaque changement de mode (pas au chargement).
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setTip(true);
    const id = setTimeout(() => setTip(false), 2000);
    return () => clearTimeout(id);
  }, [dark]);

  const up = () => {
    if (start.current === null) return;
    const pulled = drag;
    start.current = null;
    setDrag(0);
    // Un simple toucher compte aussi comme un coup de corde.
    if (pulled >= PULL || pulled < 4) onToggle();
  };

  return (
    <div className={`tb-sway pointer-events-none fixed ${side === "start" ? "start-[5px]" : "end-[5px]"} top-0 z-[60] flex flex-col items-center`} style={{ width: 28 }}>
      <span
        aria-hidden="true"
        className="block w-[2px] rounded-full"
        style={{
          height: length + drag,
          background: dark ? "#8a998f" : "#6b7a70",
          transition: drag ? "none" : "height 0.35s cubic-bezier(.3,1.8,.5,1)",
        }}
      />
      {tip && (
        <span
          role="status"
          className="pointer-events-none absolute end-full me-2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold shadow-md"
          style={{ top: length + drag - 4, background: dark ? "#f5b617" : "#0e3b2a", color: dark ? "#0e3b2a" : "#fff" }}
        >
          {dark ? t("theme_on") : t("theme_off")}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-label={dark ? "Mode clair" : "Mode sombre"}
        className="pointer-events-auto -mt-px grid h-7 w-7 touch-none place-items-center rounded-full"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = e.clientY;
        }}
        onPointerMove={(e) => {
          if (start.current === null) return;
          setDrag(Math.max(0, Math.min(34, e.clientY - start.current)));
        }}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = null;
          setDrag(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
          <path d="M8 9a4 4 0 0 1 8 0c0 2-1.4 2.8-1.9 4.2h-4.2C9.4 11.8 8 11 8 9z" fill={dark ? "#3a4540" : "#f5b617"} stroke={dark ? "#6b7a70" : "#b8860b"} strokeWidth="1.3" />
          <rect x="9.8" y="13.6" width="4.4" height="3" rx="1" fill={dark ? "#556" : "#8a6a10"} />
          {!dark && <path d="M12 2.2v1.2M5 5l.9.9M19 5l-.9.9M3 10h1.2M19.8 10H21" stroke="#f5b617" strokeWidth="1.3" strokeLinecap="round" />}
        </svg>
      </button>
    </div>
  );
}
