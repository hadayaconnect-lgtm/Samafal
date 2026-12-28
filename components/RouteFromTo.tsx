"use client";

import { useT } from "@/components/LangProvider";

/** Départ → destination, en deux lignes claires reliées par un trait pointillé. */
export function RouteFromTo({
  from,
  to,
  size = "lg",
  className = "",
}: {
  from: string;
  to: string;
  size?: "lg" | "sm";
  className?: string;
}) {
  const { t } = useT();
  const big = size === "lg";
  const place = big ? "text-xl font-extrabold leading-tight" : "text-base font-bold leading-tight";
  const dot = big ? "h-3 w-3" : "h-2.5 w-2.5";
  return (
    <div className={`grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 ${className}`}>
      <div className="flex flex-col items-center pt-1.5" aria-hidden="true">
        <span className={`${dot} shrink-0 rounded-full bg-ok`} />
        <span className="my-1 w-0 flex-1 border-s-2 border-dashed border-ink/30" />
        <span className={`${dot} shrink-0 rounded-[3px] bg-bad`} />
      </div>
      <div className="grid min-w-0 gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink/60">{t("from_label")}</p>
          <p className={`${place} break-words`}>{from}</p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink/60">{t("to_label")}</p>
          <p className={`${place} break-words`}>{to}</p>
        </div>
      </div>
    </div>
  );
}
