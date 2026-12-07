"use client";

import { useState, type ComponentType } from "react";
import { LANGS } from "@/lib/i18n";
import { useT } from "./LangProvider";
import { LogoMark } from "./Logo";
import { ChevronIcon, PinIcon, WheelIcon } from "./Icons";

const BADGE: Record<string, string> = { fr: "Fr", en: "En", so: "So", ar: "ع" };

/** Premier lancement : 1) choix de la langue, 2) « taxi » ou « chauffeur ». Une seule question par écran. */
export function Onboarding({ onPick, start = "lang" }: { onPick: (href: "/client" | "/chauffeur") => void; start?: "lang" | "role" }) {
  const { t, lang, setLang } = useT();
  const [step, setStep] = useState<"lang" | "role">(start);

  const dots = (n: number) => (
    <div className="mb-6 flex gap-1.5" aria-hidden="true">
      {[0, 1].map((i) => (
        <span key={i} className={`h-1.5 rounded-full ${i === n ? "w-7 bg-ink" : "w-1.5 bg-line"}`} />
      ))}
    </div>
  );

  if (step === "lang")
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-mist px-5 pb-8 pt-14">
        {dots(0)}
        <LogoMark size={56} />
        <h1 className="mt-6 text-3xl font-bold leading-tight">{t("onb_lang_title")}</h1>
        <p className="mb-6 mt-2 text-sm text-ink/70" dir="ltr">Language · Luuqadda · اللغة</p>
        <div className="grid gap-3" role="radiogroup" aria-label={t("language")}>
          {LANGS.map((l) => {
            const on = l.id === lang;
            return (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setLang(l.id)}
                className={`flex items-center gap-4 rounded-3xl bg-white p-4 text-start transition ${on ? "border-2 border-ink" : "border border-line"}`}
              >
                <span className={`grid h-11 w-11 place-items-center rounded-2xl font-bold ${on ? "bg-ink text-white" : "bg-green-soft text-ink"}`}>{BADGE[l.id] ?? l.id}</span>
                <span className="flex-1 text-lg font-semibold">{l.label}</span>
                {on && <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-sm text-white" aria-hidden="true">✓</span>}
              </button>
            );
          })}
        </div>
        <div className="mt-auto pt-8">
          <button type="button" className="btn btn-dark w-full" onClick={() => setStep("role")}>
            {t("continue")}
          </button>
        </div>
      </main>
    );

  const roles: { href: "/client" | "/chauffeur"; title: "home_client" | "home_driver"; sub: "home_client_sub" | "home_driver_sub"; Icon: ComponentType<{ className?: string }>; main: boolean }[] = [
    { href: "/client", title: "home_client", sub: "home_client_sub", Icon: PinIcon, main: true },
    { href: "/chauffeur", title: "home_driver", sub: "home_driver_sub", Icon: WheelIcon, main: false },
  ];
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-mist px-5 pb-8 pt-14">
      {dots(1)}
      <h1 className="text-3xl font-bold leading-tight">{t("onb_role_title")}</h1>
      <p className="mb-7 mt-2 text-sm text-ink/70">{t("onb_role_hint")}</p>
      <div className="grid gap-3.5">
        {roles.map(({ href, title, sub, Icon, main }) => (
          <button
            key={href}
            type="button"
            onClick={() => onPick(href)}
            className={`flex items-center gap-4 rounded-3xl p-5 text-start transition active:scale-[0.99] ${
              main ? "bg-ink text-white shadow-[0_14px_30px_rgba(11,58,38,0.28)]" : "bg-taxi text-[#2b1f00] shadow-[0_14px_30px_rgba(245,182,23,0.35)]"
            }`}
          >
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${main ? "bg-taxi text-[#3a2a00]" : "bg-ink text-white"}`}>
              <Icon className="h-7 w-7" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold">{t(title)}</span>
              <span className={`block text-sm ${main ? "text-white/80" : "text-[#2b1f00]/75"}`}>{t(sub)}</span>
            </span>
            <ChevronIcon className="h-5 w-5 shrink-0 rtl:-scale-x-100" />
          </button>
        ))}
      </div>
      <button type="button" className="mt-auto pt-8 text-center text-sm font-semibold text-ink/60" onClick={() => setStep("lang")}>
        {t("btn_back")}
      </button>
    </main>
  );
}
