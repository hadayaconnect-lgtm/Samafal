"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LangSwitcher } from "./TopBar";
import { LogoMark } from "./Logo";
import { useT } from "./LangProvider";
import { askNotificationPermission } from "@/lib/push";
import { hasNativeGeo, nativeGeoCheck, openLocationSettings } from "@/lib/geo-native";

type State = "checking" | "ok" | "denied" | "unavailable";

/**
 * Localisation obligatoire (clients et chauffeurs) : tant que la position n'est pas autorisée
 * et disponible, l'application affiche cet écran et ne montre rien d'autre.
 */
export function LocationGate({ children }: { children: ReactNode }) {
  const { t } = useT();
  const [state, setState] = useState<State>("checking");
  // Code technique de la dernière erreur de position (affiché en petit pour le diagnostic).
  const [, setDbg] = useState("");
  // Étape en cours pendant l'écran du logo (petit texte de diagnostic).
  const [, setStep] = useState("");
  const [, setSec] = useState(0);
  const [, setCalls] = useState(0);
  const stateRef = useRef<State>("checking");
  stateRef.current = state;

  // Numéro de la vérification en cours : une vérification plus récente annule les anciennes.
  const run = useRef(0);
  // Vrai dès que l'application est entrée : une panne GPS passagère ne doit pas la bloquer ensuite.
  const entered = useRef(false);

  const check = useCallback(() => {
    // Application Android récente : la position est demandée directement à Android (aucun blocage possible).
    if (hasNativeGeo()) {
      const nid = ++run.current;
      setStep("position (native)");
      setState((s) => (s === "ok" || s === "unavailable" || s === "denied" ? s : "checking"));
      void nativeGeoCheck().then((r) => {
        if (nid !== run.current) return;
        if (r === "ok") {
          entered.current = true;
          setState("ok");
        } else setState(r === "denied" ? "denied" : "unavailable");
      });
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setState("unavailable");
      return;
    }
    const id = ++run.current;
    setStep("position");
    setCalls((c) => c + 1);
    // Une fois l'aide affichée, les nouvelles vérifications se font en silence (pas de retour au logo).
    setState((s) => (s === "ok" || s === "unavailable" || s === "denied" ? s : "checking"));
    // Déjà autorisée : on entre tout de suite, sans attendre le premier point GPS.
    try {
      void navigator.permissions
        ?.query({ name: "geolocation" })
        .then((p) => {
          if (id === run.current && p.state === "granted") {
            entered.current = true;
            setState("ok");
          }
        })
        .catch(() => {});
    } catch {
      /* API indisponible */
    }

    // Juste après « Autoriser », le premier essai échoue souvent (le téléphone n'a pas encore
    // de position) : on réessaie plusieurs fois avant d'afficher « activez la localisation ».
    const MAX = 5;
    const attempt = (n: number) => {
      setStep(`position ${n}/${MAX}`);
      const to = n >= 3 ? 15000 : 8000;
      // Garde-fou : certains téléphones ne répondent jamais (ni succès ni erreur). Sans cela, l'écran
      // du logo resterait affiché indéfiniment. Passé le délai, on réessaie, puis on affiche l'aide.
      let settled = false;
      const watchdog = setTimeout(() => {
        if (settled || id !== run.current) return;
        settled = true;
        // Aucune réponse du téléphone (typiquement : GPS éteint) : on affiche tout de suite l'aide.
        // Le sondage de l'écran d'aide ouvre l'app tout seul dès que la position devient disponible.
        setDbg(`aucune réponse · essai ${n}/${MAX}`);
        setState(entered.current ? "ok" : "unavailable");
      }, to + 2500);
      navigator.geolocation.getCurrentPosition(
        () => {
          clearTimeout(watchdog);
          if (settled && id !== run.current) return;
          settled = true;
          entered.current = true;
          setState("ok");
        },
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(watchdog);
          if (id !== run.current) return;
          const finish = (denied: boolean) => {
            setDbg(`E${err.code} · essai ${n}/${MAX}`);
            // Déjà entré avec la permission accordée : un simple retard du GPS ne ramène pas l'écran de blocage.
            if (!denied && entered.current) return;
            // Permission accordée mais position lente (délai dépassé) : on entre, l'accueil réessaie lui-même.
            if (!denied && err.code === 3) {
              entered.current = true;
              setState("ok");
              return;
            }
            setState(denied ? "denied" : "unavailable");
          };
          const retry = () => {
            if (n < MAX) setTimeout(() => id === run.current && attempt(n + 1), 1500);
            else finish(err.code === 1);
          };
          if (err.code === 1) {
            // « Refusé » : on vérifie la vraie permission avant de conclure.
            try {
              void navigator.permissions
                ?.query({ name: "geolocation" })
                .then((p) => (p.state === "denied" ? finish(true) : retry()))
                .catch(retry);
              if (!navigator.permissions) retry();
            } catch {
              retry();
            }
          } else {
            retry();
          }
        },
        { enableHighAccuracy: n >= 3, timeout: to, maximumAge: 120000 },
      );
    };
    attempt(1);
  }, []);

  // Tout premier écran : on demande d'abord l'autorisation des notifications, puis la position.
  useEffect(() => {
    let off = false;
    // On n'attend jamais plus de 3 secondes la réponse aux notifications : la localisation passe toujours.
    let done = false;
    const next = () => {
      if (done || off) return;
      done = true;
      setStep("notifications terminées");
      check();
    };
    setStep("notifications");
    const timer = setTimeout(next, 3000);
    void askNotificationPermission().then(next, next);
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [check]);

  // Garde-fou global : l'écran du logo ne dure jamais plus de 14 secondes, quoi qu'il arrive.
  useEffect(() => {
    const tick = setInterval(() => setSec((x) => x + 1), 1000);
    const cap = setTimeout(() => {
      if (stateRef.current === "checking") {
        setDbg("délai global 14 s");
        setState("unavailable");
      }
    }, 14000);
    return () => {
      clearInterval(tick);
      clearTimeout(cap);
    };
  }, []);

  // Si l'autorisation change pendant l'utilisation (réglages du téléphone), l'écran s'adapte aussitôt.
  useEffect(() => {
    let status: PermissionStatus | null = null;
    const onChange = () => {
      if (status?.state === "denied") setState("denied");
      else check();
    };
    try {
      void navigator.permissions
        ?.query({ name: "geolocation" })
        .then((s) => {
          status = s;
          s.addEventListener("change", onChange);
        })
        .catch(() => {});
    } catch {
      /* API indisponible */
    }
    return () => status?.removeEventListener("change", onChange);
  }, [check]);

  // Quand l'utilisateur revient des réglages, on revérifie.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (!hasNativeGeo() && (stateRef.current === "unavailable" || stateRef.current === "denied")) {
        try {
          window.location.reload();
          return;
        } catch {
          /* on revérifie simplement */
        }
      }
      check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [check]);

  // Tant que l'écran de blocage est affiché, on revérifie en silence : dès que la position
  // devient disponible (GPS activé, autorisation donnée), l'application s'ouvre toute seule.
  useEffect(() => {
    if (state === "ok") void askNotificationPermission();
  }, [state]);

  useEffect(() => {
    if (state !== "denied" && state !== "unavailable") return;
    let busy = false;
    const timer = setInterval(() => {
      if (hasNativeGeo()) {
        if (busy) return;
        busy = true;
        void nativeGeoCheck()
          .then((r) => {
            if (r === "ok") {
              entered.current = true;
              setState("ok");
            }
          })
          .finally(() => {
            busy = false;
          });
        return;
      }
      if (!("geolocation" in navigator)) return;
      navigator.geolocation.getCurrentPosition(
        () => {
          entered.current = true;
          setState("ok");
        },
        () => {},
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
      );
    }, 3000);
    return () => clearInterval(timer);
  }, [state]);

  if (state === "ok") return <>{children}</>;

  if (state === "checking") {
    return (
      <div className="relative grid min-h-dvh place-items-center bg-ink" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-512.png" alt="" width={192} height={192} className="h-48 w-48 rounded-[2.5rem]" />
        <p className="absolute inset-x-0 bottom-10 text-center text-xs tracking-wide text-white/60">
          Powered by <span className="font-semibold text-white/85">Hadaya Connect</span>
        </p>
      </div>
    );
  }

  const denied = state === "denied";
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] bg-mist text-ink">
      <header className="flex items-center justify-between px-4 py-3">
        <LogoMark size={36} />
        <LangSwitcher />
      </header>
      <div className="mx-auto grid w-full max-w-md content-center gap-4 px-5 pb-10">
        <div className="card grid gap-4 p-6 text-ink">
          <span className="grid h-16 w-16 place-items-center rounded-3xl bg-[#fff3cc] text-3xl" aria-hidden="true">
            📍
          </span>
          <h1 className="text-xl font-bold">{t(denied ? "loc_denied_title" : "loc_off_title")}</h1>
          <p className="text-sm text-ink/80">{t("loc_why")}</p>
          <ol className="grid list-decimal gap-1 ps-5 text-sm text-ink/80">
            <li>{t(denied ? "loc_step_settings" : "loc_step_gps")}</li>
            {denied && <li>{t("loc_step_allow")}</li>}
            <li>{t("loc_step_back")}</li>
          </ol>
          <button
            type="button"
            className="btn btn-taxi"
            onClick={() => {
              // Recharger la page = même effet que rouvrir l'app (le moteur web garde sinon une demande bloquée).
              if (hasNativeGeo()) {
                check();
                return;
              }
              try {
                window.location.reload();
              } catch {
                check();
              }
            }}
          >
            {t("loc_retry")}
          </button>
          {hasNativeGeo() && (
            <button type="button" className="btn btn-ghost" onClick={() => void openLocationSettings(denied)}>
              {t("loc_open_settings")}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
