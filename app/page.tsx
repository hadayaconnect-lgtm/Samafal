"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ComponentType } from "react";
import { ChevronIcon, PinIcon, WheelIcon } from "@/components/Icons";
import { LangSwitcher } from "@/components/TopBar";
import { LogoMark } from "@/components/Logo";
import { Onboarding } from "@/components/Onboarding";
import { StreetMap } from "@/components/StreetMap";
import { useT } from "@/components/LangProvider";
import { useApp } from "@/lib/useApp";
import { SPACE_KEY } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { Key } from "@/lib/i18n";

type Role = {
  href: string;
  title: Key;
  sub: Key;
  Icon: ComponentType<{ className?: string }>;
  main?: boolean;
};

const ROLES: Role[] = [
  { href: "/client", title: "home_client", sub: "home_client_sub", Icon: PinIcon, main: true },
  { href: "/chauffeur", title: "home_driver", sub: "home_driver_sub", Icon: WheelIcon },
  // L'administration reste joignable à l'adresse /admin, mais n'est plus proposée au public.
];

/** Premier lancement : langue, puis « taxi ou chauffeur ». La localisation est demandée ensuite, dans l'espace choisi. */
export default function Home() {
  return <HomeScreen />;
}

function HomeScreen() {
  const { t } = useT();
  const app = useApp();
  const online = app.drivers.filter((d) => d.verified && !d.suspended && d.available).length;
  const router = useRouter();

  // Une personne déjà connectée retrouve directement son espace (client ou chauffeur).
  // Le bouton « retour » des pages ouvre l'accueil avec ?home=1 pour pouvoir le revoir.
  const [checking, setChecking] = useState(true);
  // Premier lancement (jamais passé par le choix langue / rôle) : on affiche l'accueil guidé.
  const [firstRun, setFirstRun] = useState(false);
  // Retour depuis l'écran de connexion (?choose=1) : on rouvre directement « taxi ou chauffeur ».
  const [startStep, setStartStep] = useState<"lang" | "role">("lang");
  // Le logo animé reste visible un court instant à l'ouverture de l'application (une fois par session).
  const [introDone, setIntroDone] = useState(false);
  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem("tb:intro") === "1";
      sessionStorage.setItem("tb:intro", "1");
    } catch {
      /* stockage indisponible */
    }
    if (seen) {
      setIntroDone(true);
      return;
    }
    const id = setTimeout(() => setIntroDone(true), 1600);
    return () => clearTimeout(id);
  }, []);
  // Espace enregistré dans le compte (client ou chauffeur) : il est verrouillé, on ne propose que celui-là.
  const [locked, setLocked] = useState<"client" | "driver" | null>(null);
  // Nom enregistré : affiché à la place de « Je suis chauffeur / client ».
  const [myName, setMyName] = useState<string | null>(null);
  // Accès administrateur caché : 5 touches rapprochées sur « Powered by Hadaya Connect ».
  const taps = useRef({ n: 0, t: 0 });
  function secretTap() {
    const now = Date.now();
    taps.current = { n: now - taps.current.t > 3000 ? 1 : taps.current.n + 1, t: now };
    if (taps.current.n >= 5) {
      taps.current = { n: 0, t: 0 };
      router.push("/admin");
    }
  }
  useEffect(() => {
    let remembered: string | null = null;
    let wantHome = false;
    try {
      wantHome = new URLSearchParams(window.location.search).has("home");
      remembered = wantHome ? null : localStorage.getItem(SPACE_KEY);
    } catch {
      /* stockage indisponible */
    }
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        try {
          const choose = new URLSearchParams(window.location.search).has("choose");
          if (choose) {
            setStartStep("role");
            setFirstRun(true);
          } else if (!wantHome && localStorage.getItem("tb:onboarded") !== "1") setFirstRun(true);
        } catch {
          /* stockage indisponible */
        }
        setChecking(false);
        return;
      }
      const { data: p } = await supabase.from("profiles").select("space, full_name, role").eq("id", data.session.user.id).maybeSingle();
      const row = p as { space?: "client" | "driver" | null; full_name?: string | null; role?: string | null } | null;
      // L'administrateur retrouve directement son tableau de bord.
      if (row?.role === "union" && !wantHome) {
        router.replace("/admin");
        return;
      }
      const s = row?.space ?? null;
      if (s) setLocked(s);
      if (row?.full_name) setMyName(row.full_name);
      const target = s ? (s === "driver" ? "/chauffeur" : "/client") : remembered === "/client" || remembered === "/chauffeur" ? remembered : null;
      if (target && !wantHome) router.replace(target);
      else setChecking(false);
    });
  }, [router]);

  if (checking || !introDone)
    return (
      <div className="relative grid min-h-dvh place-items-center bg-ink" aria-hidden="true">
        <div className="relative grid place-items-center">
          <span className="tb-ring absolute h-48 w-48 rounded-[2.5rem] border-2 border-taxi" />
          <span className="tb-ring tb-ring-2 absolute h-48 w-48 rounded-[2.5rem] border-2 border-taxi" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-512.png" alt="" width={192} height={192} className="tb-logo-in relative h-48 w-48 rounded-[2.5rem]" />
        </div>
        <p className="tb-fade-in absolute inset-x-0 bottom-10 text-center text-xs tracking-wide text-white/60">
          Powered by <span className="font-semibold text-white/85">Hadaya Connect</span>
        </p>
      </div>
    );

  if (firstRun)
    return (
      <Onboarding
        start={startStep}
        onPick={(href) => {
          try {
            localStorage.setItem("tb:onboarded", "1");
          } catch {
            /* stockage indisponible */
          }
          router.push(href);
        }}
      />
    );

  return (
    <div className="relative flex min-h-dvh flex-col bg-white">
      <div className="absolute inset-x-0 top-0 h-[52dvh] overflow-hidden">
        <StreetMap className="h-full w-full" />
      </div>

      <header className="relative z-10 mx-3 mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2 text-ink shadow-[0_8px_24px_rgba(11,58,38,0.16)]">
        <div className="flex items-center gap-2.5">
          <LogoMark size={36} />
          <span className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight">{t("app_name")}</span>
        </div>
        <LangSwitcher />
      </header>

      <main className="relative z-10 mt-[30dvh] flex flex-1 flex-col rounded-t-[2rem] bg-white px-5 pb-6 pt-6 shadow-[0_-14px_40px_rgba(11,58,38,0.16)]">
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5">
          <div className="grid gap-3">
            <p className="font-[family-name:var(--font-display)] text-3xl font-bold leading-tight tracking-tight text-balance">{t("tagline")}</p>
            <div className="flex flex-wrap gap-2">
              {app.ready && (
                <p className="inline-flex w-fit items-center gap-2 rounded-full bg-green-soft px-3 py-1.5 text-sm font-semibold text-green-dark">
                  <span className="h-2.5 w-2.5 rounded-full bg-ok" aria-hidden="true" />
                  {t("online_count", { n: online })}
                </p>
              )}
              <p className="inline-flex w-fit items-center gap-2 rounded-full bg-[#fff3cc] px-3 py-1.5 text-sm font-bold text-[#6b4a00]">
                {t("home_zero")}
              </p>
            </div>
          </div>

          <nav className="grid gap-3">
            {ROLES.filter((r) => !locked || r.href === (locked === "driver" ? "/chauffeur" : "/client")).map(({ href, title, sub, Icon, main }) => (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-4 rounded-3xl p-5 transition active:scale-[0.99] ${
                  main ? "bg-ink text-white shadow-[0_14px_30px_rgba(11,58,38,0.28)]" : "bg-taxi text-[#2b1f00] shadow-[0_14px_30px_rgba(245,182,23,0.35)]"
                }`}
              >
                <span
                  className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${
                    main ? "bg-taxi text-[#3a2a00]" : "bg-ink text-white"
                  }`}
                >
                  <Icon className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-bold">{locked && myName ? myName : t(title)}</span>
                  <span className={`block text-sm ${main ? "text-white/80" : "text-[#2b1f00]/75"}`}>{t(sub)}</span>
                </span>
                <ChevronIcon className="h-5 w-5 shrink-0 rtl:-scale-x-100" />
              </Link>
            ))}
          </nav>

          <div className="mt-auto grid gap-3 pt-4 text-sm text-ink/70">
            <p>{t("live_note")}</p>
            <p className="select-none text-center text-xs text-ink/50" onClick={secretTap}>
              Powered by <span className="font-semibold text-ink/70">Hadaya Connect</span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
