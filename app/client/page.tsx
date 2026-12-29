"use client";

import { useRoute } from "@/lib/useRoute";
import { useBackStack } from "@/lib/useBackStack";
import { isLive } from "@/lib/live";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { DriverAvatar } from "@/components/Avatar";
import { CheckIcon, ChevronIcon, PhoneIcon, PinIcon } from "@/components/Icons";
import { RouteFromTo } from "@/components/RouteFromTo";
import { ZoomPhoto } from "@/components/ZoomPhoto";
import { TopBar } from "@/components/TopBar";
import { ThemeCord } from "@/components/ThemeCord";
import { useTheme, useThemePage } from "@/lib/theme";
import { NavIcons, SettingsPanel } from "@/components/BottomNav";
import { useT } from "@/components/LangProvider";
import { AuthGate } from "@/components/AuthGate";
import { LocationGate } from "@/components/LocationGate";
import { ClientStars, RatingBadge, RatingBar, StarPicker } from "@/components/Rating";
import { HowButton } from "@/components/HowItWorks";
import { RideHistory } from "@/components/RideHistory";
import { useAct, useApp } from "@/lib/useApp";
import type { Profile } from "@/lib/auth";
import { useRideAlerts } from "@/lib/useRideAlerts";
import { claimPaid, commentRide, rateRide, requestRide, setRideStatus } from "@/lib/store";
import { reverseAddress } from "@/lib/geocode";
import { geocodePlace, localPlaces, searchPlaces } from "@/lib/places";
import { loadAddrs, type SavedAddr } from "@/lib/saved-addresses";
import { nearestZone, zoneCoords, type ZoneId } from "@/lib/zones";
import { etaMin, roadKm, type LatLng } from "@/lib/geo";
import { DEFAULT_OFFER, fmtDateTime, fmtNum, isLowOffer, MAX_OFFER, MIN_LEAD_MS, MIN_OFFER, OFFER_STEP, PLAN_WINDOW_MS, suggestedOffer, WALLET_OPERATORS, zoneMinOffer } from "@/lib/pricing";
import type { Driver, Payment, Ride } from "@/lib/types";
import { telHref, prettyPhone, intlPhone } from "@/lib/phone";

const TaxiMap = dynamic(() => import("@/components/TaxiMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-mist" />,
});

type WhenParts = { y: number; m: number; d: number; h: number; mi: number };
const pad2 = (n: number) => String(n).padStart(2, "0");
const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();
/** Date proposée par défaut : dans deux heures, arrondie aux 5 minutes. */
function defaultParts(base: number): WhenParts {
  const x = new Date(base + 2 * 3600000);
  x.setMinutes(Math.ceil(x.getMinutes() / 5) * 5, 0, 0);
  return { y: x.getFullYear(), m: x.getMonth() + 1, d: x.getDate(), h: x.getHours(), mi: x.getMinutes() };
}

const tel = (p: string) => telHref(p);
const plain = (p: LatLng): LatLng => ({ lat: p.lat, lng: p.lng });

export default function ClientPage() {
  const { t } = useT();
  // Connexion par e-mail. Accès de démonstration pour les examinateurs (Google Play) : /client?demo=1 ajoute la connexion par SMS (numéros de test).
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(new URLSearchParams(window.location.search).has("demo"));
  }, []);
  return (
    <LocationGate>
      <AuthGate title={t("client_title")} space="client" fullScreen methods={demo ? ["email", "phone"] : ["email"]}>
        {(me) => <Client me={me} />}
      </AuthGate>
    </LocationGate>
  );
}

/** Passer à true après avoir lancé supabase/migration-sambil.sql : affiche le choix Taxi / Sambil. */
const SAMBIL_ON = false;

function Client({ me }: { me: Profile }) {
  const [theme, toggleTheme] = useTheme();
  useThemePage(theme);
  const { t, lang } = useT();
  const app = useApp();
  const act = useAct();
  useRideAlerts("client");

  const [gps, setGps] = useState<LatLng | null>(null);
  const [gpsError, setGpsError] = useState(false);
  // Lieux écrits par le client.
  const [destText, setDestText] = useState("");
  // Sambil : livraison d'un colis avec les mêmes chauffeurs.
  const [mode, setMode] = useState<"taxi" | "sambil">("taxi");
  // Course pour quelqu'un d'autre : prénom et numéro de la personne transportée.
  const [forOther, setForOther] = useState(false);
  const [otherName, setOtherName] = useState("");
  const [otherPhone, setOtherPhone] = useState("");
  const [parcel, setParcel] = useState("");
  const [fromText, setFromText] = useState("");
  const [otherPt, setOtherPt] = useState<LatLng | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [destOpen, setDestOpen] = useState(false);
  const [savedAddrs, setSavedAddrs] = useState<SavedAddr[]>([]);
  const [remote, setRemote] = useState<string[]>([]);
  const fromTouched = useRef(false);
  const [fromAuto, setFromAuto] = useState(false);
  const [placeError, setPlaceError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [peekId, setPeekId] = useState<string | null>(null);
  useBackStack(profileId ? 1 : 0, () => setProfileId(null));
  const [payment, setPayment] = useState<Payment>("cash");
  const [payOperator, setPayOperator] = useState(WALLET_OPERATORS[0]);
  // Rendez-vous : « maintenant » ou une date et une heure choisies à l'avance.
  const [when, setWhen] = useState<"now" | "later">("now");
  const [wp, setWp] = useState<WhenParts | null>(null);
  const whenText = wp ? `${wp.y}-${pad2(wp.m)}-${pad2(Math.min(wp.d, daysIn(wp.y, wp.m)))}T${pad2(wp.h)}:${pad2(wp.mi)}` : "";
  const [whenError, setWhenError] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  // Le client peut taper son prix librement ; la valeur envoyée reste bornée entre MIN_OFFER et MAX_OFFER.
  const [priceText, setPriceText] = useState(String(DEFAULT_OFFER));
  const typedPrice = parseInt(priceText.replace(/\D/g, ""), 10);
  // Arrondi au multiple de 100 le plus proche : la base de données n'accepte que des pas de 100 FDJ.
  const price = Number.isFinite(typedPrice)
    ? Math.min(MAX_OFFER, Math.max(MIN_OFFER, Math.round(typedPrice / OFFER_STEP) * OFFER_STEP))
    : MIN_OFFER;
  const setPrice = (fn: (p: number) => number) => setPriceText(String(fn(price)));
  // Distance estimée jusqu'à la destination (adresse tapée, géocodée) : sert à prévenir d'un prix trop bas.
  const [destPt, setDestPt] = useState<LatLng | null>(null);
  const [rideId, setRideId] = useState<string | null>(null);
  const [tab, setTab] = useState<"menu" | "home" | "plan" | "other" | "history" | "profile">("menu");
  useBackStack(tab !== "menu" ? 1 : 0, () => setTab("menu"));
  useEffect(() => setSavedAddrs(loadAddrs()), [tab]);

  const sheetRef = useRef<HTMLElement>(null);
  const [sheetH, setSheetH] = useState(320);
  // Panneau du bas déplaçable au doigt : 3 positions (bas, milieu, haut).
  const [snap, setSnap] = useState<"low" | "mid" | "high">("mid");
  const [dragH, setDragH] = useState<number | null>(null);
  const dragRef = useRef<{ y: number; h: number } | null>(null);
  const LOW_H = 150;
  const vh = () => (typeof window === "undefined" ? 800 : window.innerHeight);
  function sheetDown(e: React.PointerEvent<HTMLDivElement>) {
    const el = sheetRef.current;
    if (!el) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { y: e.clientY, h: el.offsetHeight };
    setDragH(el.offsetHeight);
  }
  function sheetMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d) return;
    setDragH(Math.max(LOW_H - 30, Math.min(vh() * 0.88, d.h + (d.y - e.clientY))));
  }
  function sheetUp(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    const moved = d.y - e.clientY;
    const cur = Math.max(LOW_H - 30, Math.min(vh() * 0.88, d.h + moved));
    const midH = Math.min(sheetRef.current?.scrollHeight ?? vh() * 0.6, vh() * 0.6);
    const pts: [typeof snap, number][] = [["low", LOW_H], ["mid", midH], ["high", vh() * 0.88]];
    // Un petit geste suffit : on pousse vers la position suivante dans le sens du doigt.
    const biased = cur + Math.sign(moved) * Math.min(Math.abs(moved), 60) * 0.5;
    const best = pts.reduce((a, b) => (Math.abs(b[1] - biased) < Math.abs(a[1] - biased) ? b : a));
    setSnap(best[0]);
    setDragH(null);
  }
  const sheetMax = snap === "low" ? `${LOW_H}px` : snap === "high" ? "88dvh" : undefined;

  useEffect(() => {
    try {
      setRideId(localStorage.getItem("samafal:cride"));
    } catch {
      /* stockage indisponible */
    }
  }, []);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const update = () => setSheetH(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setSnap(peekId ? "low" : (cur) => (cur === "low" ? "mid" : cur));
  }, [peekId]);
  useEffect(() => setSnap("mid"), [tab, step]);

  function saveRideId(id: string | null) {
    setRideId(id);
    try {
      if (id) localStorage.setItem("samafal:cride", id);
      else localStorage.removeItem("samafal:cride");
    } catch {
      /* stockage indisponible */
    }
  }

  // La position GPS est obligatoire (LocationGate) : elle donne les coordonnées de départ.
  // Onglet « Un proche » : le départ est l'adresse saisie (géocodée), pas la position du client.
  const base: LatLng = gps ?? zoneCoords("centre");
  const pos: LatLng = tab === "other" && otherPt ? otherPt : base;
  const pickupZone: ZoneId = tab === "other" && otherPt ? nearestZone(otherPt) : gps ? nearestZone(gps) : "centre";

  useEffect(() => {
    if (tab !== "other") {
      setOtherPt(null);
      return;
    }
    if (fromText.trim().length < 3) {
      setOtherPt(null);
      return;
    }
    const ac = new AbortController();
    const id = setTimeout(() => {
      void geocodePlace(fromText.trim(), base, ac.signal).then(setOtherPt);
    }, 700);
    return () => {
      clearTimeout(id);
      ac.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, fromText]);

  useEffect(() => {
    if (destText.trim().length < 3) {
      setDestPt(null);
      return;
    }
    const ac = new AbortController();
    const id = setTimeout(() => {
      void geocodePlace(destText.trim(), base, ac.signal).then(setDestPt);
    }, 700);
    return () => {
      clearTimeout(id);
      ac.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destText]);
  const tripKm = destPt ? roadKm(pos, destPt) : null;
  const zoneMin = zoneMinOffer(fromText, destText);
  const lowOffer = isLowOffer(price, tripKm, zoneMin);

  // Les taxis dont la position est ancienne (appli fermée) ne sont pas proposés : la course ne leur arriverait pas.
  const [liveTick, setLiveTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setLiveTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  // Un chauffeur qui vient de refuser une course de ce client passe en bas de la liste (30 minutes) :
  // le système sélectionne d'abord le taxi suivant le plus proche.
  const declinedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of app.rides) {
      if (r.status === "declined" && r.scheduledAt === null && liveTick - r.updatedAt < 30 * 60 * 1000) ids.add(r.driverId);
    }
    return ids;
  }, [app.rides, liveTick]);
  const nearby = useMemo(
    () =>
      app.drivers
        .filter((d) => d.verified && !d.suspended && isLive(d, liveTick))
        .map((d) => ({ d, km: roadKm(pos, d) }))
        .sort((a, b) => Number(declinedIds.has(a.d.id)) - Number(declinedIds.has(b.d.id)) || a.km - b.km),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app.drivers, pos.lat, pos.lng, liveTick, declinedIds],
  );

  // Course planifiée : on propose les chauffeurs vérifiés au choix du client (pas seulement les plus proches).
  const [planSort, setPlanSort] = useState<"top" | "az">("top");
  const [planQ, setPlanQ] = useState("");
  const planDrivers = useMemo(
    () =>
      app.drivers
        .filter((d) => d.verified && !d.suspended && !d.deleted)
        .map((d) => ({ d, km: roadKm(pos, d) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app.drivers, pos.lat, pos.lng],
  );
  const pool = when === "later" ? planDrivers : nearby;
  const sel = pool.find((n) => n.d.id === selectedId) ?? (when === "later" ? undefined : nearby.find((n) => !declinedIds.has(n.d.id)) ?? nearby[0]);
  const shown = useMemo(() => {
    if (when !== "later") return nearby.slice(0, 6);
    const q = planQ.trim().toLowerCase();
    const list = planDrivers.filter(({ d }) => !q || d.name.toLowerCase().includes(q) || d.plate.toLowerCase().includes(q));
    return [...list].sort((a, b) =>
      planSort === "az"
        ? a.d.name.localeCompare(b.d.name)
        : (b.d.clientRating ?? 0) - (a.d.clientRating ?? 0) || b.d.clientRatings - a.d.clientRatings || a.d.name.localeCompare(b.d.name),
    );
  }, [when, nearby, planDrivers, planQ, planSort]);

  // Un taxi touché sur la carte ne reste choisi que le temps de cette commande :
  // en changeant de page ou de course, on repart du taxi le plus proche.
  useEffect(() => {
    setSelectedId(null);
  }, [tab, rideId]);

  // Un rendez-vous accepté devient « course en cours » une heure avant l'heure prévue.
  const dueRide = app.rides.find(
    (r) => r.scheduledAt !== null && ["accepted", "arrived", "started"].includes(r.status) && r.scheduledAt - nowMs < PLAN_WINDOW_MS,
  );
  useEffect(() => {
    if (dueRide && !rideId) saveRideId(dueRide.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueRide?.id]);
  const planned = app.rides
    .filter((r) => r.scheduledAt !== null && (r.status === "requested" || (r.status === "accepted" && r.id !== dueRide?.id)))
    .sort((a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0));

  const ride = rideId ? app.rides.find((r) => r.id === rideId) : undefined;
  const rideActive = ride !== undefined && ride.status !== "cancelled";

  // À l'ouverture de l'application, une course déjà terminée, refusée ou annulée ne reste pas affichée :
  // le client retrouve l'accueil pour une nouvelle course.
  const launchChecked = useRef(false);
  useEffect(() => {
    if (launchChecked.current || !app.ready || !rideId) return;
    launchChecked.current = true;
    const saved = app.rides.find((r) => r.id === rideId);
    if (!saved || ["completed", "declined", "cancelled"].includes(saved.status)) saveRideId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.ready, rideId]);
  const rideDriver = ride ? app.drivers.find((d) => d.id === ride.driverId) : undefined;
  const showRide = (tab === "home" || tab === "menu") && rideActive && ride !== undefined && rideDriver !== undefined;
  const route = useRoute(rideDriver, ride?.pickup, showRide && (ride?.status === "accepted" || ride?.status === "arrived"));

  function locate() {
    if (!("geolocation" in navigator)) {
      setGpsError(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGps({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGpsError(false);
      },
      () => setGpsError(true),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // Localisation automatique à l'ouverture : les distances partent du client, pas du centre-ville.
  useEffect(() => {
    locate();
    if (!("geolocation" in navigator)) return;
    // Position en direct : la carte suit le client (mise à jour au-delà d'environ 20 m).
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const n = { lat: p.coords.latitude, lng: p.coords.longitude };
        setGps((old) => {
          if (!old) return n;
          const dy = (n.lat - old.lat) * 111320;
          const dx = (n.lng - old.lng) * 111320 * Math.cos((old.lat * Math.PI) / 180);
          return Math.hypot(dx, dy) > 20 ? n : old;
        });
        setGpsError(false);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    // À chaque réouverture de l'app : nouvelle position tout de suite (le suivi est endormi en arrière-plan).
    const onVisible = () => {
      if (document.visibilityState === "visible") locate();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      navigator.geolocation.clearWatch(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Départ rempli automatiquement avec le nom de la rue et du quartier (le client peut le corriger).
  useEffect(() => {
    if (tab === "other") return;
    if (!gps || fromTouched.current) return;
    let alive = true;
    void reverseAddress(gps.lat, gps.lng, lang === "ar" ? "ar" : lang === "en" ? "en" : "fr").then((txt) => {
      if (!alive || fromTouched.current) return;
      // Adresse introuvable : on met le nom du secteur le plus proche, le champ n'est jamais vide.
      setFromText(txt || t(`zone_${nearestZone(gps)}`));
      setFromAuto(true);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gps?.lat, gps?.lng, tab]);

  // Suggestions de destination : liste locale tout de suite, puis résultats OpenStreetMap.
  useEffect(() => {
    if (!destOpen || destText.trim().length < 2) {
      setRemote([]);
      return;
    }
    const ctl = new AbortController();
    const id = setTimeout(() => {
      void searchPlaces(destText, gps ?? zoneCoords("centre"), ctl.signal).then((r) => {
        if (!ctl.signal.aborted) setRemote(r);
      });
    }, 300);
    return () => {
      clearTimeout(id);
      ctl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destText, destOpen]);
  const qn = destText.trim().toLowerCase();
  const savedItems = destOpen && mode !== "sambil"
    ? savedAddrs
        .filter((a) => !qn || a.text.toLowerCase().includes(qn) || (a.kind === "home" ? t("addr_home") : a.kind === "work" ? t("addr_work") : a.name).toLowerCase().startsWith(qn))
        .map((a) => ({ label: `${a.kind === "home" ? t("addr_home") : a.kind === "work" ? t("addr_work") : a.name || t("addr_other")} · ${a.text}`, value: a.text }))
    : [];
  const placeItems = destOpen && mode !== "sambil" ? [...localPlaces(destText), ...remote.filter((r) => !localPlaces(destText).includes(r))].map((x) => ({ label: x, value: x })) : [];
  const suggestions = [...savedItems, ...placeItems].slice(0, 30);

  // Complétion en lettres grises : « har » → « amous » (premier lieu dont le nom commence par ce qui est tapé).
  const flat = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const typed = destText;
  const ghostFull =
    destOpen && mode !== "sambil" && typed.trim().length >= 1 && typed === typed.trimStart()
      ? placeItems.find((p) => p.value.length > typed.length && flat(p.value).length === p.value.length && flat(p.value).startsWith(flat(typed)))?.value ?? null
      : null;
  const ghostRest = ghostFull ? ghostFull.slice(typed.length) : "";
  // Mode saisie : le champ Destination reste visible en haut, la liste dessous, sans bouton en bas.
  const typing = destOpen && step === 1 && tab !== "profile";

  // Quand la liste de suggestions s'ouvre, le champ Destination remonte en haut de la fiche : la liste reste visible au-dessus du clavier.
  const hasSugg = suggestions.length > 0;
  useEffect(() => {
    if (!hasSugg) return;
    const id = setTimeout(() => document.getElementById("dest")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    return () => clearTimeout(id);
  }, [hasSugg]);

  function goNext() {
    const from = fromText.trim();
    const to = destText.trim();
    if (mode === "sambil" ? parcel.trim().length < 2 || from.length < 2 || to.length < 2 : from.length < 2 || to.length < 2) {
      setPlaceError(true);
      const el = document.getElementById(mode === "sambil" && parcel.trim().length < 2 ? "parcel" : from.length < 2 ? "pickup" : "dest") as HTMLInputElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
      return;
    }
    if (when === "later") {
      const ms = new Date(whenText).getTime();
      if (!Number.isFinite(ms) || ms < Date.now() + MIN_LEAD_MS) {
        setWhenError(true);
        return;
      }
    }
    setPlaceError(false);
    setWhenError(false);
    setStep(2);
    sheetRef.current?.scrollTo({ top: 0 });
  }

  const [booking, setBooking] = useState(false);

  useEffect(() => {
    setForOther(tab === "other");
    if (tab === "other") {
      setFromText("");
      setFromAuto(false);
    }
    setWhen(tab === "plan" ? "later" : "now");
    if (tab === "plan") setWp((p) => p ?? defaultParts(Date.now()));
    setWhenError(false);
    setPlaceError(false);
    setStep(1);
  }, [tab]);

  function reserve() {
    if (!sel || booking) return;
    const from = fromText.trim();
    const to = destText.trim();
    if (mode === "sambil" ? parcel.trim().length < 2 || from.length < 2 || to.length < 2 : gpsError || from.length < 2 || to.length < 2) {
      setPlaceError(true);
      // Montre et active tout de suite le premier champ à remplir.
      const el = document.getElementById(mode === "sambil" ? (parcel.trim().length < 2 ? "parcel" : from.length < 2 ? "pickup" : "dest") : gpsError || from.length < 2 ? "pickup" : "dest") as HTMLInputElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
      return;
    }
    const otherDigits = otherPhone.replace(/\D/g, "");
    if (mode === "taxi" && forOther && (otherName.trim().length < 2 || otherDigits.length < 8)) {
      setPlaceError(true);
      return;
    }
    setPlaceError(false);
    let scheduledAt: string | null = null;
    if (when === "later") {
      const ms = new Date(whenText).getTime();
      if (!Number.isFinite(ms) || ms < Date.now() + MIN_LEAD_MS) {
        setWhenError(true);
        return;
      }
      scheduledAt = new Date(ms).toISOString();
    }
    setWhenError(false);
    setBooking(true);
    act(
      requestRide({
        driverId: sel.d.id,
        pickup: { lat: pos.lat, lng: pos.lng },
        pickupZone,
        destZone: pickupZone,
        pickupText: from,
        destText: to,
        payment,
        payOperator,
        scheduledAt,
        kind: mode,
        parcel: parcel.trim(),
        forName: mode === "taxi" && forOther ? otherName.trim() : "",
        forPhone: mode === "taxi" && forOther ? "+253" + otherDigits.slice(-8) : "",
        price,
      }).then((id) => {
        if (scheduledAt) {
          // Rendez-vous planifié : il apparaît dans « Historique » ; l'accueil reste libre.
          setWhen("now");
          setWp(null);
          setTab("history");
        } else {
          saveRideId(id);
          setTab("menu");
        }
      }).finally(() => { setBooking(false); setStep(1); }),
    );
  }

  const mapDrivers =
    showRide && rideDriver
      ? [{ id: rideDriver.id, lat: rideDriver.lat, lng: rideDriver.lng, label: rideDriver.name, selected: true }]
      : nearby.map((n) => ({ id: n.d.id, lat: n.d.lat, lng: n.d.lng, label: n.d.name, selected: n.d.id === sel?.d.id }));

  const startPt: LatLng = showRide && ride ? ride.pickup : pos;
  const focusDriver = showRide && rideDriver ? rideDriver : sel?.d;
  const focus: LatLng[] = [plain(startPt), ...(focusDriver ? [plain(focusDriver)] : [])];

  return (
    <div className={`tb-cord-right relative h-dvh overflow-hidden bg-mist text-ink ${theme === "dark" ? "tb-dark" : ""}`}>
      <ThemeCord theme={theme} onToggle={toggleTheme} length={62} />
      <div className="absolute inset-0 isolate">
        <TaxiMap
          satellite
          focus={focus}
          user={startPt}
          userKind="client"
          userLabel={t(tab === "other" ? "pickup" : "you_label")}
          drivers={mapDrivers}
          route={showRide ? route : null}
          onSelect={showRide ? undefined : (id) => { setSelectedId(id); setPeekId(id); }}
          bottomPad={sheetH + 16}
        />
      </div>

      <div className="absolute inset-x-0 top-0 z-20">
        <TopBar title={t("client_title")} right={<HowButton role="client" />} />
      </div>

      {!showRide && peekId && (() => {
        const pk = nearby.find((n) => n.d.id === peekId);
        if (!pk) return null;
        const { d, km } = pk;
        return (
          <div className="absolute inset-x-3 z-30 mx-auto max-w-xl rounded-2xl border border-line bg-white p-3 shadow-[0_8px_28px_rgba(11,58,38,0.25)]" style={{ bottom: sheetH + 12 }}>
            <button type="button" aria-label={t("taxi_back")} className="absolute end-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-bad text-2xl font-bold leading-none text-white shadow-md" onClick={() => setPeekId(null)}>×</button>
            <div className="flex items-center gap-2 pe-10">
              {d.faceUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <ZoomPhoto driver={d}><img src={d.faceUrl} alt={d.name} className="h-[72px] w-[72px] shrink-0 rounded-xl object-cover" /></ZoomPhoto>
              ) : (
                <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-xl bg-mist"><DriverAvatar driver={d} size={48} /></div>
              )}
              {d.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={d.photoUrl} alt={t("taxi_photo")} className="h-[72px] w-[104px] shrink-0 rounded-xl object-cover" />
              ) : (
                <div className="h-[72px] w-[104px] shrink-0 rounded-xl bg-mist" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold leading-tight">{d.name}</p>
                <p className="truncate text-xs text-ink/70" dir="ltr">{d.vehicle} · {d.plate}</p>
                <p className="mt-0.5 text-lg font-bold leading-none tabular-nums" dir="ltr">{etaMin(km)} min <span className="text-xs font-normal text-ink/60">{km < 1 ? `${Math.max(5, Math.round((km * 1000) / 5) * 5)} m` : `${km.toFixed(1)} km`}</span></p>
              </div>
            </div>
            <span className="mt-1 flex flex-wrap items-center gap-x-3">
              <RatingBadge rating={d.rating} inspected={d.inspection !== null} />
              <ClientStars rating={d.clientRating} count={d.clientRatings} />
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => { setProfileId(d.id); setPeekId(null); }}>{t("taxi_view_profile")}</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setSelectedId(d.id); setPeekId(null); }}>{t("taxi_choose")}</button>
            </div>
          </div>
        );
      })()}

      <main
        ref={sheetRef}
        style={{
          bottom: 0,
          paddingBottom: "env(safe-area-inset-bottom)",
          ...(dragH !== null ? { height: dragH, maxHeight: dragH } : sheetMax ? { maxHeight: sheetMax } : { maxHeight: typing ? "88dvh" : "60dvh" }),
        }}
        className={`absolute inset-x-0 z-20 mx-auto max-w-xl overflow-x-hidden overflow-y-auto rounded-t-[2rem] bg-white shadow-[0_-14px_40px_rgba(11,58,38,0.20)] ${dragH === null ? "transition-[max-height] duration-200" : ""}`}
      >
        <div
          className="sticky top-0 z-20 -mb-2 flex h-7 cursor-grab touch-none items-center justify-center bg-white"
          role="button"
          aria-label="Déplacer le panneau"
          onPointerDown={sheetDown}
          onPointerMove={sheetMove}
          onPointerUp={sheetUp}
          onPointerCancel={sheetUp}
        >
          <div className="h-1.5 w-12 rounded-full bg-line" aria-hidden="true" />
        </div>
        {tab !== "menu" && !showRide && (step === 1 || tab === "history" || tab === "profile") && (
          <div className="sticky top-7 z-10">
            <div className="flex items-center gap-3 bg-ink px-4 py-3 text-white">
              <button type="button" aria-label={t("btn_back")} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-taxi text-[#2b1f00]" onClick={() => setTab("menu")}>
                <ChevronIcon className="h-5 w-5 rotate-180 rtl:rotate-0" />
              </button>
              <h2 className="min-w-0 flex-1 truncate text-lg font-bold">
                {t(tab === "home" ? "menu_now" : tab === "plan" ? "plan_title" : tab === "other" ? "other_title" : tab === "history" ? "menu_hist" : "nav_profile")}
              </h2>
            </div>
            <div className="h-1 bg-taxi" />
          </div>
        )}

        {showRide && ride && rideDriver ? (
          <RidePanel ride={ride} driver={rideDriver} onDone={() => saveRideId(null)} />
        ) : tab === "menu" ? (
          <div className="grid gap-3 p-4">
            <h2 className="text-xl font-bold">{t("menu_title")}</h2>
            {(
              [
                { id: "home", icon: NavIcons.car, title: "menu_now", sub: "menu_now_sub", cls: "bg-ink text-white", ic: "bg-taxi text-[#2b1f00]" },
                { id: "plan", icon: NavIcons.calendar, title: "plan_title", sub: "menu_plan_sub", cls: "bg-taxi text-[#2b1f00]", ic: "bg-ink text-taxi" },
                { id: "other", icon: NavIcons.users, title: "other_title", sub: "menu_other_sub", cls: "border-2 border-taxi bg-green text-white", ic: "bg-taxi text-[#2b1f00]" },
              ] as const
            ).map((m) => (
              <button key={m.id} type="button" onClick={() => setTab(m.id)} className={`flex items-center gap-3 rounded-2xl p-4 text-start ${m.cls}`}>
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${m.ic}`}>{m.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{t(m.title)}</span>
                  <span className="block text-sm opacity-75">{t(m.sub)}</span>
                </span>
                <ChevronIcon className="h-5 w-5 rtl:rotate-180" />
              </button>
            ))}
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: "history", icon: NavIcons.history, title: "menu_hist" },
                  { id: "profile", icon: NavIcons.profile, title: "nav_profile" },
                ] as const
              ).map((m) => (
                <button key={m.id} type="button" onClick={() => setTab(m.id)} className="flex items-center gap-2 rounded-2xl border border-line bg-white p-3 text-start font-bold">
                  <span className="text-green-dark">{m.icon}</span>
                  {t(m.title)}
                </button>
              ))}
            </div>
          </div>
        ) : tab === "history" ? (
          <div className="grid gap-4 p-4">
            <section className="grid gap-2" aria-label={t("sched_title")}>
              <h2 className="text-lg font-bold">{t("sched_title")}</h2>
              {planned.length === 0 ? (
                <p className="rounded-2xl bg-mist p-3 text-sm text-ink/70">{t("sched_none")}</p>
              ) : (
                planned.map((r) => {
                  const drv = app.drivers.find((d) => d.id === r.driverId);
                  return (
                    <div key={r.id} className="card grid gap-2 border-2 border-taxi p-3">
                      <p className="font-bold">{t("sched_for", { date: fmtDateTime(r.scheduledAt ?? 0, lang) })}</p>
                      <RouteFromTo size="sm" from={r.pickupText || t(`zone_${r.pickupZone}`)} to={r.destText || t(`zone_${r.destZone}`)} />
                      <p className="text-sm text-ink/70">
                        {drv?.name} · {fmtNum(r.price)} {t("currency")}
                      </p>
                      <span className={`chip w-fit ${r.status === "accepted" ? "chip-ok" : "chip-warn"}`}>
                        {t(r.status === "accepted" ? "sched_ok" : "sched_wait")}
                      </span>
                      <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={() => act(setRideStatus(r.id, "cancelled"))}>
                        {t("cancel_ride")}
                      </button>
                    </div>
                  );
                })
              )}
            </section>
            <h2 className="text-lg font-bold">{t("history_title")}</h2>
            <RideHistory rides={app.rides.filter((r) => r.scheduledAt === null || !["requested", "accepted"].includes(r.status))} mode="client" />
          </div>
        ) : tab === "profile" ? (
          <div className="grid gap-4 p-4">
                        <SettingsPanel addresses who={{ name: me.full_name, phone: me.phone, email: me.email, role: t("role_client") }} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
              {step === 1 ? (
                <>
                  {tab !== "home" && <p className="text-sm font-bold text-ink/60">{t("step_1")}</p>}
              {SAMBIL_ON && (
              <div className="grid grid-cols-2 gap-1 rounded-2xl bg-mist p-1" role="tablist">
                {(["taxi", "sambil"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => { setMode(m); setPlaceError(false); }}
                    className={`h-11 rounded-xl text-sm font-bold ${mode === m ? "bg-green text-white shadow-sm" : "text-ink/70"}`}
                  >
                    {m === "taxi" ? "🚕 " + t("mode_taxi") : "📦 " + t("mode_sambil")}
                  </button>
                ))}
              </div>
              )}
              <section className="grid gap-2" aria-label={t("pickup")}>
                {mode === "sambil" && (
                  <div className="flex items-center gap-3">
                    <span className="h-3 w-3 shrink-0 rounded-[3px] bg-taxi ring-4 ring-taxi/30" aria-hidden="true" />
                    <label htmlFor="parcel" className="w-24 shrink-0 text-sm font-semibold">{t("sambil_item")}</label>
                    <input
                      id="parcel"
                      className={`field ${placeError && parcel.trim().length < 2 ? "border-bad ring-2 ring-bad/30" : ""}`}
                      value={parcel}
                      maxLength={80}
                      placeholder={t("sambil_item_ph")}
                      autoComplete="off"
                      onChange={(e) => setParcel(e.target.value)}
                    />
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <span className="h-3 w-3 shrink-0 rounded-full bg-[#2563eb] ring-4 ring-[#2563eb]/20" aria-hidden="true" />
                  <label htmlFor="pickup" className="w-24 shrink-0 text-sm font-semibold">{mode === "sambil" ? t("sambil_from") : t("pickup")}</label>
                  {mode === "sambil" || tab === "other" ? (
                    <input
                      id="pickup"
                      className={`field ${placeError && fromText.trim().length < 2 ? "border-bad ring-2 ring-bad/30" : ""}`}
                      value={fromText}
                      maxLength={80}
                      placeholder={t(tab === "other" && mode !== "sambil" ? "pickup_other_ph" : "sambil_from_ph")}
                      autoComplete="off"
                      onChange={(e) => setFromText(e.target.value)}
                    />
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        id="pickup"
                        className="field min-w-0 flex-1 bg-mist"
                        value={fromText}
                        readOnly
                        placeholder={t("pickup_loading")}
                        autoComplete="off"
                      />
                    </div>
                  )}
                </div>
                <div className="sticky top-7 z-10 grid gap-1 bg-white py-1">
                  <label htmlFor="dest" className="flex items-center gap-2 text-sm font-semibold">
                    <span className="h-3 w-3 shrink-0 rotate-45 rounded-[2px] bg-bad" aria-hidden="true" />
                    {mode === "sambil" ? t("sambil_to") : t("destination")}
                  </label>
                  <div className="relative min-w-0">
                  <input
                    id="dest"
                    className={`field ${placeError && destText.trim().length < 2 ? "border-bad ring-2 ring-bad/30" : ""} ${ghostRest ? "pe-14" : ""}`}
                    value={destText}
                    maxLength={80}
                    placeholder={mode === "sambil" ? t("sambil_to_ph") : t("place_dest_ph")}
                    autoComplete="off"
                    onChange={(e) => {
                      setDestText(e.target.value);
                      setDestOpen(true);
                    }}
                    onFocus={() => setDestOpen(true)}
                    onBlur={() => setDestOpen(false)}
                    onKeyDown={(e) => {
                      if (ghostFull && (e.key === "Enter" || e.key === "Tab")) {
                        e.preventDefault();
                        setDestText(ghostFull.slice(0, 80));
                        setDestOpen(false);
                        (e.currentTarget as HTMLInputElement).blur();
                      }
                    }}
                  />
                  {ghostRest && (
                    <>
                      <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre px-4 text-base" dir="ltr">
                        <span className="invisible">{typed}</span>
                        <span className="text-ink/35">{ghostRest}</span>
                      </div>
                      <button
                        type="button"
                        aria-label={t("auth_verify")}
                        className="absolute end-2 top-1/2 flex h-9 w-10 -translate-y-1/2 items-center justify-center rounded-xl bg-green-soft text-green-dark"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setDestText(ghostFull!.slice(0, 80));
                          setDestOpen(false);
                          document.getElementById("dest")?.blur();
                        }}
                      >
                        <CheckIcon className="h-5 w-5" />
                      </button>
                    </>
                  )}
                  </div>
                </div>
                {suggestions.length > 0 && (
                  <ul className="max-h-[45dvh] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-white shadow-sm" role="listbox" aria-label={t("destination")}>
                    {suggestions.map((sg) => (
                      <li key={sg.label}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="flex w-full items-center gap-2 border-b border-line px-3 py-3 text-start text-sm font-semibold last:border-b-0"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setDestText(sg.value.slice(0, 80));
                            setDestOpen(false);
                            // Ferme le clavier : sinon l'écran reste « petit » (clavier ouvert).
                            document.getElementById("dest")?.blur();
                          }}
                        >
                          <PinIcon className="h-4 w-4 shrink-0 text-bad" />
                          <span className="min-w-0 truncate">{sg.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {suggestions.length > 0 && <div aria-hidden="true" className="h-8" />}
                {mode !== "sambil" && fromAuto && <p className="flex items-center gap-1.5 text-xs font-semibold text-green-dark"><CheckIcon className="h-3.5 w-3.5" />{t("pickup_auto")}</p>}
                {mode !== "sambil" && gpsError && <p className="text-sm text-bad">{t("gps_error")}</p>}
                {placeError && <p className="text-sm text-bad">{t(mode === "sambil" ? "sambil_need" : "place_need")}</p>}
              </section>
                  {tab !== "home" && (
                  <section className="card grid gap-4 p-4" aria-label={t(tab === "plan" ? "plan_title" : "other_title")}>
                {tab === "other" && mode === "taxi" && (
                  <div className="grid gap-2">
                    {forOther && (
                      <div className="grid gap-2 rounded-2xl bg-mist p-3">
                        <label className="label" htmlFor="other-name">{t("who_name")}</label>
                        <input id="other-name" className={`field ${placeError && otherName.trim().length < 2 ? "border-bad ring-2 ring-bad/30" : ""}`} value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder={t("who_name_ph")} autoComplete="off" />
                        <label className="label" htmlFor="other-phone">{t("who_phone")}</label>
                        <div className="flex items-center gap-2" dir="ltr">
                          <span className="rounded-xl bg-white px-3 py-3 font-semibold">+253</span>
                          <input id="other-phone" className={`field ${placeError && otherPhone.replace(/\D/g, "").length < 8 ? "border-bad ring-2 ring-bad/30" : ""}`} inputMode="tel" value={otherPhone} onChange={(e) => setOtherPhone(e.target.value)} placeholder="77 00 00 00" autoComplete="off" />
                        </div>
                        <p className="text-xs text-ink/60">{t("who_hint")}</p>
                      </div>
                    )}
                  </div>
                )}
                  <section aria-label={t("when_label")}>
                    <span className="label">{t("when_label")}</span>
                    <div className="grid grid-cols-2 gap-2" role="group" hidden={tab === "plan"}>
                      {(["now", "later"] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          aria-pressed={when === w}
                          onClick={() => {
                            setWhen(w);
                            if (w === "later") setWp((p) => p ?? defaultParts(Date.now()));
                          }}
                          className={`btn btn-sm border ${
                            when === w ? "border-green bg-green-soft font-extrabold text-green-dark ring-2 ring-green" : "border-line bg-white font-normal"
                          }`}
                        >
                          {t(w === "now" ? "when_now" : "when_later")}
                        </button>
                      ))}
                    </div>
                    {(tab === "plan" || when === "later") && (
                      <div className="mt-2">
                        {wp && (
                          <div className="grid grid-cols-3 gap-2">
                            {(
                              [
                                { k: "d", label: "when_day", opts: Array.from({ length: daysIn(wp.y, wp.m) }, (_, i) => ({ v: i + 1, l: pad2(i + 1) })) },
                                {
                                  k: "m",
                                  label: "when_month",
                                  opts: Array.from({ length: 12 }, (_, i) => ({
                                    v: i + 1,
                                    l: new Date(2000, i, 1).toLocaleDateString(lang === "ar" ? "ar" : lang === "en" ? "en-GB" : "fr-FR", { month: "long" }),
                                  })),
                                },
                                { k: "y", label: "when_year", opts: [0, 1].map((i) => ({ v: new Date().getFullYear() + i, l: String(new Date().getFullYear() + i) })) },
                                { k: "h", label: "when_hour", opts: Array.from({ length: 24 }, (_, i) => ({ v: i, l: pad2(i) })) },
                                { k: "mi", label: "when_minute", opts: Array.from({ length: 12 }, (_, i) => ({ v: i * 5, l: pad2(i * 5) })) },
                              ] as const
                            ).map((f) => (
                              <div key={f.k}>
                                <label className="mb-1 block text-sm font-extrabold" htmlFor={`when-${f.k}`}>{t(f.label)}</label>
                                <select
                                  id={`when-${f.k}`}
                                  className="field font-bold"
                                  value={wp[f.k]}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    setWp((p) => (p ? { ...p, [f.k]: v } : p));
                                  }}
                                >
                                  {f.opts.map((o) => (
                                    <option key={o.v} value={o.v}>{o.l}</option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        )}
                        {whenError && <p className="mt-1 text-sm text-bad">{t("sched_bad")}</p>}
                      </div>
                    )}
                  </section>
                  </section>
                  )}
                  <section aria-label={t("pay_method")}>
                    <span className="label">{t("pay_method")}</span>
                    <div className="grid grid-cols-2 gap-2" role="group">
                      {(["cash", "mobile"] as Payment[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          aria-pressed={payment === p}
                          onClick={() => setPayment(p)}
                          className={`btn btn-sm border ${
                            payment === p ? "border-green bg-green-soft text-green-dark ring-2 ring-green" : "border-line bg-white"
                          }`}
                        >
                          {t(p === "cash" ? "pay_cash" : "pay_mobile")}
                        </button>
                      ))}
                    </div>
                    {payment === "mobile" && (
                      <div className="mt-2">
                        <label className="label" htmlFor="pay-op">{t("pay_with")}</label>
                        <select id="pay-op" className="field" value={payOperator} onChange={(e) => setPayOperator(e.target.value)}>
                          {WALLET_OPERATORS.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </section>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-ink/60">{t("step_2")}</p>
                  <div className="grid gap-3 rounded-2xl border-2 border-green-dark bg-green-soft px-4 py-3 text-green-dark">
                    <RouteFromTo from={fromText.trim() || "…"} to={destText.trim() || "…"} />
                    <p className="border-t border-green-dark/20 pt-2 text-sm font-semibold">{t(payment === "cash" ? "pay_cash" : "pay_mobile")}</p>
                  </div>
                  <section aria-label={t("offer_label")}>
                    <span className="label">{t("offer_label")}</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="btn btn-ghost h-12 w-12 shrink-0 text-xl"
                        aria-label={t("offer_less")}
                        disabled={price <= MIN_OFFER}
                        onClick={() => setPrice((p) => Math.max(MIN_OFFER, p - OFFER_STEP))}
                      >
                        −
                      </button>
                      <div className="flex flex-1 items-center justify-center gap-2" dir="ltr">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          enterKeyHint="done"
                          className="w-36 rounded-2xl border-2 border-green-dark bg-white px-2 py-2 text-center text-4xl font-extrabold tabular-nums text-green-dark outline-none focus:border-brand"
                          aria-label={t("offer_label")}
                          value={priceText}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setPriceText(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          onBlur={() => setPriceText(String(price))}
                        />
                        <span className="text-xl font-extrabold">{t("currency")}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost h-12 w-12 shrink-0 text-xl"
                        aria-label={t("offer_more")}
                        disabled={price >= MAX_OFFER}
                        onClick={() => setPrice((p) => Math.min(MAX_OFFER, p + OFFER_STEP))}
                      >
                        +
                      </button>
                    </div>
                    {tripKm !== null && tripKm >= 1 && (
                      <p className="mt-2 text-center text-sm font-semibold text-ink/70">{t("dist_about", { km: Math.round(tripKm) })}</p>
                    )}
                    {lowOffer && (
                      <div className="mt-3 flex items-start gap-2 rounded-2xl border border-taxi bg-taxi/20 p-3" role="alert">
                        <span aria-hidden="true" className="text-xl leading-none">⚠️</span>
                        <div className="min-w-0">
                          <p className="font-bold">{t("offer_low_title")}</p>
                          <p className="text-sm">{zoneMin > 0 && price < zoneMin ? t("offer_low_zone", { min: fmtNum(zoneMin) }) : t("offer_low_body", { km: Math.round(tripKm ?? 0) })}</p>
                          <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => setPriceText(String(suggestedOffer(tripKm ?? 0, zoneMin)))}>
                            {t("offer_low_fix", { p: fmtNum(suggestedOffer(tripKm ?? 0, zoneMin)) })}
                          </button>
                        </div>
                      </div>
                    )}
                    <p className="mt-2 text-center text-xs text-ink/60">{t("offer_hint")}</p>
                  </section>
              <section>
                <h2 className="mb-2 text-sm font-bold">{t(when === "later" ? "plan_pick" : "taxis_nearby")}</h2>
                {when === "later" && (
                  <div className="mb-2 grid gap-2">
                    <input
                      type="search"
                      className="field"
                      placeholder={t("plan_search")}
                      value={planQ}
                      onChange={(e) => setPlanQ(e.target.value)}
                    />
                    <div className="flex gap-2">
                      {(["top", "az"] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={planSort === k}
                          onClick={() => setPlanSort(k)}
                          className={`btn btn-sm border ${planSort === k ? "border-green-dark bg-green-dark text-white" : "border-line bg-white"}`}
                        >
                          {t(k === "top" ? "plan_top" : "plan_az")}
                        </button>
                      ))}
                    </div>
                    {!sel && <p className="text-xs text-ink/60">{t("plan_choose_hint")}</p>}
                  </div>
                )}
                {shown.length === 0 ? (
                  <p className="rounded-2xl bg-mist p-4 text-sm">{t(when === "later" ? "plan_none" : "no_taxi")}</p>
                ) : (
                  <ul className="grid gap-2">
                    {shown.map(({ d, km }) => {
                      const on = d.id === sel?.d.id;
                      return (
                        <li key={d.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedId(d.id)}
                            aria-pressed={on}
                            className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-start transition ${
                              on ? "border-green bg-green-soft ring-2 ring-green" : "border-line bg-white"
                            }`}
                          >
                            <DriverAvatar driver={d} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold">
                                {d.name}
                                {when !== "later" && declinedIds.has(d.id) && (
                                  <span className="ms-2 rounded-full bg-bad/10 px-2 py-0.5 text-xs font-bold text-bad">{t("declined_tag")}</span>
                                )}
                              </span>
                              <span className="block truncate text-sm text-ink/70" dir="ltr">
                                {d.vehicle} · {d.plate}
                              </span>
                              <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                <span className="flex items-center gap-1 text-xs font-semibold text-green-dark">
                                  <CheckIcon className="h-3.5 w-3.5" />
                                  {t("verified")}
                                </span>
                                <RatingBadge rating={d.rating} inspected={d.inspection !== null} />
                                <ClientStars rating={d.clientRating} count={d.clientRatings} />
                              </span>
                            </span>
                            {when !== "later" && (
                              <span className="shrink-0 text-end">
                                <span className="block text-xl font-bold leading-none tabular-nums" dir="ltr">
                                  {etaMin(km)} min
                                </span>
                                <span className="mt-1 block text-xs text-ink/60" dir="ltr">{km < 1 ? `${Math.max(5, Math.round((km * 1000) / 5) * 5)} m` : `${km.toFixed(1)} km`}</span>
                              </span>
                            )}
                          </button>
                          {on && (
                            <button type="button" className="btn btn-ghost btn-sm mt-1 w-fit" onClick={() => setProfileId(d.id)}>
                              {t("taxi_view_profile")}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
                  {sel && (
                    <>
                      <RatingDetails driver={sel.d} />
                    </>
                  )}
                </>
              )}

            </div>

            {step === 1 ? (
              typing ? null : <div className="sticky bottom-0 flex gap-3 border-t border-line bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button type="button" className="btn btn-taxi flex-1" onClick={goNext}>
                  {t("btn_next")}
                </button>
              </div>
            ) : sel ? (
              <div className="sticky bottom-0 flex gap-3 border-t border-line bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button type="button" className="btn shrink-0 border-2 border-green-dark bg-white px-4 text-green-dark" onClick={() => setStep(1)} aria-label={t("btn_back")}>
                  <ChevronIcon className="h-6 w-6 rotate-180 rtl:rotate-0" />
                </button>
                <a className="btn shrink-0 border-2 border-green-dark bg-white px-4 text-green-dark" href={tel(sel.d.phone)} aria-label={`${t("call")} ${sel.d.name}`}>
                  <PhoneIcon className="h-6 w-6" />
                </a>
                <button type="button" className="btn btn-taxi flex-1 justify-between disabled:opacity-70" disabled={booking} onClick={reserve}>
                  <span className="w-full text-center">{booking ? t("sending") : `${t(when === "later" ? "sched_book" : "book")} · ${fmtNum(price)} ${t("currency")}`}</span>
                </button>
              </div>
            ) : (
              <div className="sticky bottom-0 flex gap-3 border-t border-line bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button type="button" className="btn flex-1 border-2 border-green-dark bg-white text-green-dark" onClick={() => setStep(1)}>{t("btn_back")}</button>
              </div>
            )}
          </>
        )}
      </main>
      {profileId && (() => {
        const pd = (when === "later" ? planDrivers : nearby).find((n) => n.d.id === profileId)?.d;
        return pd ? <DriverSheet driver={pd} onClose={() => setProfileId(null)} onChoose={() => { setSelectedId(pd.id); setProfileId(null); }} /> : null;
      })()}

    </div>
  );
}

function Tracker({ status }: { status: Ride["status"] }) {
  const { t } = useT();
  const steps = ["requested", "accepted", "arrived", "started", "completed"] as const;
  const idx = Math.max(0, steps.indexOf(status as (typeof steps)[number]));
  return (
    <ol className="grid grid-cols-5 gap-1.5">
      {steps.map((s, i) => (
        <li key={s} className="grid gap-1">
          <span className={`h-1.5 rounded-full ${i <= idx ? "bg-green" : "bg-line"}`} />
          <span className={`text-[11px] font-semibold leading-tight ${i <= idx ? "text-green-dark" : "text-ink/50"}`}>
            {t(`ride_${s}`)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function RidePanel({ ride, driver, onDone }: { ride: Ride; driver: Driver; onDone: () => void }) {
  const { t, lang } = useT();
  const act = useAct();
  const priceTxt = fmtNum(ride.price);

  const header = (
    <div className="flex items-center gap-3">
      <DriverAvatar driver={driver} size={48} zoom />
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg font-bold">{driver.name}</p>
        <p className="truncate text-sm text-ink/70" dir="ltr">{driver.vehicle} · {driver.plate}</p>
      </div>
      <a className="btn btn-ghost btn-sm shrink-0" href={tel(driver.phone)} aria-label={`${t("call")} ${driver.name}`}>
        <PhoneIcon className="h-4 w-4" />
        {t("call")}
      </a>
    </div>
  );

  const trip = (
    <p className="flex flex-wrap items-center gap-x-2 rounded-2xl bg-mist p-3 text-sm">
      {ride.scheduledAt !== null && (
        <span className="w-full rounded-lg bg-taxi px-2 py-1 text-sm font-bold text-ink">{t("sched_for", { date: fmtDateTime(ride.scheduledAt, lang) })}</span>
      )}
      {ride.kind === "sambil" && (
        <span className="w-full rounded-lg bg-green-soft px-2 py-1 text-sm font-bold text-green-dark">📦 {t("sambil_tag")} · {ride.parcel}</span>
      )}
      <RouteFromTo className="w-full" from={ride.pickupText || t(`zone_${ride.pickupZone}`)} to={ride.destText || t(`zone_${ride.destZone}`)} />
      <span className="ms-auto mt-2 text-lg font-bold tabular-nums">{priceTxt} {t("currency")}</span>
    </p>
  );

  const cancel = (
    <button
      type="button"
      className="btn btn-danger"
      onClick={() => {
        act(setRideStatus(ride.id, "cancelled"));
        onDone();
      }}
    >
      {t("cancel_request")}
    </button>
  );

  if (ride.status === "requested") {
    return (
      <div className="grid gap-4 p-4">
        <Tracker status={ride.status} />
        {header}
        <div>
          <h2 className="text-lg font-bold">{t("waiting_title", { name: driver.name })}</h2>
          <p className="text-sm text-ink/70">{t("waiting_sub")}</p>
        </div>
        {trip}
        {cancel}
      </div>
    );
  }

  if (ride.status === "accepted" || ride.status === "arrived" || ride.status === "started") {
    const eta = etaMin(roadKm(driver, ride.pickup));
    const title =
      ride.status === "arrived"
        ? t("arrived_title", { name: driver.name })
        : ride.status === "started"
          ? t("started_title")
          : t("accepted_title", { name: driver.name });
    const sub =
      ride.status === "arrived"
        ? t("arrived_sub", { vehicle: driver.vehicle, plate: driver.plate })
        : ride.status === "started"
          ? t("started_sub", { name: driver.name })
          : t("accepted_sub", { min: eta, vehicle: driver.vehicle, plate: driver.plate });
    return (
      <div className="grid gap-4 p-4">
        <Tracker status={ride.status} />
        {header}
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm text-ink/70" dir="auto">{sub}</p>
        </div>
        {trip}
        <p className="text-sm text-ink/70">{t(ride.payment === "cash" ? "pay_cash" : "pay_mobile")}{ride.payOperator ? ` · ${ride.payOperator}` : ""}</p>
        {ride.status !== "started" && cancel}
      </div>
    );
  }

  if (ride.status === "declined") {
    return (
      <div className="grid gap-4 p-4">
        {header}
        <div>
          <h2 className="text-lg font-bold">{t("declined_title", { name: driver.name })}</h2>
          <p className="text-sm text-ink/70">{t("declined_sub")}</p>
        </div>
        <button type="button" className="btn btn-taxi" onClick={onDone}>
          {t("choose_other")}
        </button>
      </div>
    );
  }

  // terminée
  const confirmed = ride.payStatus === "confirmed";
  return (
    <div className="grid gap-4 p-4">
      <Tracker status={ride.status} />
      {header}
      <h2 className="text-lg font-bold">{t("done_title")}</h2>
      {trip}
      {ride.payment === "cash" ? (
        <p className="rounded-2xl bg-green-soft p-3 font-semibold text-green-dark">
          {t("pay_cash_note", { price: priceTxt, cur: t("currency") })}
        </p>
      ) : confirmed ? (
        <p className="rounded-2xl bg-green-soft p-3 font-semibold text-green-dark">{t("paid_confirmed")}</p>
      ) : (
        <>
          <p className="rounded-2xl bg-green-soft p-3 font-semibold text-green-dark">
            {t("pay_mobile_note", {
              price: priceTxt,
              cur: t("currency"),
              operator: (driver.wallets.find((w) => w.operator === ride.payOperator) ?? driver.wallets[0] ?? { operator: driver.walletOperator }).operator,
              number: (driver.wallets.find((w) => w.operator === ride.payOperator) ?? driver.wallets[0] ?? { number: driver.walletNumber }).number,
            })}
          </p>
          {driver.wallets.length > 1 && (
            <p className="text-sm text-ink/70" dir="ltr">
              {t("pay_also", { list: driver.wallets.map((w) => `${w.operator} ${w.number}`).join(" · ") })}
            </p>
          )}
          {ride.payStatus === "pending" ? (
            <button type="button" className="btn btn-taxi" onClick={() => act(claimPaid(ride.id))}>
              {t("i_paid")}
            </button>
          ) : (
            <p className="text-sm text-ink/70">{t("paid_claimed")}</p>
          )}
        </>
      )}
      {ride.stars ? (
        <p className="text-sm font-semibold text-green-dark">{t("stars_thanks")}</p>
      ) : (
        <StarForm rideId={ride.id} />
      )}
      {ride.commented ? <p className="text-sm font-semibold text-green-dark">{t("rate_thanks")}</p> : <CommentForm rideId={ride.id} />}
      <button type="button" className="btn btn-primary" onClick={onDone}>
        {t("new_ride")}
      </button>
    </div>
  );
}

function DriverSheet({ driver: d, onClose, onChoose }: { driver: Driver; onClose: () => void; onChoose: () => void }) {
  const { t } = useT();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose} role="dialog" aria-modal="true" aria-label={d.name}>
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-4" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1rem)" }} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="btn btn-sm w-fit border-2 border-green-dark bg-white font-bold text-green-dark" onClick={onClose}>← {t("taxi_back")}</button>
        <div className="mt-2 grid justify-items-center gap-1 text-center">
          <DriverAvatar driver={d} size={72} zoom />
          <p className="text-lg font-bold">{d.name}</p>
          <p className="text-sm text-ink/70" dir="ltr">{d.vehicle} · {d.plate}</p>
          <span className="flex items-center gap-1 text-xs font-semibold text-green-dark"><CheckIcon className="h-3.5 w-3.5" />{t("verified")}</span>
          <span className="flex flex-wrap items-center justify-center gap-x-3">
            <RatingBadge rating={d.rating} inspected={d.inspection !== null} />
            <ClientStars rating={d.clientRating} count={d.clientRatings} />
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-mist p-3"><p className="text-xs text-ink/60">{t("profile_rides")}</p><p className="text-lg font-bold tabular-nums">{d.rides}</p></div>
          <div className="rounded-xl bg-mist p-3"><p className="text-xs text-ink/60">{t("profile_joined", { date: new Date(d.joinedAt).toLocaleDateString("fr-FR") })}</p></div>
        </div>
        {d.photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.photoUrl} alt={t("taxi_photo")} className="mt-3 max-h-56 w-full rounded-2xl object-cover" />
        )}
        <RatingDetails driver={d} />
        <button type="button" className="btn btn-primary mt-4 w-full" onClick={onChoose}>{t("taxi_choose")}</button>
      </div>
    </div>
  );
}

function RatingDetails({ driver }: { driver: Driver }) {
  const { t, lang } = useT();
  const app = useApp();
  const fmt = (ts: number) => new Date(ts).toLocaleDateString(lang === "ar" ? "ar" : lang === "so" ? "so" : lang === "en" ? "en-GB" : "fr-FR");
  const comments = app.comments.filter((c) => c.driverId === driver.id).slice(0, 5);
  if (!driver.inspection && comments.length === 0) return null;
  return (
    <div className="mt-3 grid gap-3 rounded-2xl bg-mist p-4">
      {driver.inspection && (
        <div className="grid gap-2">
          <p className="text-sm font-bold">
            {t("rate_inspection")}{" "}
            <span className="font-normal text-ink/60">· {t("rate_inspected_on", { date: fmt(driver.inspection.at) })}</span>
          </p>
          <RatingBar label={t("rate_car")} value={driver.inspection.car} />
          <RatingBar label={t("rate_clean")} value={driver.inspection.clean} />
          <RatingBar label={t("rate_ac")} value={driver.inspection.ac} />
        </div>
      )}
      {comments.length > 0 && (
        <div className="grid gap-2">
          <p className="text-sm font-bold">{t("comments_title")}</p>
          {comments.map((c) => (
            <p key={c.rideId} className="rounded-xl bg-white p-3 text-sm" dir="auto">
              {c.text}
              <span className="mt-1 block text-xs text-ink/60">
                {c.author} · {fmt(c.at)}
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function StarForm({ rideId }: { rideId: string }) {
  const { t } = useT();
  const act = useAct();
  const [stars, setStars] = useState(0);
  const [busy, setBusy] = useState(false);
  return (
    <section className="grid gap-2 rounded-2xl border border-line p-4">
      <h3 className="text-center font-bold">{t("stars_title")}</h3>
      <StarPicker value={stars} onChange={setStars} />
      <button
        type="button"
        className="btn btn-taxi"
        disabled={busy || stars === 0}
        onClick={() => {
          setBusy(true);
          act(rateRide(rideId, stars).finally(() => setBusy(false)));
        }}
      >
        {t("stars_send")}
      </button>
    </section>
  );
}

function CommentForm({ rideId }: { rideId: string }) {
  const { t } = useT();
  const act = useAct();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="grid gap-3 rounded-2xl border border-line p-4">
      <h3 className="font-bold">{t("rate_title")}</h3>
      <textarea
        className="field min-h-20"
        maxLength={300}
        aria-label={t("rate_comment")}
        placeholder={t("rate_comment")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <p className="text-xs text-ink/60">{t("rate_comment_hint")}</p>
      <button
        type="button"
        className="btn btn-taxi"
        disabled={busy || text.trim().length < 2}
        onClick={() => {
          setBusy(true);
          act(commentRide(rideId, text.trim()).finally(() => setBusy(false)));
        }}
      >
        {t("rate_send")}
      </button>
    </section>
  );
}
