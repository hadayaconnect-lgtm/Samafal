"use client";

import type { ReactNode } from "react";
import { LANGS, type Lang } from "@/lib/i18n";
import { LogoMark } from "./Logo";
import { useT } from "./LangProvider";

export function LangSwitcher() {
  const { lang, setLang, t } = useT();
  return (
    <select
      aria-label={t("language")}
      value={lang}
      onChange={(e) => setLang(e.target.value as Lang)}
      className="rounded-xl border border-current/25 bg-transparent px-2.5 py-2 text-sm font-semibold"
    >
      {LANGS.map((l) => (
        <option key={l.id} value={l.id} className="text-ink">
          {l.label}
        </option>
      ))}
    </select>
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
