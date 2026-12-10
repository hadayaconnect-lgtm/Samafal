"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { fmtNum } from "@/lib/pricing";
import { Avatar } from "./Avatar";
import { RenameBox } from "./RenameBox";

type Client = { id: string; name: string; phone: string; email: string; createdAt: number; blocked: boolean };
type Agg = { total: number; done: number; cancelled: number; spent: number; last: number };

const DAY = 86400000;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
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

  const label = (c: Client) => c.name || c.phone || c.email || "Client";

  const sorted = useMemo(() => {
    if (!clients) return [];
    const needle = norm(q.trim());
    return clients
      .filter((c) => !needle || norm(`${c.name} ${c.phone} ${c.email}`).includes(needle))
      .sort((a, b) => norm(label(a)).localeCompare(norm(label(b)), "fr"));
  }, [clients, q]);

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
            <Avatar name={label(open)} size={56} src={null} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-bold">{label(open)}</p>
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
              <a className="btn btn-sm border border-line bg-white" href={`tel:${open.phone}`}>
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

  return (
    <section className="grid gap-3">
      <h1 className="text-xl font-bold">Tableau de bord clients</h1>
      <div className="grid grid-cols-2 gap-2">
        {stat("Clients", clients.length)}
        {stat("Nouveaux (7 j)", clients.filter((c) => now - c.createdAt < 7 * DAY).length)}
        {stat("Actifs (30 j)", clients.filter((c) => (aggs.get(c.id)?.last ?? 0) > now - 30 * DAY).length)}
        {stat("Bloqués", clients.filter((c) => c.blocked).length)}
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
      {sorted.length === 0 ? (
        <p className="rounded-2xl bg-white p-3 text-xs text-ink/70">Aucun client.</p>
      ) : (
        sorted.slice(0, limit).map((c) => {
          const a = aggs.get(c.id);
          return (
            <div key={c.id} className="card grid gap-2 p-3">
              <div className="min-w-0">
                <p className="truncate font-bold">
                  {label(c)} {c.blocked && <span className="chip chip-bad">Bloqué</span>}
                </p>
                <p className="text-xs text-ink/60 tabular-nums" dir="ltr">
                  {c.phone || c.email || "—"} · {a?.total ?? 0} course(s) · {a?.cancelled ?? 0} annulée(s)
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn btn-sm bg-ink text-white" onClick={() => setOpenId(c.id)}>
                  Profil
                </button>
                <button type="button" disabled={busy} className="btn btn-sm border border-line bg-white" onClick={() => void toggleBlock(c)}>
                  {c.blocked ? "Débloquer" : "Bloquer"}
                </button>
              </div>
            </div>
          );
        })
      )}
      {sorted.length > limit && (
        <button type="button" className="btn btn-sm border border-line bg-white" onClick={() => setLimit(limit + 30)}>
          Voir plus ({Math.min(30, sorted.length - limit)} de plus)
        </button>
      )}
    </section>
  );
}
