import { ZoomPhoto } from "@/components/ZoomPhoto";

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

/** Visage du chauffeur en grand, avec une petite vignette de son taxi. Sans visage, la photo du taxi sert d'avatar. */
export function DriverAvatar({ driver, size = 40, zoom = false }: { driver: { name: string; photoUrl: string | null; faceUrl: string | null }; size?: number; zoom?: boolean }) {
  const main = driver.faceUrl ?? driver.photoUrl;
  const thumb = driver.faceUrl && driver.photoUrl ? driver.photoUrl : null;
  const t = Math.round(size * 0.5);
  const body = (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <Avatar name={driver.name} size={size} src={main} />
      {thumb && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumb}
          alt=""
          width={t}
          height={t}
          style={{ width: t, height: t, right: -t * 0.2, bottom: -t * 0.15 }}
          className="absolute rounded-lg border-2 border-white bg-green-soft object-cover"
        />
      )}
    </span>
  );
  return zoom ? <ZoomPhoto driver={driver}>{body}</ZoomPhoto> : body;
}
