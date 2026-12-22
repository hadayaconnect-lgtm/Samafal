"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { LANGS, type Lang } from "@/lib/i18n";
import { LogoMark } from "./Logo";
import { useT } from "./LangProvider";

export function LangSwitcher() {
  const { lang, setLang, t } = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={t("language")}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-1.5 rounded-full bg-current/10 px-3 text-sm font-bold uppercase"
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
        {lang}
      </button>
      {open && (
        <ul role="listbox" className="absolute end-0 top-full z-50 mt-2 w-40 rounded-2xl border border-line bg-white p-1 text-ink shadow-[0_8px_24px_rgba(11,58,38,0.18)]">
          {LANGS.map((l) => (
            <li key={l.id} role="option" aria-selected={l.id === lang}>
              <button
                type="button"
                onClick={() => {
                  setLang(l.id as Lang);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-start text-sm font-semibold ${
                  l.id === lang ? "bg-green-soft text-green-dark" : ""
                }`}
              >
                {l.label}
                {l.id === lang && <span aria-hidden="true">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TopBar({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2 text-ink shadow-[0_8px_24px_rgba(11,58,38,0.16)]">
      <div className="flex min-w-0 items-center gap-3">
        <LogoMark size={34} />
        <h1 className="truncate text-base font-bold">{title}</h1>
      </div>
      <div className="flex items-center gap-2">
        {right}
        <LangSwitcher />
      </div>
    </header>
  );
}
