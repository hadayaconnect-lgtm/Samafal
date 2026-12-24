"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fmtNum } from "@/lib/pricing";
import { Avatar } from "./Avatar";
import { RenameBox } from "./RenameBox";
import { badName } from "@/lib/names";
import { AlphaRail, alphaOf, scrollToLetter } from "./AlphaRail";
import { Fragment } from "react";
import { telHref, prettyPhone, intlPhone } from "@/lib/phone";

type Client = { id: string; name: string; phone: string; email: string; createdAt: number; blocked: boolean };
type Agg = { total: number; done: number; cancelled: number; spent: number; last: number };

const DAY = 86400000;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmtPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 11 && d.startsWith("253") ? `+253 ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}` : p;
};
const fmtDate = (ts: number) =>
  new Date(ts).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Djibouti" });

/** Tableau de bord des clients (administration) : compteurs, liste A à Z, profil, blocage. */
export function ClientsAdmin() {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [aggs, setAggs] = useState<Map<string, Agg>>(new Map());
  const [err, setErr] = useState(false);
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(30);
  const [showDel, setShowDel] = useState(false);

  const load = async () => {
    const [p, r] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone, email, created_at, blocked, role, space").eq("role", "client").or("space.eq.client,space.is.null").limit(5000),
      supabase.from("rides").select("client_id, status, price, created_at").order("created_at", { ascending: false }).limit(5000),
    ]);
    if (p.error || !p.data) {
      setErr(true);
      return;
    }
    setClients(
      p.data.map((x) => ({
        id: x.id as string,
        name: ((x.full_name as string | null) ?? "").trim(),
        phone: (x.phone as string | null) ?? "",
        email: (x.email as string | null) ?? "",
        createdAt: new Date(x.created_at as string).getTime(),
        blocked: Boolean(x.blocked),
      })),
    );
    const m = new Map<string, Agg>();
    for (const x of r.data ?? []) {
      const id = x.client_id as string;
      const a = m.get(id) ?? { total: 0, done: 0, cancelled: 0, spent: 0, last: 0 };
      const st = x.status as string;
      a.total += 1;
      if (st === "completed") {
        a.done += 1;
        a.spent += x.price as number;
      }
      if (st === "cancelled" || st === "declined") a.cancelled += 1;
      a.last = Math.max(a.last, new Date(x.created_at as string).getTime());
      m.set(id, a);
    }
    setAggs(m);
  };

  useEffect(() => {
    void load();
  }, []);

  const realName = (c: Client) => (c.name && !badName(c.name) ? c.name : "");
  const label = (c: Client) => realName(c) || c.phone || c.email || "Client";

  const live = useMemo(() => (clients ?? []).filter((c) => c.name.trim() !== "Compte supprimé"), [clients]);
  const deleted = useMemo(() => (clients ?? []).filter((c) => c.name.trim() === "Compte supprimé"), [clients]);
  const sorted = useMemo(() => {
    if (!clients) return [];
    const needle = norm(q.trim());
    return clients
      .filter((c) => c.name.trim() !== "Compte supprimé")
      .filter((c) => !needle || norm(`${c.name} ${c.phone} ${c.email}`).includes(needle))
      .sort((a, b) => Number(!realName(a)) - Number(!realName(b)) || norm(label(a)).localeCompare(norm(label(b)), "fr"));
  }, [clients, q]);

  const letterOf = (c: Client) => (realName(c) ? alphaOf(realName(c)) : "#");
  const pickLetter = (l: string) => {
    const idx = sorted.findIndex((c) => letterOf(c) === l);
    if (idx < 0) return;
    if (idx >= limit) setLimit(idx + 30);
    setTimeout(() => scrollToLetter(l), idx >= limit ? 80 : 0);
  };

  const toggleBlock = async (c: Client) => {
    setBusy(true);
    const { error } = await supabase.rpc("admin_set_blocked", { p_id: c.id, p_blocked: !c.blocked });
    setBusy(false);
    if (error) {
      window.alert("Impossible de modifier ce client. Le SQL « migration-clients » est-il lancé ?");
      return;
    }
    await load();
  };

  if (err) return <p className="rounded-2xl bg-white p-3 text-sm text-ink/70">Impossible de charger les clients.</p>;
  if (!clients) return <p className="p-3 text-sm text-ink/60">Chargement…</p>;

  const now = Date.now();
  const stat = (lab: string, value: number) => (
    <div className="rounded-xl bg-white p-3">
      <p className="text-xs text-ink/60">{lab}</p>
      <p className="text-xl font-bold tabular-nums">{fmtNum(value)}</p>
    </div>
  );

  const open = openId ? clients.find((c) => c.id === openId) : undefined;
  if (open) {
    const a = aggs.get(open.id) ?? { total: 0, done: 0, cancelled: 0, spent: 0, last: 0 };
    const row = (lab: string, v: string) => (
      <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
        <span className="text-ink/60">{lab}</span>
        <span className="min-w-0 break-words text-right" dir="ltr">{v}</span>
      </div>
    );
    return (
      <section className="grid gap-4">
        <button type="button" className="btn btn-ghost btn-sm w-fit" onClick={() => setOpenId(null)}>
          ← Retour
        </button>
        <div className="card grid gap-3 p-4">
          <div className="flex items-center gap-3">
            <Avatar name={realName(open) || "?"} size={56} src={null} />
            <div className="min-w-0 flex-1">
              <p className={`truncate text-lg font-bold ${realName(open) ? "" : "text-ink/60"}`}>{realName(open) || "Nom non renseigné"}</p>
              {open.blocked && <span className="chip chip-bad">Bloqué</span>}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {stat("Courses", a.total)}
            {stat("Terminées", a.done)}
            {stat("Annulées", a.cancelled)}
            {stat("Dépensé (FDJ)", a.spent)}
          </div>
          <div className="divide-y divide-line">
            {row("Téléphone", open.phone || "—")}
            {row("E-mail", open.email || "—")}
            {row("Inscrit le", fmtDate(open.createdAt))}
            {row("Dernière course", a.last ? fmtDate(a.last) : "—")}
          </div>
          <div className="flex flex-wrap gap-2">
            {open.phone && (
              <a className="btn btn-sm border border-line bg-white" href={telHref(open.phone)}>
                Appeler
              </a>
            )}
            <RenameBox key={open.id} id={open.id} current={open.name} onDone={load} />
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggleBlock(open)}
              className={`btn btn-sm border ${open.blocked ? "border-line bg-white" : "border-red-700 text-red-700 bg-white"}`}
            >
              {open.blocked ? "Débloquer" : "Bloquer"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const card = (c: Client) => {
        const a = aggs.get(c.id);
        const name = realName(c);
        const isNew = now - c.createdAt < 7 * DAY;
        const active = (a?.last ?? 0) > now - 30 * DAY;
        const i = sorted.indexOf(c);
        const L = letterOf(c);
        return (
          <Fragment key={c.id}>
            {i >= 0 && (i === 0 || letterOf(sorted[i - 1]) !== L) && (
              <p id={`alpha-${L}`} className="scroll-mt-4 px-1 pt-2 text-sm font-extrabold text-ink/60">
                {L}
              </p>
            )}
          <div className="card flex flex-wrap items-center gap-3 p-3">
            <button type="button" className="shrink-0" onClick={() => setOpenId(c.id)} aria-label={`Profil ${label(c)}`}>
              <Avatar name={name || "?"} size={44} src={null} />
            </button>
            <div className="min-w-0 flex-1 basis-40">
              <button type="button" className={`block max-w-full truncate text-left font-semibold underline-offset-2 hover:underline ${name ? "" : "text-ink/60"}`} onClick={() => setOpenId(c.id)}>
                {name || "Nom non renseigné"}
              </button>
              <p className="truncate text-sm text-ink/70 tabular-nums" dir="ltr">
                {c.phone ? fmtPhone(c.phone) : c.email || "—"}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {c.blocked && <span className="chip chip-bad">Bloqué</span>}
                {isNew && <span className="chip chip-warn">Nouveau</span>}
                {active && <span className="chip chip-ok">Actif</span>}
                <span className="chip">{a?.total ?? 0} course(s)</span>
                {(a?.cancelled ?? 0) > 0 && <span className="chip">{a?.cancelled} annulée(s)</span>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpenId(c.id)}>
                Profil
              </button>
              {c.phone && (
                <a className="btn btn-sm border border-line bg-white" href={telHref(c.phone)}>
                  Appeler
                </a>
              )}
              <button type="button" disabled={busy} className={`btn btn-sm border bg-white ${c.blocked ? "border-line" : "border-red-700 text-red-700"}`} onClick={() => void toggleBlock(c)}>
                {c.blocked ? "Débloquer" : "Bloquer"}
              </button>
            </div>
          </div>
          </Fragment>
        );
  };

  return (
    <section className="grid gap-3">
      <h1 className="text-xl font-bold">Tableau de bord clients</h1>
      <div className="grid grid-cols-2 gap-2">
        {stat("Clients", live.length)}
        {stat("Nouveaux (7 j)", live.filter((c) => now - c.createdAt < 7 * DAY).length)}
        {stat("Actifs (30 j)", live.filter((c) => (aggs.get(c.id)?.last ?? 0) > now - 30 * DAY).length)}
        {stat("Bloqués", live.filter((c) => c.blocked).length)}
      </div>
      <input
        className="field"
        type="search"
        placeholder="Nom ou téléphone"
        aria-label="Rechercher un client"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setLimit(30);
        }}
      />
      <div id="clients-list" className="grid gap-3">
      {sorted.length === 0 ? (
        <p className="rounded-2xl bg-white p-3 text-xs text-ink/70">Aucun client.</p>
      ) : (
        sorted.slice(0, limit).map((c) => card(c))
      )}
      </div>
      <AlphaRail anchorId="clients-list" letters={new Set(sorted.map(letterOf))} onPick={pickLetter} />
      {sorted.length > limit && (
        <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => setLimit(limit + 30)}>
          Voir plus ({Math.min(30, sorted.length - limit)} de plus)
        </button>
      )}
      {deleted.length > 0 && (
        <div className="grid gap-2">
          <button
            type="button"
            className="flex items-center justify-between rounded-2xl border border-line bg-white p-3 text-start text-sm font-semibold"
            onClick={() => setShowDel(!showDel)}
            aria-expanded={showDel}
          >
            <span>Comptes supprimés ({deleted.length})</span>
            <span className="text-ink/60">{showDel ? "Masquer ▴" : "Afficher ▾"}</span>
          </button>
          {showDel && <div className="grid gap-2 opacity-80">{deleted.map((c) => card(c))}</div>}
        </div>
      )}
    </section>
  );
}
