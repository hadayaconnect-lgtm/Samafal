"use client";

import { useBackStack } from "@/lib/useBackStack";
import { Fragment, useEffect, useState } from "react";
import { AdminStats } from "@/components/AdminStats";
import { DriverAvatar } from "@/components/Avatar";
import { DriverProfile } from "@/components/DriverProfile";
import { ClientsAdmin } from "@/components/ClientsAdmin";
import { AlphaRail, alphaOf } from "@/components/AlphaRail";
import { ThemeCord } from "@/components/ThemeCord";
import { useTheme } from "@/lib/theme";
import { AdminMap } from "@/components/AdminMap";
import { NewClientsBell } from "@/components/NewClientsBell";
import { AnnounceBox } from "@/components/AnnounceBox";
import { isLive } from "@/lib/live";
import { AuthGate } from "@/components/AuthGate";
import { ClientStars, RatingBadge, RatingInput } from "@/components/Rating";
import { useT } from "@/components/LangProvider";
import { TopBar } from "@/components/TopBar";
import { BottomNav, NavIcons, NAV_H, SettingsPanel } from "@/components/BottomNav";
import { deleteComment, deleteDriver, inspectDriver, refreshAll, setDriverStatus } from "@/lib/store";
import { RenameBox } from "@/components/RenameBox";
import { RequestTaxiPhoto } from "@/components/RequestTaxiPhoto";
import { useAct, useApp } from "@/lib/useApp";
import { fmtNum } from "@/lib/pricing";
import type { RideStatus } from "@/lib/types";
import { telHref, prettyPhone, intlPhone } from "@/lib/phone";

function InspectForm({ driverId, onDone }: { driverId: string; onDone: () => void }) {
  const { t } = useT();
  const act = useAct();
  const [v, setV] = useState({ car: 4, clean: 4, ac: 4 });
  const [notes, setNotes] = useState("");
  return (
    <div className="grid w-full gap-3 rounded-2xl bg-mist p-4">
      <h3 className="font-bold">{t("inspect_title")}</h3>
      <RatingInput label={t("rate_car")} value={v.car} onChange={(n) => setV({ ...v, car: n })} />
      <RatingInput label={t("rate_clean")} value={v.clean} onChange={(n) => setV({ ...v, clean: n })} />
      <RatingInput label={t("rate_ac")} value={v.ac} onChange={(n) => setV({ ...v, ac: n })} />
      <input className="field" maxLength={300} placeholder={t("inspect_notes")} aria-label={t("inspect_notes")} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { act(inspectDriver(driverId, { ...v, notes })); onDone(); }}>
          {t("inspect_save")}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDone}>{t("cancel")}</button>
      </div>
    </div>
  );
}

const isToday = (ts: number) => new Date(ts).toDateString() === new Date().toDateString();

const STATUS_KEY = {
  requested: "ride_requested",
  accepted: "ride_accepted",
  arrived: "ride_arrived",
  started: "ride_started",
  completed: "ride_completed",
  declined: "ride_declined",
  cancelled: "ride_cancelled",
} as const satisfies Record<RideStatus, string>;

type Filter = "all" | "pending" | "online" | "suspended";

function AdminShell({ title }: { title: string }) {
  const [theme, toggle] = useTheme();
  // La page entière (pas seulement la zone admin) prend la couleur du thème : plus de bande claire en haut.
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("tb-dark-page", theme === "dark");
    const meta = document.querySelector('meta[name="theme-color"]');
    const old = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", theme === "dark" ? "#0e1512" : "#0b3a26");
    return () => {
      el.classList.remove("tb-dark-page");
      if (meta && old) meta.setAttribute("content", old);
    };
  }, [theme]);
  return (
    <div className={`relative min-h-dvh bg-mist text-ink ${theme === "dark" ? "tb-dark" : ""}`} style={{ paddingBottom: NAV_H }}>
      <TopBar title={title} right={<NewClientsBell />} />
      <ThemeCord theme={theme} onToggle={toggle} />
      <main className="mx-auto grid max-w-3xl gap-5 p-4">
        <Dashboard />
      </main>
    </div>
  );
}

export default function AdminPage() {
  const { t } = useT();
  return (
    <AuthGate title={t("union_title")} role="union">
      {() => (
        <AdminShell title={t("union_title")} />
      )}
    </AuthGate>
  );
}

function Dashboard() {
  const { t } = useT();
  const app = useApp();
  const act = useAct();
  const [q, setQ] = useState("");
  const [qField, setQField] = useState<"all" | "name" | "plate" | "phone" | "car">("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [inspecting, setInspecting] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [fromTab, setFromTab] = useState<"history" | "map" | null>(null);
  const [tab, setTab] = useState<"dash" | "clients" | "map" | "history" | "settings">("dash");
  useBackStack((profileId ? 1 : 0) + (tab !== "dash" ? 1 : 0), () => {
    if (profileId) {
      setProfileId(null);
      if (fromTab) {
        setTab(fromTab);
        setFromTab(null);
      }
    } else if (tab !== "dash") setTab("dash");
  });
  const [histTab, setHistTab] = useState<"hist_done_col" | "hist_cancel_col">("hist_done_col");
  const [hq, setHq] = useState("");
  const [hRange, setHRange] = useState<"all" | "today" | "7" | "30">("all");
  const [hLimit, setHLimit] = useState(20);

  // Les chauffeurs supprimés ne sont plus listés ; leurs courses restent dans l'historique.
  const active = app.drivers.filter((d) => !d.deleted);
  const verified = active.filter((d) => d.verified);
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);
  const online = active.filter((d) => d.verified && !d.suspended && isLive(d, nowTick));
  const pending = active.filter((d) => !d.verified);
  const suspended = active.filter((d) => d.suspended);
  const doneRides = app.rides.filter((r) => r.status === "completed");
  const cancelledRides = app.rides.filter((r) => r.status === "cancelled" || r.status === "declined");
  const ridesToday = app.rides.filter((r) => isToday(r.createdAt));
  const volume = app.rides
    .filter((r) => r.status === "completed" && isToday(r.updatedAt))
    .reduce((sum, r) => sum + r.price, 0);

  const shown = [...active]
    .sort(
      (a, b) =>
        Number(a.verified) - Number(b.verified) ||
        a.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").localeCompare(b.name.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), "fr", { sensitivity: "base" }),
    )
    .filter((d) => {
      const strip = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const compact = (x: string) => strip(x).replace(/[\s\-+.]/g, "");
      const fields = { name: d.name, plate: d.plate, phone: d.phone, car: d.vehicle };
      const needle = strip(q.trim());
      const needleC = compact(q);
      if (needle) {
        const keys = qField === "all" ? (["name", "plate", "phone", "car"] as const) : ([qField] as const);
        const hit = keys.some((k) => strip(fields[k]).includes(needle) || (needleC !== "" && compact(fields[k]).includes(needleC)));
        if (!hit) return false;
      }
      if (filter === "pending") return !d.verified;
      if (filter === "online") return d.verified && !d.suspended && isLive(d, nowTick);
      if (filter === "suspended") return d.suspended;
      return true;
    });

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: t("filter_all"), count: active.length },
    { id: "pending", label: t("stat_pending"), count: pending.length },
    { id: "online", label: t("stat_online"), count: online.length },
    { id: "suspended", label: t("status_suspended"), count: suspended.length },
  ];

  const nav = (
    <BottomNav
      active={tab}
      onChange={setTab}
      tabs={[
        { id: "dash", label: "Chauffeurs", icon: NavIcons.car },
        { id: "clients", label: "Clients", icon: NavIcons.users },
        { id: "map", label: "Carte", icon: NavIcons.map },
        { id: "history", label: t("nav_history"), icon: NavIcons.history },
        { id: "settings", label: t("nav_settings"), icon: NavIcons.gear },
      ]}
    />
  );

  if (tab === "clients")
    return (
      <>
        <ClientsAdmin />
        {nav}
      </>
    );

  if (tab === "map")
    return (
      <>
        <AdminMap
          onProfile={(id) => {
            setFromTab("map");
            setProfileId(id);
            setTab("dash");
          }}
        />
        {nav}
      </>
    );

  if (tab === "settings")
    return (
      <>
        <div className="grid gap-3">
          <AnnounceBox />
          <SettingsPanel hideDelete />
        </div>
        {nav}
      </>
    );

  const profileDriver = profileId ? active.find((d) => d.id === profileId) : undefined;
  if (tab === "dash" && profileDriver)
    return (
      <>
        <DriverProfile
          driver={profileDriver}
          rides={app.rides}
          comments={app.comments}
          onBack={() => {
            setProfileId(null);
            if (fromTab) {
              setTab(fromTab);
              setFromTab(null);
            }
          }}
          actions={
            <>
              <RenameBox key={profileDriver.id} id={profileDriver.id} current={profileDriver.name} onDone={refreshAll} />
              <RequestTaxiPhoto key={`p${profileDriver.id}`} id={profileDriver.id} />
              <button
                type="button"
                className={`btn btn-sm ${profileDriver.verified ? "btn-ghost" : "btn-primary"}`}
                onClick={() => act(setDriverStatus(profileDriver.id, profileDriver.verified ? "pending" : "verified"))}
              >
                {t(profileDriver.verified ? "unvalidate" : "validate")}
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => act(setDriverStatus(profileDriver.id, profileDriver.suspended ? "verified" : "suspended"))}
              >
                {t(profileDriver.suspended ? "reactivate" : "suspend")}
              </button>
            </>
          }
        />
        {nav}
      </>
    );

  if (tab === "history") {
    const DAY = 86400000;
    const since = hRange === "today" ? new Date().setHours(0, 0, 0, 0) : hRange === "7" ? Date.now() - 7 * DAY : hRange === "30" ? Date.now() - 30 * DAY : 0;
    const needle = hq.trim().toLowerCase();
    const apply = (list: typeof app.rides) =>
      list.filter((r) => {
        if (r.createdAt < since) return false;
        if (!needle) return true;
        const drv = app.drivers.find((d) => d.id === r.driverId);
        const text = `${r.clientName} ${r.clientPhone} ${drv?.name ?? ""} ${r.pickupText} ${r.destText}`.toLowerCase();
        return text.includes(needle);
      });
    const fmtDay = (ts: number) => {
      const k = (x: number) => new Date(x).toLocaleDateString("fr-FR", { timeZone: "Africa/Djibouti" });
      if (k(ts) === k(Date.now())) return "Aujourd'hui";
      if (k(ts) === k(Date.now() - DAY)) return "Hier";
      return new Date(ts).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Djibouti" });
    };
    const cols = [
      { key: "hist_done_col", list: apply(doneRides), chip: "chip-ok" },
      { key: "hist_cancel_col", list: apply(cancelledRides), chip: "chip-bad" },
    ] as const;
    const ranges = [
      { id: "all", label: "Tout" },
      { id: "today", label: "Aujourd'hui" },
      { id: "7", label: "7 jours" },
      { id: "30", label: "30 jours" },
    ] as const;
    return (
      <>
      <section className="grid gap-2">
        <h2 className="text-lg font-bold">{t("recent_rides")}</h2>
        <div className="grid grid-cols-2 gap-2 md:hidden">
          {cols.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => { setHistTab(b.key); setHLimit(20); }}
              className={`flex items-center justify-center gap-2 rounded-full px-3 py-2.5 text-sm font-bold ${
                histTab === b.key ? "bg-ink text-white" : "bg-white text-ink/70"
              }`}
            >
              <span>{t(b.key)}</span>
              <span className={`chip ${b.chip}`}>{b.list.length}</span>
            </button>
          ))}
        </div>
        <input
          className="field"
          type="search"
          placeholder="Client, chauffeur ou lieu"
          aria-label="Rechercher dans l'historique"
          value={hq}
          onChange={(e) => { setHq(e.target.value); setHLimit(20); }}
        />
        <div className="flex flex-wrap gap-2" role="group">
          {ranges.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={hRange === f.id}
              onClick={() => { setHRange(f.id); setHLimit(20); }}
              className={`btn btn-sm border ${hRange === f.id ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 items-start gap-2 md:grid-cols-2">
          {cols.map((col) => {
            const shown = col.list.slice(0, hLimit);
            let lastDay = "";
            return (
              <div key={col.key} className={`min-w-0 gap-2 ${histTab === col.key ? "grid" : "hidden md:grid"}`}>
                <h3 className="hidden items-center justify-between text-sm font-bold md:flex">
                  <span>{t(col.key)}</span>
                  <span className={`chip ${col.chip}`}>{col.list.length}</span>
                </h3>
                {col.list.length === 0 ? (
                  <p className="rounded-2xl bg-white p-3 text-xs text-ink/70">{t("no_rides")}</p>
                ) : (
                  shown.map((r) => {
                    const drv = app.drivers.find((d) => d.id === r.driverId);
                    const day = fmtDay(r.createdAt);
                    const header = day !== lastDay;
                    lastDay = day;
                    return (
                      <div key={r.id} className="grid gap-2">
                        {header && <p className="mt-1 text-xs font-bold capitalize text-ink/60">{day}</p>}
                        <div className="card grid gap-2 p-3 text-xs">
                          <span className="font-semibold break-words">
                            {r.clientName} · {r.pickupText || t(`zone_${r.pickupZone}`)} → {r.destText || t(`zone_${r.destZone}`)}
                          </span>
                          <div className="flex items-center gap-2">
                            {drv && <DriverAvatar driver={drv} size={36} />}
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold">{drv?.name ?? "Chauffeur supprimé"}</p>
                              <p className="text-ink/60 tabular-nums">
                                Chauffeur · {new Date(r.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Djibouti" })}
                              </p>
                            </div>
                            <strong className="tabular-nums">{fmtNum(r.price)} {t("currency")}</strong>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {drv && (
                              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setFromTab("history"); setProfileId(drv.id); setTab("dash"); }}>
                                Profil chauffeur
                              </button>
                            )}
                            {drv?.phone && (
                              <a className="btn btn-ghost btn-sm border border-line" href={telHref(drv.phone)}>
                                Appeler chauffeur
                              </a>
                            )}
                            {r.clientPhone && (
                              <a className="btn btn-ghost btn-sm border border-line" href={telHref(r.clientPhone)}>
                                Appeler client
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {col.list.length > hLimit && (
                  <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => setHLimit(hLimit + 20)}>
                    Voir plus ({Math.min(20, col.list.length - hLimit)} de plus)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
        {nav}
      </>
    );
  }

  return (
    <>
      <h1 className="text-xl font-bold">Tableau de bord chauffeurs</h1>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-green p-4 text-white">
          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{t("stat_online")}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{online.length}</p>
        </div>
        <div className="rounded-2xl bg-ink p-4 text-white">
          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{t("stat_volume")}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{fmtNum(volume)}</p>
          <p className="text-xs opacity-80">{t("currency")}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/60">{t("stat_rides")}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{ridesToday.length}</p>
        </div>
        <button
          type="button"
          onClick={() => setFilter("pending")}
          className={`rounded-2xl p-4 text-start ${pending.length > 0 ? "bg-taxi text-ink" : "card"}`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{t("stat_pending")}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{pending.length}</p>
        </button>
      </section>

      <AdminStats rides={app.rides} drivers={app.drivers} />

      <section className="grid gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-bold">{t("drivers_list")}</h2>
          <p className="text-sm text-ink/60 tabular-nums">
            {t("stat_verified")} : {verified.length} / {active.length}
          </p>
        </div>

        <div>
          <label className="sr-only" htmlFor="q">{t("search")}</label>
          <input
            id="q"
            className="field"
            type="search"
            placeholder={t("search_drivers")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Chercher dans">
          {(
            [
              { id: "all", label: "Tout" },
              { id: "name", label: "Nom" },
              { id: "plate", label: "Plaque" },
              { id: "phone", label: "Numéro" },
              { id: "car", label: "Voiture" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={qField === f.id}
              onClick={() => setQField(f.id)}
              className={`btn btn-sm border ${qField === f.id ? "border-ink bg-ink text-white" : "border-line bg-white"}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2" role="group">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`btn btn-sm border ${
                filter === f.id ? "border-ink bg-ink text-white" : "border-line bg-white"
              }`}
            >
              {f.label}
              <span className={`tabular-nums ${filter === f.id ? "opacity-80" : "text-ink/50"}`}>{f.count}</span>
            </button>
          ))}
        </div>

        <div id="drivers-list" className="grid gap-2">
          {shown.map((d, i) => (
            <Fragment key={d.id}>
              {d.verified && (i === 0 || !shown[i - 1].verified || alphaOf(shown[i - 1].name) !== alphaOf(d.name)) && (
                <p id={`alpha-${alphaOf(d.name)}`} className="scroll-mt-4 px-1 pt-2 text-sm font-extrabold text-ink/60">
                  {alphaOf(d.name)}
                </p>
              )}
            <div className="card flex flex-wrap items-center gap-3 p-3">
              <button type="button" className="shrink-0" onClick={() => setProfileId(d.id)} aria-label={`${t("profile_open")} ${d.name}`}>
                <DriverAvatar driver={d} size={44} />
              </button>
              <div className="min-w-0 flex-1 basis-40">
                <button type="button" className="block max-w-full truncate text-left font-semibold underline-offset-2 hover:underline" onClick={() => setProfileId(d.id)}>
                  {d.name}
                </button>
                <p className="truncate text-sm text-ink/70" dir="ltr">
                  {d.vehicle} · {d.plate} · {prettyPhone(d.phone)}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {d.suspended ? (
                    <span className="chip chip-bad">{t("status_suspended")}</span>
                  ) : d.verified ? (
                    <span className="chip chip-ok">{t("verified")}</span>
                  ) : (
                    <span className="chip chip-warn">{t("stat_pending")}</span>
                  )}
                  {isLive(d, nowTick) && !d.suspended && d.verified && <span className="chip">{t("state_online")}</span>}
                  <RatingBadge rating={d.rating} inspected={d.inspection !== null} />
                  <ClientStars rating={d.clientRating} count={d.clientRatings} />
                </div>
                <p className="mt-1 text-xs text-ink/60">
                  {d.inspection
                    ? `${t("rate_inspected_on", { date: new Date(d.inspection.at).toLocaleDateString("fr-FR") })} · ${d.inspection.car}/${d.inspection.clean}/${d.inspection.ac}`
                    : t("rate_not_inspected")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setProfileId(d.id)}>
                  {t("profile_open")}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInspecting(inspecting === d.id ? null : d.id)}>
                  {t("inspect")}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${d.verified ? "btn-ghost" : "btn-primary"}`}
                  onClick={() => act(setDriverStatus(d.id, d.verified ? "pending" : "verified"))}
                >
                  {t(d.verified ? "unvalidate" : "validate")}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => act(setDriverStatus(d.id, d.suspended ? "verified" : "suspended"))}
                >
                  {t(d.suspended ? "reactivate" : "suspend")}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-bad"
                  onClick={() => setDeleting(deleting === d.id ? null : d.id)}
                >
                  {t("delete_driver")}
                </button>
              </div>
              {deleting === d.id && (
                <div className="grid w-full gap-3 rounded-2xl bg-bad/10 p-4" role="alert">
                  <p className="text-sm font-semibold">{t("delete_confirm", { name: d.name })}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => {
                        act(deleteDriver(d.id));
                        setDeleting(null);
                      }}
                    >
                      {t("delete_yes")}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDeleting(null)}>
                      {t("cancel")}
                    </button>
                  </div>
                </div>
              )}
              {inspecting === d.id && <InspectForm driverId={d.id} onDone={() => setInspecting(null)} />}
              {app.comments.some((c) => c.driverId === d.id) && (
                <details className="w-full text-sm">
                  <summary className="cursor-pointer font-semibold">
                    {t("comments_title")} ({app.comments.filter((c) => c.driverId === d.id).length})
                  </summary>
                  <div className="mt-2 grid gap-2">
                    {app.comments
                      .filter((c) => c.driverId === d.id)
                      .map((c) => (
                        <div key={c.rideId} className="flex items-start justify-between gap-3 rounded-xl bg-mist p-3">
                          <p dir="auto">
                            {c.text}
                            <span className="block text-xs text-ink/60">{c.author} · {new Date(c.at).toLocaleDateString("fr-FR")}</span>
                          </p>
                          <button type="button" className="btn btn-danger btn-sm shrink-0" onClick={() => act(deleteComment(c.rideId))}>
                            {t("comments_delete")}
                          </button>
                        </div>
                      ))}
                  </div>
                </details>
              )}
            </div>
            </Fragment>
          ))}
        </div>
        <AlphaRail anchorId="drivers-list" letters={new Set(shown.filter((d) => d.verified).map((d) => alphaOf(d.name)))} />

      </section>

      {nav}
    </>
  );
}
