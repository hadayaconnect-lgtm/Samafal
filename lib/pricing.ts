/** Le client propose son prix ; le chauffeur accepte ou refuse. */
export const MIN_OFFER = 500;
export const MAX_OFFER = 20000;
export const OFFER_STEP = 100;
export const DEFAULT_OFFER = 500;

/** Minimum selon la zone : Balbala = 1000 FDJ ; PK (PK12, PK13, PK25…) = plus de 1000 FDJ, donc 1100 au moins. Ailleurs : 0 (pas de minimum de zone). */
const BALBALA_RE = /balbala/i;
const PK_RE = /\bpk\s*-?\s*\d+/i;
export const zoneMinOffer = (from: string, to: string) =>
  PK_RE.test(from) || PK_RE.test(to) ? 1100 : BALBALA_RE.test(from) || BALBALA_RE.test(to) ? 1000 : 0;

/** Prix conseillé selon la distance par la route : 500 FDJ jusqu'à 3 km, puis + 100 FDJ par km (jamais sous le minimum de zone). */
export const suggestedOffer = (km: number, zoneMin = 0) =>
  Math.min(MAX_OFFER, Math.max(zoneMin, MIN_OFFER, Math.round((500 + Math.max(0, km - 3) * 100) / OFFER_STEP) * OFFER_STEP));
/** Prix trop bas : sous le minimum de zone, ou sous 70 % du prix conseillé pour la distance. La course sera probablement refusée. */
export const isLowOffer = (offer: number, km: number | null, zoneMin = 0) =>
  offer < zoneMin || (km !== null && offer < suggestedOffer(km) * 0.7);

/** Portefeuilles mobile money acceptés (même liste dans la base : migration-operateurs.sql). */
export const WALLET_OPERATORS = ["D-Money", "Waafi", "CAC Pay", "Sabapay", "Dahab Plus", "Eximpay", "BCI-Pay"];

/** Date et heure lisibles (ex. « 21 nov. 2026, 07:30 »). */
export const fmtDateTime = (ms: number, lang: string) =>
  new Date(ms).toLocaleString(lang === "ar" ? "ar" : lang === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short" });

/** Une course planifiée devient « en cours » dans l'application une heure avant l'heure du rendez-vous. */
export const PLAN_WINDOW_MS = 60 * 60 * 1000;
/** Délai minimal entre la réservation et le rendez-vous. */
export const MIN_LEAD_MS = 30 * 60 * 1000;

export const fmtNum = (n: number) => n.toLocaleString("fr-FR");
