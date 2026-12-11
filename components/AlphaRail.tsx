"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NAV_H } from "./BottomNav";

export const ALPHA = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"];

/** Lettre d'index d'un nom : A à Z sans accent, sinon « # ». */
export function alphaOf(name: string): string {
  const c = name.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
}

/** Fait défiler jusqu'au titre de lettre (id « alpha-X »). */
export function scrollToLetter(l: string) {
  const el = document.getElementById(`alpha-${l}`);
  if (el) el.scrollIntoView({ block: "start", behavior: "auto" });
}

/**
 * Pastille de lettres collée au bord droit (comme un carnet de contacts).
 * Visible seulement quand la liste repérée par `anchorId` est à l'écran.
 */
export function AlphaRail({ letters, anchorId, onPick }: { letters: Set<string>; anchorId: string; onPick?: (l: string) => void }) {
  const [visible, setVisible] = useState(false);
  const [cur, setCur] = useState<string | null>(null);
  const [bubbleY, setBubbleY] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef(false);

  useEffect(() => {
    const check = () => {
      const el = document.getElementById(anchorId);
      if (!el) return setVisible(false);
      const r = el.getBoundingClientRect();
      setVisible(r.top < window.innerHeight * 0.55 && r.bottom > 140);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [anchorId, letters]);

  const pick = useCallback(
    (clientY: number) => {
      const b = box.current;
      if (!b) return;
      const r = b.getBoundingClientRect();
      const i = Math.min(ALPHA.length - 1, Math.max(0, Math.floor(((clientY - r.top) / r.height) * ALPHA.length)));
      let l = ALPHA[i];
      if (!letters.has(l)) {
        const next = ALPHA.slice(i).find((x) => letters.has(x)) ?? [...ALPHA.slice(0, i)].reverse().find((x) => letters.has(x));
        if (!next) return;
        l = next;
      }
      setCur(l);
      setBubbleY(clientY);
      (onPick ?? scrollToLetter)(l);
    },
    [letters, onPick],
  );

  if (!visible || letters.size === 0) return null;
  return (
    <>
      <div
        ref={box}
        role="group"
        aria-label="Index alphabétique"
        className="fixed right-1 z-30 flex select-none flex-col items-center justify-between rounded-full border border-line bg-white/90 py-1.5 text-[10px] font-bold text-ink/70 shadow-card"
        style={{ top: "7rem", bottom: `calc(${NAV_H} + 0.75rem)`, width: 22, touchAction: "none" }}
        onPointerDown={(e) => {
          drag.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          pick(e.clientY);
        }}
        onPointerMove={(e) => drag.current && pick(e.clientY)}
        onPointerUp={() => {
          drag.current = false;
          setTimeout(() => setCur(null), 400);
        }}
        onPointerCancel={() => {
          drag.current = false;
          setCur(null);
        }}
      >
        {ALPHA.map((l) => (
          <span key={l} className={letters.has(l) ? (cur === l ? "text-green-dark" : "") : "opacity-30"} style={{ lineHeight: 1 }}>
            {l}
          </span>
        ))}
      </div>
      {cur && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed right-12 z-40 grid h-14 w-14 place-items-center rounded-2xl bg-green-dark text-3xl font-extrabold text-white"
          style={{ top: Math.max(80, bubbleY - 28) }}
        >
          {cur}
        </div>
      )}
    </>
  );
}
