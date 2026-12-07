"use client";

import { useState } from "react";
import { ChevronIcon } from "./Icons";
import { StarsStatic } from "./Rating";
import { useT } from "./LangProvider";
import { fmtNum } from "@/lib/pricing";
import { useApp } from "@/lib/useApp";
import type { Ride, RideStatus } from "@/lib/types";

const STATUS_KEY = {
  requested: "ride_requested",
  accepted: "ride_accepted",
  arrived: "ride_arrived",
  started: "ride_started",
  completed: "ride_completed",
  declined: "ride_declined",
  cancelled: "ride_cancelled",
} as const satisfies Record<RideStatus, string>;

/**
 * Liste des courses passées. mode « client » : on voit le chauffeur et la note donnée.
 * mode « driver » : on voit le client et la note reçue.
 */
export function RideHistory({ rides, mode, limit = 30 }: { rides: Ride[]; mode: "client" | "driver"; limit?: number }) {
  const { t, lang } = useT();
  const app = useApp();
  const locale = lang === "ar" ? "ar" : lang === "so" ? "so" : lang === "en" ? "en-GB" : "fr-FR";
  const past = rides
    .filter((r) => r.status === "completed" || r.status === "cancelled" || r.status === "declined")
    .sort((a, b) => b.createdAt - a.createdAt);
  const done = past.filter((r) => r.status === "completed");
  const sum = done.reduce((s, r) => s + r.price, 0);

  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [calOpen, setCalOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const rideDay = (r: Ride) => new Date(r.scheduledAt ?? r.createdAt).toDateString();
  const counts = new Map<string, number>();
  for (const r of past) counts.set(rideDay(r), (counts.get(rideDay(r)) ?? 0) + 1);

  if (past.length === 0) return <p className="rounded-2xl bg-mist p-4 text-sm">{t("history_empty")}</p>;

  const shown = picked ? past.filter((r) => rideDay(r) === picked) : past.slice(0, limit);
  const dayKey = (r: Ride) => new Date(r.scheduledAt ?? r.createdAt).toDateString();
  const days: { key: string; ms: number; items: Ride[] }[] = [];
  for (const r of shown) {
    const k = dayKey(r);
    const last = days[days.length - 1];
    if (last && last.key === k) last.items.push(r);
    else days.push({ key: k, ms: r.scheduledAt ?? r.createdAt, items: [r] });
  }
  const startOf = (ms: number) => new Date(new Date(ms).toDateString()).getTime();
  const dayLabel = (ms: number) => {
    const diff = Math.round((startOf(Date.now()) - startOf(ms)) / 86400000);
    if (diff <= 1 && diff >= 0 && lang !== "so") {
      const w = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-diff, "day");
      return w.charAt(0).toLocaleUpperCase(locale) + w.slice(1);
    }
    return new Date(ms).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  };

  const first = (month.getDay() + 6) % 7; // lundi = 0
  const nDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: nDays }, (_, i) => i + 1)];
  const monday = new Date(2024, 0, 1);
  const wd = Array.from({ length: 7 }, (_, i) =>
    new Date(monday.getFullYear(), 0, 1 + i).toLocaleDateString(locale, { weekday: "narrow" }),
  );
  const calendar = (
    <section className="card grid gap-1 p-3" aria-label="calendrier">
      <div className="flex items-center justify-between">
        <button type="button" className="btn btn-ghost btn-sm h-11 w-11 p-0" aria-label="‹" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
          <ChevronIcon className="h-4 w-4 -scale-x-100 rtl:scale-x-100" />
        </button>
        <span className="text-sm font-bold capitalize">{month.toLocaleDateString(locale, { month: "long", year: "numeric" })}</span>
        <button type="button" className="btn btn-ghost btn-sm h-11 w-11 p-0" aria-label="›" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
          <ChevronIcon className="h-4 w-4 rtl:-scale-x-100" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-xs" dir="ltr">
        {wd.map((w, i) => (
          <span key={i} className="font-semibold text-ink/50">{w}</span>
        ))}
        {cells.map((c, i) => {
          if (c === null) return <span key={i} />;
          const key = new Date(month.getFullYear(), month.getMonth(), c).toDateString();
          const n = counts.get(key) ?? 0;
          const on = picked === key;
          return (
            <button
              key={i}
              type="button"
              disabled={n === 0}
              onClick={() => {
                setPicked(on ? null : key);
                if (!on) setCalOpen(false);
              }}
              className={`mx-auto flex h-11 w-11 flex-col items-center justify-center rounded-full tabular-nums ${
                on ? "bg-green font-bold text-white" : n > 0 ? "font-bold text-ink" : "text-ink/30"
              }`}
            >
              {c}
              {n > 0 && <span className={`-mt-0.5 h-1 w-1 rounded-full ${on ? "bg-white" : "bg-green"}`} />}
            </button>
          );
        })}
      </div>
      {picked && (
        <button type="button" className="btn btn-ghost btn-sm w-fit justify-self-center" onClick={() => setPicked(null)}>
          ✕
        </button>
      )}
    </section>
  );

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-green-dark tabular-nums">
          {t("history_total", { n: done.length, sum: fmtNum(sum), cur: t("currency") })}
        </p>
        <button
          type="button"
          aria-expanded={calOpen}
          onClick={() => setCalOpen((v) => !v)}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-green px-4 text-sm font-bold text-white shadow-sm active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4.5" width="18" height="16" rx="3" />
            <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
          </svg>
          {picked ? new Date(picked).toLocaleDateString(locale, { day: "numeric", month: "short" }) : t("hist_calendar")}
        </button>
      </div>
      {calOpen && calendar}
      {days.map((d) => (
        <section key={d.key} className="grid gap-2">
          <h3 className="mt-2 flex items-baseline justify-between gap-2 border-b border-line pb-1 text-sm font-bold">
            <span>{dayLabel(d.ms)}</span>
            <span className="text-xs font-semibold tabular-nums text-ink/60">
              {fmtNum(d.items.filter((r) => r.status === "completed").reduce((x, r) => x + r.price, 0))} {t("currency")}
            </span>
          </h3>
      <ul className="grid gap-2">
        {d.items.map((r) => {
          const who = mode === "client" ? app.drivers.find((d) => d.id === r.driverId)?.name ?? "" : r.clientName;
          return (
            <li key={r.id} className="card grid gap-1 p-3 text-sm">
              {r.kind === "sambil" && <p className="text-xs font-bold text-green-dark">📦 {t("sambil_tag")} · {r.parcel}</p>}
              <p className="flex flex-wrap items-center gap-x-2">
                <strong>{r.pickupText || t(`zone_${r.pickupZone}`)}</strong>
                <ChevronIcon className="h-3.5 w-3.5 text-ink/50 rtl:-scale-x-100" />
                <strong>{r.destText || t(`zone_${r.destZone}`)}</strong>
                <span className="ms-auto font-bold tabular-nums">
                  {fmtNum(r.price)} {t("currency")}
                </span>
              </p>
              <p className="flex flex-wrap items-center justify-between gap-x-3 text-xs text-ink/70">
                <span dir="auto">
                  {who} · {new Date(r.scheduledAt ?? r.createdAt).toLocaleTimeString(locale, { timeStyle: "short" })}
                </span>
                <span className={r.status === "completed" ? "font-semibold text-green-dark" : "font-semibold text-bad"}>
                  {t(STATUS_KEY[r.status])}
                </span>
              </p>
              {r.status === "completed" && (
                <p className="flex items-center gap-2 text-xs text-ink/70">
                  {t(mode === "client" ? "hist_rating_given" : "hist_rating_got")} :
                  {r.stars ? <StarsStatic value={r.stars} /> : <span>{t("hist_not_rated")}</span>}
                </p>
              )}
            </li>
          );
        })}
      </ul>
        </section>
      ))}
    </div>
  );
}
