"use client";

import { useRouter } from "next/navigation";
import { useT } from "./LangProvider";

/** Bandeau fixe en haut des pages « Conditions » et « Confidentialité » : bouton Retour + titre. */
export function BackBar({ title }: { title: string }) {
  const router = useRouter();
  const { t } = useT();
  function back() {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push("/");
  }
  return (
    <div className="sticky top-0 z-10 -mx-5 -mt-5 mb-1">
      <div className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
        <button type="button" onClick={back} aria-label={t("btn_back")} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-taxi text-[#2b1f00]">
          <svg viewBox="0 0 24 24" className="h-5 w-5 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="min-w-0 truncate text-lg font-bold">{title}</span>
      </div>
      <div className="h-1 bg-taxi" />
    </div>
  );
}
