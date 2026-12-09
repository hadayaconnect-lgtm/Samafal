"use client";


import { LANGS } from "@/lib/i18n";
import { useT } from "./LangProvider";
import { LogoMark } from "./Logo";

const BADGE: Record<string, string> = { fr: "Fr", en: "En", so: "So", ar: "ع" };

/** Premier lancement : choix de la langue, puis l'accueil (taxi ou chauffeur). */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const { t, lang, setLang } = useT();

  return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-mist px-5 pb-8 pt-14">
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
          <button type="button" className="btn btn-dark w-full" onClick={() => {
              try {
                localStorage.setItem("tb:langok", "1");
              } catch {
                /* stockage indisponible */
              }
              onDone();
            }}>
            {t("continue")}
          </button>
        </div>
      </main>
    );
}
