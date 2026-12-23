"use client";

import { useState, type ReactNode } from "react";
import { LANGS, type Lang } from "@/lib/i18n";
import { signOut } from "@/lib/auth";
import { deleteMyAccount } from "@/lib/store";
import { HELP_PHONE, HELP_PHONE_LABEL, UNION_PHONE, UNION_PHONE_LABEL } from "@/lib/config";
import { useT } from "./LangProvider";
import { SavedAddresses } from "./SavedAddresses";
import { PI } from "./ProfileIcons";

export type NavTab<T extends string> = { id: T; label: string; icon: ReactNode };

/** Hauteur de la barre (utile pour décaler le contenu). */
export const NAV_H = "calc(4.5rem + env(safe-area-inset-bottom))";

export function BottomNav<T extends string>({ tabs, active, onChange, glass = false }: { tabs: NavTab<T>[]; active: T; onChange: (id: T) => void; glass?: boolean }) {
  if (glass) {
    // Barre flottante « en verre » : fond translucide, pastille jaune qui glisse d'un onglet à l'autre.
    const idx = Math.max(0, tabs.findIndex((tb) => tb.id === active));
    const w = 100 / tabs.length;
    return (
      <nav
        aria-label="Navigation"
        className="nav-glass fixed inset-x-3 z-30 mx-auto flex max-w-xl items-stretch rounded-full"
        style={{ height: 64, bottom: "calc(8px + env(safe-area-inset-bottom))" }}
      >
        <span
          aria-hidden="true"
          className="nav-glass-ind pointer-events-none absolute inset-y-0 start-0 flex justify-center"
          style={{ width: `${w}%`, transform: `translateX(${idx * 100}%)` }}
        >
          <span className="nav-glass-glow" />
          <span className="nav-glass-dot" />
        </span>
        {tabs.map((tb) => {
          const on = tb.id === active;
          return (
            <button
              key={tb.id}
              type="button"
              aria-current={on ? "page" : undefined}
              onClick={() => onChange(tb.id)}
              className={`relative z-10 flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${on ? "nav-glass-on font-bold" : "nav-glass-off"}`}
            >
              <span className="grid h-7 w-12 place-items-center">{tb.icon}</span>
              {tb.label}
            </button>
          );
        })}
      </nav>
    );
  }
  return (
    <nav
      aria-label="Navigation"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-xl items-stretch justify-around rounded-t-[1.75rem] border-t border-line bg-white px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_rgba(11,58,38,0.10)]"
      style={{ height: NAV_H }}
    >
      {tabs.map((tb) => {
        const on = tb.id === active;
        return (
          <button
            key={tb.id}
            type="button"
            aria-current={on ? "page" : undefined}
            onClick={() => onChange(tb.id)}
            className={`flex flex-1 flex-col items-center justify-center gap-1 text-xs ${on ? "font-bold text-ink" : "text-ink/60"}`}
          >
            <span className={`grid h-8 w-12 place-items-center rounded-2xl transition ${on ? "bg-taxi text-[#2b1f00]" : ""}`}>{tb.icon}</span>
            {tb.label}
          </button>
        );
      })}
    </nav>
  );
}

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
export const NavIcons = {
  home: svg(<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" />),
  history: svg(<path d="M3 12a9 9 0 109-9M3 4v5h5M12 7v5l3 2" />),
  profile: svg(<path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6" />),
  calendar: svg(<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />),
  users: svg(<path d="M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20c0-3.5 3-5 7-5s7 1.5 7 5M17 4.5a3.5 3.5 0 010 6.5M19 15c2 .5 3 2 3 5" />),
  car: svg(<path d="M5 16l1.5-5h11L19 16M4 16h16v3H4zM7 19v1.5M17 19v1.5" />),
  map: svg(<path d="M12 21s-6-5.5-6-11a6 6 0 0112 0c0 5.5-6 11-6 11zM12 12a2 2 0 100-4 2 2 0 000 4z" />),
  chart: svg(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  gear: svg(<path d="M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-3-2 .6-1.5-1L15 5h-3l-.5 2.6-1.5 1L8 8 6 11l2 1v1l-2 1 2 3 2-.6 1.5 1L12 19h3l.5-2.6 1.5-1 2 .6 2-3-2-1z" />),
};

/** Langue + déconnexion : contenu des onglets « Profil » et « Réglages ». */
export function SettingsPanel({ who, hideDelete, addresses }: { who?: { name: string | null; phone: string | null; email: string | null; role: string }; hideDelete?: boolean; addresses?: boolean }) {
  const { lang, setLang, t } = useT();
  const [ask, setAsk] = useState(false);
  const [askDel, setAskDel] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState(false);
  return (
    <div className="grid gap-3">
      {who && (
        <div className="grid justify-items-center gap-1 py-2 text-center">
          <span className="grid h-24 w-24 place-items-center rounded-full border-4 border-taxi bg-green text-4xl font-extrabold text-taxi" aria-hidden="true">
            {(who.name ?? "?").trim().charAt(0).toUpperCase()}
          </span>
          <p className="mt-1 max-w-full truncate text-2xl font-extrabold">{who.name ?? "—"}</p>
          <p className="chip chip-ok w-fit">{who.role}</p>
          {who.phone && <p className="max-w-full truncate text-sm text-ink/70" dir="ltr">{who.phone}</p>}
          {who.email && <p className="max-w-full truncate text-sm text-ink/70" dir="ltr">{who.email}</p>}
        </div>
      )}
      <section className="grid gap-2" aria-label={t("prof_appearance")}>
        <h2 className="text-sm font-extrabold">{t("prof_appearance")}</h2>
        <div className="card flex items-center gap-3 border-s-4 border-s-taxi p-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-green-soft text-green-dark" aria-hidden="true"><PI.globe /></span>
          <label className="font-bold" htmlFor="nav-lang">{t("language")}</label>
          <select id="nav-lang" className="field ms-auto w-auto min-w-0 flex-1" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
        </div>
      </section>
      {addresses && <SavedAddresses />}
      <>
      <div className="card border-s-4 border-s-taxi px-4 py-2">
        <p className="pt-2 text-xs font-bold uppercase tracking-wide text-ink/60">{t("help_title")}</p>
          <a className="flex items-center gap-3 border-t border-line py-3 first:border-t-0" href={`https://wa.me/${HELP_PHONE.replace("+", "")}`} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/whatsapp.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-lg" aria-hidden="true" />
            <span className="flex-1 font-semibold">{t("help_whatsapp")}</span>
            <span className="text-ink/40" aria-hidden="true">›</span>
          </a>
          <a className="flex items-center gap-3 border-t border-line py-3 first:border-t-0" href={`tel:${HELP_PHONE}`}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-green-soft text-green-dark" aria-hidden="true"><PI.phone className="h-5 w-5" /></span>
            <span className="flex-1 font-semibold">{`${t("help_call")} · ${HELP_PHONE_LABEL}`}</span>
            <span className="text-ink/40" aria-hidden="true">›</span>
          </a>
      </div>
      <div className="card border-s-4 border-s-taxi px-4 py-2">
        <p className="pt-2 text-xs font-bold uppercase tracking-wide text-ink/60">{t("union_president")}</p>
          <a className="flex items-center gap-3 border-t border-line py-3 first:border-t-0" href={`https://wa.me/${UNION_PHONE.replace("+", "")}`} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/whatsapp.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-lg" aria-hidden="true" />
            <span className="flex-1 font-semibold">{t("help_whatsapp")}</span>
            <span className="text-ink/40" aria-hidden="true">›</span>
          </a>
          <a className="flex items-center gap-3 border-t border-line py-3 first:border-t-0" href={`tel:${UNION_PHONE}`}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-green-soft text-green-dark" aria-hidden="true"><PI.phone className="h-5 w-5" /></span>
            <span className="flex-1 font-semibold" dir="ltr">{`${t("help_call")} · ${UNION_PHONE_LABEL}`}</span>
            <span className="text-ink/40" aria-hidden="true">›</span>
          </a>
      </div>
      </>
      <div className="card border-s-4 border-s-taxi px-4 py-2">
        <p className="pt-2 text-xs font-bold uppercase tracking-wide text-ink/60">{t("about_title")}</p>
          <a className="flex items-center gap-3 border-t border-line py-3 first:border-t-0" href={"/conditions"} target="_blank" rel="noopener noreferrer">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-green-soft text-green-dark" aria-hidden="true"><PI.doc className="h-5 w-5" /></span>
            <span className="flex-1 font-semibold">{t("about_terms")}</span>
            <span className="text-ink/40" aria-hidden="true">›</span>
          </a>
          <a className="flex items-center gap-3 border-t border-line py-3 first:border-t-0" href={"/confidentialite"} target="_blank" rel="noopener noreferrer">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-green-soft text-green-dark" aria-hidden="true"><PI.lock className="h-5 w-5" /></span>
            <span className="flex-1 font-semibold">{t("about_privacy")}</span>
            <span className="text-ink/40" aria-hidden="true">›</span>
          </a>
        <p className="border-t border-line py-3 text-sm text-ink/60">TaxiBell · {t("about_version")} 2.4</p>
      </div>
      {!hideDelete &&
        (askDel ? (
          <div className="card grid gap-2 border-2 border-bad p-4">
            <p className="font-bold text-bad">{t("del_title")}</p>
            <p className="text-sm">{t("del_text")}</p>
            {delErr && <p className="text-sm text-bad">{t("register_error")}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setAskDel(false)} disabled={delBusy}>{t("switch_no")}</button>
              <button
                type="button"
                className="btn bg-bad text-white"
                disabled={delBusy}
                onClick={async () => {
                  setDelBusy(true);
                  setDelErr(false);
                  try {
                    await deleteMyAccount();
                    await signOut();
                  } catch {
                    setDelErr(true);
                    setDelBusy(false);
                  }
                }}
              >
                {t("del_yes")}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost gap-2 text-bad" onClick={() => setAskDel(true)}>
            <PI.trash className="h-4 w-4" /> {t("del_account")}
          </button>
        ))}
      {ask ? (
        <div className="card grid gap-2 p-4">
          <p className="text-sm">{t("switch_confirm")}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setAsk(false)}>{t("switch_no")}</button>
            <button type="button" className="btn btn-ghost text-bad" onClick={() => void signOut()}>{t("switch_yes")}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="mx-auto mt-6 p-2 text-xs text-ink/50 underline" onClick={() => setAsk(true)}>
          {t("switch_account")}
        </button>
      )}
    </div>
  );
}
