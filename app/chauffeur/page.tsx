"use client";

import { useRoute } from "@/lib/useRoute";
import { useBackStack } from "@/lib/useBackStack";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Avatar, DriverAvatar } from "@/components/Avatar";
import { DriverForm } from "@/components/DriverForm";
import { PhotoPicker } from "@/components/PhotoPicker";
import { ChevronIcon, PhoneIcon } from "@/components/Icons";
import { PI } from "@/components/ProfileIcons";
import { ClientStars } from "@/components/Rating";
import { HowButton } from "@/components/HowItWorks";
import { RideHistory } from "@/components/RideHistory";
import { useT } from "@/components/LangProvider";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavIcons, NAV_H, SettingsPanel } from "@/components/BottomNav";
import { AuthGate } from "@/components/AuthGate";
import { LocationGate } from "@/components/LocationGate";
import { createPortal } from "react-dom";
import { signOut } from "@/lib/auth";
import {
  acceptTrackingInfo,
  nativeTrackingAvailable,
  openTrackingSettings,
  startNativeTracking,
  stopNativeTracking,
  trackingInfoAccepted,
} from "@/lib/tracking";
import { confirmPaid, patchDriver, registerDriver, setFacePhoto, setRideStatus, setTaxiPhoto, uploadTaxiPhoto } from "@/lib/store";
import { useAct, useApp } from "@/lib/useApp";
import { setOfflineReminder } from "@/lib/reminder";
import { useRideAlerts } from "@/lib/useRideAlerts";
import { fmtDateTime, fmtNum, PLAN_WINDOW_MS } from "@/lib/pricing";
import { zoneCoords } from "@/lib/zones";
import { roadKm } from "@/lib/geo";
import type { Driver, Ride } from "@/lib/types";
import { telHref, prettyPhone, intlPhone } from "@/lib/phone";

const TaxiMap = dynamic(() => import("@/components/TaxiMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-mist" />,
});

const isToday = (ts: number) => new Date(ts).toDateString() === new Date().toDateString();
const tel = (p: string) => telHref(p);

export default function ChauffeurPage() {
  const { t } = useT();
  // Connexion par e-mail uniquement. Accès SMS de démonstration pour les examinateurs : /chauffeur?demo=1.
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(new URLSearchParams(window.location.search).has("demo"));
  }, []);
  return (
    <LocationGate>
      <AuthGate title={t("driver_title")} space="driver" methods={["phone"]}>
        {(me) => <Inner meId={me.id} name={me.full_name ?? ""} phone={me.phone ?? ""} />}
      </AuthGate>
    </LocationGate>
  );
}

function Inner({ meId, name, phone }: { meId: string; name: string; phone: string }) {
  const { t } = useT();
  const app = useApp();
  const driver = app.drivers.find((d) => d.id === meId);
  const [regTab, setRegTab] = useState<"register" | "profile">("register");

  return (
    <div className="min-h-dvh" style={{ paddingBottom: NAV_H }}>
      <TopBar title={t("driver_title")} right={<HowButton role="driver" />} />
      <main className="mx-auto grid max-w-xl gap-4 p-4">
        {!app.ready ? (
          <p>{t("loading")}</p>
        ) : driver ? (
          driver.photoUrl ? <Dashboard driver={driver} /> : <PhotoStep driver={driver} />
        ) : regTab === "profile" ? (
          <>
            <h2 className="text-lg font-bold">{t("nav_profile")}</h2>
            <SettingsPanel who={{ name, phone, email: "", role: t("role_driver") }} />
          </>
        ) : (
          <section className="card grid gap-3 p-4">
            <h2 className="text-lg font-bold">{t("register")}</h2>
            <p className="text-sm text-ink/70">{t("register_note")}</p>
            <DriverForm submitKey="register_btn" onSubmit={registerDriver} initial={{ name, phone }} />
            <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={() => void signOut()}>
              {t("auth_logout")}
            </button>
          </section>
        )}
      </main>
      {app.ready && !driver && (
        <BottomNav
          active={regTab}
          onChange={setRegTab}
          tabs={[
            { id: "register", label: t("register"), icon: NavIcons.car },
            { id: "profile", label: t("nav_profile"), icon: NavIcons.profile },
          ]}
        />
      )}
    </div>
  );
}

/** Ajout ou changement de la photo du taxi (obligatoire pour continuer si elle manque). */
function PhotoStep({ driver, onDone, kind = "taxi" }: { driver: Driver; onDone?: () => void; kind?: "taxi" | "face" }) {
  const { t } = useT();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <section className="card grid gap-3 p-4">
      {kind === "taxi" && !onDone && !driver.photoUrl && driver.joinedAt < Date.now() - 60000 && <p className="rounded-xl bg-taxi/20 p-3 text-sm">{t("taxi_photo_redo")}</p>}
      <PhotoPicker blob={blob} onChange={setBlob} kind={kind} />
      {error && <p className="text-sm text-bad">{t("register_error")}</p>}
      <button
        type="button"
        className="btn btn-primary"
        disabled={!blob || busy}
        onClick={async () => {
          if (!blob) return;
          setBusy(true);
          setError(false);
          try {
            const url = await uploadTaxiPhoto(blob, kind);
            if (kind === "face") await setFacePhoto(driver.id, url);
            else await setTaxiPhoto(driver.id, url);
            onDone?.();
          } catch {
            setError(true);
          }
          setBusy(false);
        }}
      >
        {t(kind === "face" ? "face_photo_save" : "taxi_photo_save")}
      </button>
      {onDone ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>{t("switch_no")}</button>
      ) : (
        <button type="button" className="btn btn-ghost btn-sm w-fit justify-self-center" onClick={() => void signOut()}>{t("switch_account")}</button>
      )}
    </section>
  );
}

function RideLine({ ride }: { ride: Ride }) {
  const { t, lang } = useT();
  return (
    <p className="flex flex-wrap items-center gap-x-2 rounded-2xl bg-mist p-3 text-sm">
      {ride.scheduledAt !== null && (
        <span className="w-full rounded-lg bg-taxi px-2 py-1 text-sm font-bold text-ink">{t("sched_for", { date: fmtDateTime(ride.scheduledAt, lang) })}</span>
      )}
      {ride.kind === "sambil" && (
        <span className="w-full rounded-lg bg-green-soft px-2 py-1 text-sm font-bold text-green-dark">📦 {t("sambil_tag")} · {ride.parcel}</span>
      )}
      <strong>{ride.pickupText || t(`zone_${ride.pickupZone}`)}</strong>
      <ChevronIcon className="h-4 w-4 text-ink/50 rtl:-scale-x-100" />
      <strong>{ride.destText || t(`zone_${ride.destZone}`)}</strong>
      <span className="ms-auto text-base font-bold tabular-nums">
        {fmtNum(ride.price)} {t("currency")}
      </span>
      <span className="chip w-full sm:w-auto">{t(ride.payment === "cash" ? "pay_cash" : "pay_mobile")}{ride.payOperator ? ` · ${ride.payOperator}` : ""}</span>
      <span className="w-full text-xs text-ink/60">{t("offer_from_client")}</span>
    </p>
  );
}

type Dest = { lat: number; lng: number } | string;
const mapsDir = (from: { lat: number; lng: number } | null, to: Dest) =>
  `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ""}&destination=${
    typeof to === "string" ? encodeURIComponent(`${to}, Djibouti`) : `${to.lat},${to.lng}`
  }&travelmode=driving`;

function RouteLinks({ ride }: { ride: Ride }) {
  const { t } = useT();
  const dest: Dest = ride.destText || zoneCoords(ride.destZone);
  return (
    <div className="grid grid-cols-2 gap-2">
      <a className="btn btn-ghost btn-sm" href={mapsDir(null, ride.pickup)} target="_blank" rel="noopener noreferrer">
        {t("route_to_client")}
      </a>
      <a className="btn btn-ghost btn-sm" href={mapsDir(ride.pickup, dest)} target="_blank" rel="noopener noreferrer">
        {t("route_to_dest")}
      </a>
    </div>
  );
}

function Dashboard({ driver }: { driver: Driver }) {
  const { t, lang } = useT();
  const app = useApp();
  const act = useAct();
  const [tab, setTab] = useState<"rides" | "history" | "profile">("rides");
  useBackStack(tab !== "rides" ? 1 : 0, () => setTab("rides"));
  useRideAlerts("driver", driver.id);

  const canWork = driver.verified && !driver.suspended;
  const mine = app.rides.filter((r) => r.driverId === driver.id);
  const requests = mine.filter((r) => r.status === "requested");
  // Un rendez-vous accepté reste « planifié » jusqu'à une heure avant l'heure prévue.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  const isPlanned = (r: Ride) => r.scheduledAt !== null && r.status === "accepted" && r.scheduledAt - nowMs >= PLAN_WINDOW_MS;
  const planned = mine.filter(isPlanned).sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0));
  const active = mine.find((r) => (r.status === "accepted" || r.status === "arrived" || r.status === "started") && !isPlanned(r));
  const doneToday = mine.filter((r) => r.status === "completed" && isToday(r.updatedAt));
  const earnings = doneToday.reduce((sum, r) => sum + r.price, 0);
  const toConfirm = mine.filter((r) => r.status === "completed" && r.payment === "mobile" && r.payStatus !== "confirmed");

  // Partage de position GPS tant que le chauffeur est disponible ou en course.
  const tracking = driver.available || Boolean(active);

  // Application Android récente : service GPS natif (reste actif écran verrouillé). Sinon, ancien suivi ci-dessous.
  const [bg, setBg] = useState<"idle" | "on" | "denied">("idle");
  const [showInfo, setShowInfo] = useState(false);
  useEffect(() => {
    if (!nativeTrackingAvailable()) return;
    if (!tracking) {
      setBg("idle");
      void stopNativeTracking();
      return;
    }
    let alive = true;
    void startNativeTracking(
      driver.id,
      { title: t("bg_notif_title"), message: t("bg_notif_text") },
      () => alive && setBg("denied"),
    ).then((r) => {
      if (alive) setBg(r === "on" ? "on" : r === "denied" ? "denied" : "idle");
    });
    return () => {
      alive = false; // on ne coupe PAS le service natif ici : il doit continuer quand l'application se ferme
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver.id, tracking]);

  useEffect(() => {
    if (!tracking || bg === "on" || !("geolocation" in navigator)) return;
    let last = 0;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        const now = Date.now();
        if (now - last < 5000) return;
        last = now;
        patchDriver(driver.id, { lat: p.coords.latitude, lng: p.coords.longitude }).catch(() => {});
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [driver.id, tracking, bg]);

  // Signe de vie : même immobile, l'appli ouverte rafraîchit la position toutes les 2 minutes
  // (sinon le chauffeur serait vu « hors ligne » par l'administrateur et les clients).
  useEffect(() => {
    if (!tracking || !("geolocation" in navigator)) return;
    const id = setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (p) => patchDriver(driver.id, { lat: p.coords.latitude, lng: p.coords.longitude }).catch(() => {}),
        () => {},
        { enableHighAccuracy: false, maximumAge: 60000, timeout: 15000 },
      );
    }, 120000);
    return () => clearInterval(id);
  }, [driver.id, tracking]);

  const toggleDisabled = !canWork || Boolean(active);

  // Rappel quotidien (8 h) tant que le chauffeur est hors ligne ; annulé dès qu'il passe disponible.
  const offline = canWork && !driver.available;
  useEffect(() => {
    void setOfflineReminder(offline, t("offline_notif_title"), t("offline_notif_body"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);

  // Position du chauffeur pour la carte (suivie sur l'onglet Courses, même hors ligne).
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (tab !== "rides" || !("geolocation" in navigator)) return;
    const watch = navigator.geolocation.watchPosition(
      (p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [tab]);
  const myPos = me ?? (Number.isFinite(driver.lat) && Number.isFinite(driver.lng) ? { lat: driver.lat, lng: driver.lng } : zoneCoords("centre"));
  // La carte ne se recadre que si le chauffeur s'éloigne de plus d'environ 100 m.
  const focusPos = { lat: Math.round(myPos.lat * 1000) / 1000, lng: Math.round(myPos.lng * 1000) / 1000 };
  // Cible affichée sur la carte : le client à aller chercher (course en cours avant le départ, sinon la 1re demande).
  const target = active ? (active.status === "started" ? null : active.pickup) : (requests[0]?.pickup ?? null);
  const route = useRoute(myPos, target, !!target);

  const [changePhoto, setChangePhoto] = useState<null | "taxi" | "face">(null);
  const band = (title: string, right?: React.ReactNode) => (
    <div className="overflow-hidden rounded-2xl">
      <div className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
        <h2 className="min-w-0 flex-1 truncate text-lg font-bold">{title}</h2>
        {right}
      </div>
      <div className="h-1 bg-taxi" />
    </div>
  );
  const nav = (
    <BottomNav
      active={tab}
      onChange={setTab}
      tabs={[
        { id: "rides", label: t("nav_rides"), icon: NavIcons.car },
        { id: "history", label: t("nav_history"), icon: NavIcons.history },
        { id: "profile", label: t("nav_profile"), icon: NavIcons.profile },
      ]}
    />
  );

  if (tab === "history")
    return (
      <>
        {band(t("history_title"))}
        <RideHistory rides={mine} mode="driver" />
        {nav}
      </>
    );

  if (tab === "profile")
    return (
      <>
        {band(t("nav_profile"))}
        <div className="grid justify-items-center gap-1 py-2 text-center">
          <div className="relative rounded-full ring-4 ring-taxi">
            <DriverAvatar driver={driver} size={96} />
            <button
              type="button"
              aria-label={t("face_photo_change")}
              onClick={() => setChangePhoto("face")}
              className="absolute -bottom-1 -end-1 grid h-9 w-9 place-items-center rounded-full border-4 border-white bg-taxi text-[#2b1f00]"
            >
              <PI.camera className="h-4 w-4" />
            </button>
          </div>
          <h2 className="mt-1 max-w-full truncate text-2xl font-extrabold">{driver.name}</h2>
          <p className="chip chip-ok w-fit">{driver.verified ? t("status_verified") : t("role_driver")}</p>
          <p className="max-w-full truncate text-sm text-ink/70" dir="ltr">{driver.vehicle} · {driver.plate}</p>
          <ClientStars rating={driver.clientRating} count={driver.clientRatings} />
        </div>
        {changePhoto ? (
          <PhotoStep driver={driver} kind={changePhoto} onDone={() => setChangePhoto(null)} />
        ) : (
          <section className="grid gap-2" aria-label={t("drv_my_taxi")}>
            <h2 className="text-sm font-extrabold">{t("drv_my_taxi")}</h2>
            <button type="button" className="card flex w-full items-center gap-3 p-3 text-start" onClick={() => setChangePhoto("face")}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-green-soft text-green-dark" aria-hidden="true"><PI.camera /></span>
              <span className="flex-1 font-bold">{t("face_photo_change")}</span>
              <span className="text-ink/40" aria-hidden="true">›</span>
            </button>
            <button type="button" className="card flex w-full items-center gap-3 p-3 text-start" onClick={() => setChangePhoto("taxi")}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-green-soft text-green-dark" aria-hidden="true"><PI.camera /></span>
              <span className="flex-1 font-bold">{t("taxi_photo_change")}</span>
              <span className="text-ink/40" aria-hidden="true">›</span>
            </button>
          </section>
        )}
        <SettingsPanel />
        {nav}
      </>
    );

  return (
    <>
      {band(
        t("nav_rides"),
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${driver.available ? "bg-taxi text-[#2b1f00]" : "bg-white/20 text-white"}`}>{t(driver.available ? "state_online" : "state_offline")}</span>,
      )}
      {!driver.faceUrl && (
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-2xl bg-taxi/25 p-3 text-start text-sm font-bold"
          onClick={() => {
            setTab("profile");
            setChangePhoto("face");
          }}
        >
          <PI.camera className="h-5 w-5 shrink-0" />
          <span className="flex-1">{t("face_photo_missing")}</span>
          <span aria-hidden="true">›</span>
        </button>
      )}
      {offline && !active && (
        <div className="grid gap-2 rounded-2xl bg-taxi/25 p-3">
          <p className="font-bold">{t("offline_banner_title")}</p>
          <p className="text-sm text-ink/80">{t("offline_banner_body")}</p>
          <button
            type="button"
            className="btn btn-primary btn-sm w-fit"
            onClick={() => {
              if (nativeTrackingAvailable() && !trackingInfoAccepted()) {
                setShowInfo(true);
                return;
              }
              act(patchDriver(driver.id, { available: true }));
            }}
          >
            {t("offline_banner_btn")}
          </button>
        </div>
      )}
      <section className="relative isolate h-[40dvh] min-h-64 overflow-hidden rounded-3xl border border-line" aria-label={t("driver_map")}>
        <TaxiMap
          satellite
          focus={target ? [focusPos, target] : [focusPos]}
          user={myPos}
          dest={target}
          route={route}
          destLabel={target ? t("client") : undefined}
          drivers={[{ id: driver.id, lat: myPos.lat, lng: myPos.lng, label: driver.name, selected: true }]}
        />
      </section>

      <section className="card grid gap-4 p-4">
        <div className="flex items-center gap-3">
          <DriverAvatar driver={driver} size={52} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold">{driver.name}</h2>
            <p className="truncate text-sm text-ink/70" dir="ltr">{driver.vehicle} · {driver.plate}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {driver.suspended ? (
            <span className="chip chip-bad w-fit">{t("status_suspended")}</span>
          ) : driver.verified ? (
            <span className="chip chip-ok w-fit">{t("status_verified")}</span>
          ) : (
            <span className="chip chip-warn w-fit">{t("status_pending")}</span>
          )}
          <ClientStars rating={driver.clientRating} count={driver.clientRatings} />
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={driver.available}
          aria-label={t(driver.available ? "available_off" : "available_on")}
          disabled={toggleDisabled}
          onClick={() => {
            // Première mise en ligne dans l'application Android récente : information avant la demande d'autorisation.
            if (!driver.available && nativeTrackingAvailable() && !trackingInfoAccepted()) {
              setShowInfo(true);
              return;
            }
            act(patchDriver(driver.id, { available: !driver.available }));
          }}
          className={`flex w-full items-center justify-between gap-4 rounded-2xl p-4 text-start transition disabled:cursor-not-allowed disabled:opacity-50 ${
            driver.available ? "bg-green text-white" : "bg-mist text-ink"
          }`}
        >
          <span>
            <span className="block text-xl font-bold">{t(driver.available ? "state_online" : "state_offline")}</span>
            <span className="block text-sm opacity-80">{t(driver.available ? "online_now" : "offline_now")}</span>
          </span>
          <span
            aria-hidden="true"
            className={`relative h-8 w-14 shrink-0 rounded-full transition ${driver.available ? "bg-white/30" : "bg-line"}`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                driver.available ? "start-7" : "start-1"
              }`}
            />
          </span>
        </button>

        {bg === "denied" && (
          <div className="grid gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900" role="alert">
            <p>{t("bg_denied")}</p>
            <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={() => void openTrackingSettings()}>
              {t("bg_denied_btn")}
            </button>
          </div>
        )}

        {showInfo &&
          createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/45 sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bg-info-title"
          >
            <div className="grid max-h-[90dvh] w-full max-w-md gap-3 overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
              <h2 id="bg-info-title" className="text-lg font-bold text-ink">
                {t("bg_info_title")}
              </h2>
              <ul className="grid gap-2 text-sm text-ink">
                {(["bg_info_1", "bg_info_2", "bg_info_3", "bg_info_4"] as const).map((k) => (
                  <li key={k} className="flex gap-2">
                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-green" />
                    <span>{t(k)}</span>
                  </li>
                ))}
              </ul>
              <div className="grid gap-2 pt-1">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    acceptTrackingInfo();
                    setShowInfo(false);
                    act(patchDriver(driver.id, { available: true }));
                  }}
                >
                  {t("bg_info_ok")}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setShowInfo(false)}>
                  {t("bg_info_no")}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      </section>

      <section className="rounded-2xl bg-ink p-4 text-white">
        <h2 className="text-sm font-semibold opacity-80">{t("earnings_today")}</h2>
        <p className="mt-1 text-4xl font-bold tabular-nums">
          {fmtNum(earnings)} <span className="text-xl font-semibold">{t("currency")}</span>
        </p>
        <p className="mt-1 text-sm opacity-80">
          {t("rides_today", { n: doneToday.length })} · {t("zero_commission")}
        </p>
      </section>

      {active && (
        <section className="card grid gap-3 border-2 border-green p-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-green-dark">{t("current_ride")}</h2>
          <div className="flex items-center gap-3">
            <Avatar name={active.clientName} />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink/60">{active.forName ? t("who_by", { name: active.clientName }) : t("client")}</p>
              <p className="truncate font-bold">{active.forName ? t("who_for", { name: active.forName }) : active.clientName}</p>
              <p className="text-sm text-ink/70" dir="ltr">{active.forName ? active.forPhone : active.clientPhone}</p>
            </div>
            <a className="btn btn-ghost btn-sm" href={tel(active.forName ? active.forPhone : active.clientPhone)}>
              <PhoneIcon className="h-4 w-4" />
              {t("call")}
            </a>
          </div>
          <RideLine ride={active} />
          <RouteLinks ride={active} />
          <span className="chip chip-ok w-fit">
            {t(active.status === "started" ? "ride_started" : active.status === "arrived" ? "ride_arrived" : "ride_accepted")}
          </span>
          {active.status === "accepted" && (
            <button type="button" className="btn btn-taxi" onClick={() => act(setRideStatus(active.id, "arrived"))}>
              {t("arrived_btn")}
            </button>
          )}
          {active.status === "arrived" && (
            <button type="button" className="btn btn-taxi" onClick={() => act(setRideStatus(active.id, "started"))}>
              {t("start_btn")}
            </button>
          )}
          {active.status === "started" && (
            <button type="button" className="btn btn-primary" onClick={() => act(setRideStatus(active.id, "completed"))}>
              {t("finish_ride")}
            </button>
          )}
          {active.status !== "started" && (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => act(setRideStatus(active.id, "cancelled"))}>
              {t("cancel_ride")}
            </button>
          )}
        </section>
      )}

      <section className="grid gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          {t("new_requests")}
          {requests.length > 0 && <span className="chip bg-taxi text-ink">{requests.length}</span>}
        </h2>
        {requests.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm text-ink/70">{t("none_requests")}</p>
        ) : (
          requests.map((r) => {
            const km = roadKm(myPos, r.pickup);
            const dist = km < 1 ? `${Math.max(5, Math.round((km * 1000) / 5) * 5)} m` : `${km.toFixed(1)} km`;
            return (
              <div key={r.id} className="card grid gap-3 border-[3px] border-taxi p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-xl bg-taxi/25 px-3 py-1 text-sm font-extrabold text-ink">
                    <PI.pin className="h-4 w-4" />
                    {t("client_at", { d: dist })}
                  </span>
                  {r.scheduledAt !== null && (
                    <span className="rounded-lg bg-taxi px-2 py-1 text-sm font-bold text-ink">{t("sched_for", { date: fmtDateTime(r.scheduledAt, lang) })}</span>
                  )}
                  {r.kind === "sambil" && (
                    <span className="rounded-lg bg-green-soft px-2 py-1 text-sm font-bold text-green-dark">{t("sambil_tag")} · {r.parcel}</span>
                  )}
                </div>
                <div>
                  <p className="text-xl font-extrabold leading-snug">{r.pickupText || t(`zone_${r.pickupZone}`)}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-ink/70">
                    <ChevronIcon className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
                    <span className="min-w-0 truncate">{r.destText || t(`zone_${r.destZone}`)}</span>
                  </p>
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span className="text-sm text-ink/70">
                    {t(r.payment === "cash" ? "pay_cash" : "pay_mobile")}{r.payOperator ? ` · ${r.payOperator}` : ""}
                  </span>
                  <span className="text-3xl font-extrabold tabular-nums">
                    {fmtNum(r.price)} <span className="text-lg font-bold">{t("currency")}</span>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Avatar name={r.clientName} size={36} />
                  <p className="min-w-0 flex-1 truncate font-bold">{r.forName ? t("who_for", { name: r.forName }) : r.clientName}</p>
                  <a className="btn btn-ghost btn-sm" href={tel(r.forName ? r.forPhone : r.clientPhone)}>
                    <PhoneIcon className="h-4 w-4" />
                    {t("call")}
                  </a>
                </div>
                <RouteLinks ride={r} />
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" className="btn btn-taxi" onClick={() => act(setRideStatus(r.id, "accepted"))}>
                    {t("accept")}
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => act(setRideStatus(r.id, "declined"))}>
                    {t("refuse")}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {planned.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-sm font-bold">{t("sched_title")}</h2>
          {planned.map((r) => (
            <div key={r.id} className="card grid gap-3 border-2 border-taxi p-4">
              <p className="font-semibold">{r.forName ? t("who_for", { name: r.forName }) : r.clientName}</p>
              <RideLine ride={r} />
              <button type="button" className="btn btn-danger btn-sm" onClick={() => act(setRideStatus(r.id, "cancelled"))}>
                {t("cancel_ride")}
              </button>
            </div>
          ))}
        </section>
      )}

      {toConfirm.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-sm font-bold">{t("to_confirm")}</h2>
          {toConfirm.map((r) => (
            <div key={r.id} className="card grid gap-2 p-4">
              <p>
                <strong>{r.clientName}</strong> · {fmtNum(r.price)} {t("currency")}
              </p>
              <p className="text-sm text-ink/70">{t(r.payStatus === "claimed" ? "paid_claimed_driver" : "awaiting_payment")}</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => act(confirmPaid(r.id))}>
                {t("confirm_paid")}
              </button>
            </div>
          ))}
        </section>
      )}

      {nav}
    </>
  );
}
