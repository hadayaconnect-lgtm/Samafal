"use client";

import { RouteFromTo } from "./RouteFromTo";
import { useState } from "react";
import { DriverAvatar } from "./Avatar";
import { ClientStars, RatingBadge } from "./Rating";
import { useT } from "./LangProvider";
import { fmtNum } from "@/lib/pricing";
import type { Comment, Driver, Ride } from "@/lib/types";
import { telHref, prettyPhone, intlPhone } from "@/lib/phone";

/** Profil complet d'un chauffeur côté administration : infos, chiffres, courses et avis. */
export function DriverProfile({
  driver: d,
  rides,
  comments,
  onBack,
  actions,
}: {
  driver: Driver;
  rides: Ride[];
  comments: Comment[];
  onBack: () => void;
  /** Boutons d'action (valider, suspendre…) fournis par la page. */
  actions: React.ReactNode;
}) {
  const { t } = useT();
  const [all, setAll] = useState(false);

  const mine = rides.filter((r) => r.driverId === d.id).sort((a, b) => b.createdAt - a.createdAt);
  const done = mine.filter((r) => r.status === "completed");
  const cancelled = mine.filter((r) => r.status === "cancelled" || r.status === "declined");
  const earned = done.reduce((sum, r) => sum + r.price, 0);
  const list = all ? mine : mine.slice(0, 5);
  const myComments = comments.filter((c) => c.driverId === d.id);
  const wallets = d.wallets.length > 0 ? d.wallets : d.walletOperator ? [{ operator: d.walletOperator, number: d.walletNumber }] : [];

  const stat = (label: string, value: string) => (
    <div className="rounded-xl bg-mist p-3">
      <p className="text-xs text-ink/60">{label}</p>
      <p className="text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <span className="text-ink/60">{label}</span>
      <span className="min-w-0 break-words text-right" dir="ltr">{value}</span>
    </div>
  );

  return (
    <section className="grid gap-4">
      <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={onBack}>
        ← {t("profile_back")}
      </button>

      <div className="card grid gap-4 p-4">
        <div className="flex items-center gap-3">
          <DriverAvatar driver={d} size={56} zoom />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{d.name}</p>
            <p className="text-xs text-ink/60">
              {t("profile_joined", { date: new Date(d.joinedAt).toLocaleDateString("fr-FR") })}
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {d.suspended ? (
                <span className="chip chip-bad">{t("status_suspended")}</span>
              ) : d.verified ? (
                <span className="chip chip-ok">{t("verified")}</span>
              ) : (
                <span className="chip chip-warn">{t("stat_pending")}</span>
              )}
              {d.available && !d.suspended && d.verified && <span className="chip">{t("state_online")}</span>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {stat(t("profile_rides"), String(mine.length))}
          {stat(t("profile_done"), String(done.length))}
          {stat(t("profile_cancelled"), String(cancelled.length))}
          {stat(t("profile_earned"), `${fmtNum(earned)} ${t("currency")}`)}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RatingBadge rating={d.rating} inspected={d.inspection !== null} />
          <ClientStars rating={d.clientRating} count={d.clientRatings} />
        </div>

        <div className="divide-y divide-line">
          <h3 className="pb-1 text-sm font-bold">{t("profile_info")}</h3>
          {row(t("phone"), prettyPhone(d.phone))}
          {row(t("profile_plate"), `${d.plate} · ${d.vehicle}`)}
          {row(
            t("profile_wallets"),
            wallets.length > 0 ? (
              <span className="grid gap-0.5">
                {wallets.map((w) => (
                  <span key={w.operator}>{w.operator} · {w.number}</span>
                ))}
              </span>
            ) : (
              "-"
            ),
          )}
          {row(
            t("inspect"),
            d.inspection
              ? `${new Date(d.inspection.at).toLocaleDateString("fr-FR")} · ${d.inspection.car}/${d.inspection.clean}/${d.inspection.ac}`
              : t("rate_not_inspected"),
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <a className="btn btn-ghost btn-sm" href={telHref(d.phone)}>
            {t("profile_call")}
          </a>
          {actions}
        </div>
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-bold">{t("profile_history")}</h3>
        {list.length === 0 ? (
          <p className="rounded-2xl bg-white p-3 text-sm text-ink/70">{t("profile_none")}</p>
        ) : (
          list.map((r) => (
            <div key={r.id} className="card flex items-start justify-between gap-3 p-3 text-sm">
              <span className="min-w-0">
                <RouteFromTo size="sm" className="mb-1" from={r.pickupText || t(`zone_${r.pickupZone}`)} to={r.destText || t(`zone_${r.destZone}`)} />
                <span className="block text-xs text-ink/60">
                  {r.clientName} · {new Date(r.createdAt).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · {t(r.payment === "mobile" ? "pay_mobile" : "pay_cash")}
                </span>
                <span className="block text-xs text-ink/60">{t(STATUS[r.status])}</span>
              </span>
              <strong className="shrink-0 tabular-nums">{fmtNum(r.price)}</strong>
            </div>
          ))
        )}
        {mine.length > 5 && (
          <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={() => setAll((v) => !v)}>
            {all ? t("profile_less") : t("profile_all", { n: mine.length })}
          </button>
        )}
      </div>

      {myComments.length > 0 && (
        <div className="grid gap-2">
          <h3 className="text-sm font-bold">{t("comments_title")} ({myComments.length})</h3>
          {myComments.map((c) => (
            <p key={c.rideId} className="rounded-xl bg-mist p-3 text-sm" dir="auto">
              {c.text}
              <span className="block text-xs text-ink/60">{c.author} · {new Date(c.at).toLocaleDateString("fr-FR")}</span>
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

const STATUS = {
  requested: "ride_requested",
  accepted: "ride_accepted",
  arrived: "ride_arrived",
  started: "ride_started",
  completed: "ride_completed",
  declined: "ride_declined",
  cancelled: "ride_cancelled",
} as const;
