"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/components/LangProvider";

type D = { name: string; photoUrl: string | null; faceUrl: string | null };

/** Rend son contenu cliquable : un appui ouvre la photo du chauffeur (visage + taxi) en grand. */
export function ZoomPhoto({ driver, children, className = "" }: { driver: D; children: ReactNode; className?: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const has = !!(driver.faceUrl || driver.photoUrl);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!has) return <span className={className}>{children}</span>;

  return (
    <>
      <button type="button" className={`shrink-0 cursor-zoom-in ${className}`} aria-label={driver.name} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        {children}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-black/90 p-4" role="dialog" aria-modal="true" aria-label={driver.name} onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
            <button type="button" aria-label={t("taxi_back")} className="absolute end-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-2xl font-bold leading-none text-white" onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
              ×
            </button>
            {driver.faceUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={driver.faceUrl} alt={driver.name} className={`w-auto max-w-full rounded-2xl object-contain ${driver.photoUrl ? "max-h-[50dvh]" : "max-h-[80dvh]"}`} />
            )}
            {driver.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={driver.photoUrl} alt="" className={`w-auto max-w-full rounded-2xl object-contain ${driver.faceUrl ? "max-h-[30dvh]" : "max-h-[80dvh]"}`} />
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
