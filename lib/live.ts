import type { Driver } from "./types";

/** Au-delà de ce délai sans nouvelle position, un chauffeur « disponible » n'est plus joignable (appli fermée). */
export const STALE_MS = 10 * 60 * 1000;

/** Disponible ET position récente : le seul cas où une course peut vraiment lui arriver. */
export const isLive = (d: Pick<Driver, "available" | "seenAt">, now: number) => d.available && now - d.seenAt < STALE_MS;
