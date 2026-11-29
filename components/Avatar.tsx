/** Pastille avec les initiales d'une personne, ou la photo (du taxi) si elle existe. */
export function Avatar({ name, size = 40, src }: { name: string; size?: number; src?: string | null }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 rounded-full border-2 border-green bg-green-soft object-cover" />;
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className="inline-grid shrink-0 place-items-center rounded-full bg-green-soft font-bold text-green-dark"
    >
      {initials}
    </span>
  );
}
