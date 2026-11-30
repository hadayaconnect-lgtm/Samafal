"use client";

import { useEffect, useState } from "react";
import { loadAddrs, saveAddrs, type SavedAddr } from "@/lib/saved-addresses";
import { addrIconKey, PI } from "./ProfileIcons";
import { useT } from "./LangProvider";

/** « Mes adresses » : Maison, Bureau, autres. Enregistrées sur le téléphone du client. */
export function SavedAddresses() {
  const { t } = useT();
  const [list, setList] = useState<SavedAddr[]>([]);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<SavedAddr["kind"]>("home");
  const [name, setName] = useState("");
  const [text, setText] = useState("");

  useEffect(() => setList(loadAddrs()), []);

  const labelOf = (a: SavedAddr) => (a.kind === "home" ? t("addr_home") : a.kind === "work" ? t("addr_work") : a.name || t("addr_other"));

  function add() {
    const txt = text.trim().slice(0, 80);
    if (txt.length < 2) return;
    const next = [...list, { id: String(Date.now()), kind, name: kind === "other" ? name.trim().slice(0, 30) : "", text: txt }];
    setList(next);
    saveAddrs(next);
    setAdding(false);
    setText("");
    setName("");
  }
  function remove(id: string) {
    const next = list.filter((a) => a.id !== id);
    setList(next);
    saveAddrs(next);
  }

  return (
    <section className="grid gap-2" aria-label={t("prof_addresses")}>
      <h2 className="text-sm font-extrabold">{t("prof_addresses")}</h2>
      <div className="card overflow-hidden">
        {list.length === 0 && !adding && <p className="p-4 text-sm text-ink/60">{t("addr_none")}</p>}
        {list.map((a) => (
          <div key={a.id} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-green-soft text-green-dark" aria-hidden="true">{(() => { const I = addrIconKey(a.kind); return <I />; })()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{labelOf(a)}</span>
              <span className="block truncate text-sm text-ink/70">{a.text}</span>
            </span>
            <button type="button" className="px-2 py-1 text-lg text-ink/50" aria-label={t("addr_del")} onClick={() => remove(a.id)}><PI.close className="h-4 w-4" /></button>
          </div>
        ))}
        {adding ? (
          <div className="grid gap-2 border-t border-line p-4">
            <div className="grid grid-cols-3 gap-2" role="group">
              {(["home", "work", "other"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                  className={`btn btn-sm border ${kind === k ? "border-green bg-green-soft font-extrabold text-green-dark ring-2 ring-green" : "border-line bg-white font-normal"}`}
                >
                  <span className="me-1 inline-block align-middle">{(() => { const I = addrIconKey(k); return <I className="h-4 w-4" />; })()}</span>{t(k === "home" ? "addr_home" : k === "work" ? "addr_work" : "addr_other")}
                </button>
              ))}
            </div>
            {kind === "other" && (
              <input className="field" value={name} maxLength={30} placeholder={t("addr_name_ph")} onChange={(e) => setName(e.target.value)} />
            )}
            <input className="field" value={text} maxLength={80} placeholder={t("addr_text_ph")} autoComplete="off" onChange={(e) => setText(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(false)}>{t("switch_no")}</button>
              <button type="button" className="btn btn-taxi btn-sm" onClick={add}>{t("addr_save")}</button>
            </div>
          </div>
        ) : (
          list.length < 10 && (
            <button type="button" className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-start first:border-t-0" onClick={() => setAdding(true)}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-taxi/20 text-ink" aria-hidden="true"><PI.plus /></span>
              <span className="font-bold">{t("addr_add")}</span>
            </button>
          )
        )}
      </div>
    </section>
  );
}
