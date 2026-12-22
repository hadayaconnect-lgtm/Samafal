/** Numéro saisi librement (0025377…, 77 00 00 00, +253…) -> "+25377000000". */
export function intlPhone(p: string | null | undefined): string {
  const raw = (p ?? "").trim();
  let d = raw.replace(/\D/g, "");
  if (!d) return raw;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 8) d = "253" + d;
  return "+" + d;
}

/** Lien d'appel fiable. */
export const telHref = (p: string | null | undefined) => `tel:${intlPhone(p)}`;

/** Affichage : +253 77 00 00 00. */
export function prettyPhone(p: string | null | undefined): string {
  const n = intlPhone(p);
  const d = n.replace(/\D/g, "");
  return d.length === 11 && d.startsWith("253") ? `+253 ${d.slice(3, 5)} ${d.slice(5, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}` : n;
}
