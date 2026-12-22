"use client";

import { useId, useState, type ChangeEvent } from "react";
import type { Key } from "@/lib/i18n";
import { uploadTaxiPhoto, type NewDriver } from "@/lib/store";
import { PhotoPicker } from "./PhotoPicker";
import { WALLET_OPERATORS } from "@/lib/pricing";
import { useT } from "./LangProvider";
import { telHref, prettyPhone, intlPhone } from "@/lib/phone";

const EMPTY: NewDriver = {
  name: "",
  phone: "",
  plate: "",
  vehicle: "",
  wallets: [],
};

export function DriverForm({
  submitKey,
  onSubmit,
  initial,
}: {
  submitKey: Key;
  onSubmit: (d: NewDriver) => Promise<void> | void;
  /** Nom et téléphone déjà donnés à la connexion : on ne les redemande pas. */
  initial?: { name?: string; phone?: string };
}) {
  const { t } = useT();
  const uid = useId();
  const [f, setF] = useState<NewDriver>(() => ({
    ...EMPTY,
    name: initial?.name ?? "",
    phone: initial?.phone ?? "",
  }));
  // Paiements mobiles acceptés : opérateur → numéro (D-Money coché au départ, avec le téléphone du chauffeur).
  const [wal, setWal] = useState<Record<string, string>>({ "D-Money": initial?.phone ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [photo, setPhoto] = useState<Blob | null>(null);

  const set = (k: keyof NewDriver) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const ok = f.name.trim().length > 1 && f.phone.trim().length > 5 && f.plate.trim().length > 0 && photo !== null && Object.keys(wal).length > 0;

  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ok) return;
        setBusy(true);
        setError(false);
        try {
          const photoUrl = await uploadTaxiPhoto(photo!);
          await onSubmit({
          name: f.name.trim(),
          phone: intlPhone(f.phone),
          plate: f.plate.trim(),
          vehicle: f.vehicle.trim(),
          wallets: WALLET_OPERATORS.filter((o) => o in wal).map((o) => ({ operator: o, number: (wal[o] ?? "").trim() || f.phone.trim() })),
          photoUrl,
          });
          setF(EMPTY);
          setWal({ "D-Money": "" });
          setPhoto(null);
        } catch {
          setError(true);
        }
        setBusy(false);
      }}
    >
      <PhotoPicker blob={photo} onChange={setPhoto} />
      <div>
        <label className="label" htmlFor={`${uid}-name`}>{t("full_name")}</label>
        <input id={`${uid}-name`} className="field" value={f.name} onChange={set("name")} autoComplete="name" />
      </div>
      <div>
        <label className="label" htmlFor={`${uid}-phone`}>{t("phone")}</label>
        <input id={`${uid}-phone`} className="field" value={f.phone} onChange={set("phone")} inputMode="tel" placeholder="+253 77 00 00 00" dir="ltr" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor={`${uid}-plate`}>{t("plate")}</label>
          <input id={`${uid}-plate`} className="field" value={f.plate} onChange={set("plate")} dir="ltr" />
        </div>
        <div>
          <label className="label" htmlFor={`${uid}-vehicle`}>{t("vehicle")}</label>
          <input id={`${uid}-vehicle`} className="field" value={f.vehicle} onChange={set("vehicle")} dir="ltr" />
        </div>
      </div>
      <fieldset className="grid gap-2">
        <legend className="label">{t("wallets_title")}</legend>
        <p className="-mt-1 text-xs text-ink/60">{t("wallets_hint")}</p>
        {WALLET_OPERATORS.map((o) => {
          const on = o in wal;
          return (
            <div key={o} className={`grid gap-2 rounded-2xl border p-3 ${on ? "border-green bg-green-soft" : "border-line bg-white"}`}>
              <label className="flex items-center gap-3 font-semibold">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#166534]"
                  checked={on}
                  onChange={(e) =>
                    setWal((p) => {
                      const n = { ...p };
                      if (e.target.checked) n[o] = f.phone;
                      else delete n[o];
                      return n;
                    })
                  }
                />
                {o}
              </label>
              {on && (
                <input
                  className="field"
                  aria-label={`${t("wallet_number")} ${o}`}
                  value={wal[o]}
                  onChange={(e) => setWal((p) => ({ ...p, [o]: e.target.value }))}
                  inputMode="tel"
                  dir="ltr"
                />
              )}
            </div>
          );
        })}
      </fieldset>
      {error && <p className="text-sm text-bad">{t("register_error")}</p>}
      <button type="submit" className="btn btn-primary" disabled={!ok || busy}>
        {t(submitKey)}
      </button>
    </form>
  );
}
