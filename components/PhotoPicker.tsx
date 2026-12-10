"use client";

import { useRef, useState } from "react";
import { shrinkPhoto } from "@/lib/photo";
import { useT } from "./LangProvider";

/** Choix de la photo du taxi : caméra ou galerie. Renvoie la photo déjà réduite. */
export function PhotoPicker({ blob, onChange, kind = "taxi" }: { blob: Blob | null; onChange: (b: Blob | null) => void; kind?: "taxi" | "face" }) {
  const { t } = useT();
  const cam = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [err, setErr] = useState(false);

  async function pick(file?: File) {
    if (!file) return;
    setErr(false);
    try {
      const b = await shrinkPhoto(file);
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(b);
      });
      onChange(b);
    } catch {
      setErr(true);
    }
  }

  return (
    <div className="grid justify-items-center gap-3 text-center">
      {preview && blob ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="h-40 w-full max-w-xs rounded-2xl border-2 border-green object-cover" />
      ) : (
        <div className="grid h-40 w-full max-w-xs place-items-center rounded-2xl border-2 border-[#bfe6cf] bg-green-soft" aria-hidden="true">
          <span className="grid h-[74px] w-[74px] place-items-center rounded-full bg-white text-green shadow-sm">
            <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </span>
        </div>
      )}
      <p className="font-bold">{t(kind === "face" ? "face_photo_title" : "taxi_photo_title")}</p>
      <p className="text-sm text-ink/70">{t(kind === "face" ? "face_photo_help" : "taxi_photo_help")}</p>
      <div className="grid w-full max-w-xs gap-2">
        <button type="button" className="btn btn-ghost" onClick={() => cam.current?.click()}>
          📷 {t("taxi_photo_camera")}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => gal.current?.click()}>
          🖼 {t("taxi_photo_gallery")}
        </button>
      </div>
      {err && <p className="text-sm text-bad">{t("taxi_photo_error")}</p>}
      <input ref={cam} type="file" accept="image/*" capture={kind === "face" ? "user" : "environment"} hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={gal} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
