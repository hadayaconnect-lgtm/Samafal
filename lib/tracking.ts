"use client";

/**
 * Suivi GPS du chauffeur en arrière-plan (application Android à partir de la version 9).
 *
 * Un service Android de premier plan (avec une notification permanente) garde le GPS actif, même quand
 * l'écran est verrouillé ou que TaxiBell est en arrière-plan, et envoie les positions DIRECTEMENT à la
 * fonction Supabase « driver-location », sans passer par le site (qui s'endort).
 * L'envoi utilise un secret propre au chauffeur, valable 16 h (fonction « tracking-secret »), et non la
 * session du site qui expire après environ 1 heure.
 *
 * Si le plugin n'est pas dans l'application installée (versions 8 et avant), nativeTrackingAvailable()
 * renvoie false et le site garde l'ancien suivi (position envoyée tant que l'application est ouverte).
 * Aucune permission « localisation en arrière-plan » n'est utilisée : seulement la localisation précise
 * et le service de premier plan démarré quand l'application est visible.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { supabase } from "./supabase";

type BgLocation = { latitude: number; longitude: number; accuracy?: number | null; time?: number | null };
type BgError = { code?: string; message?: string };
interface BgPlugin {
  start(
    options: {
      backgroundTitle?: string;
      backgroundMessage?: string;
      requestPermissions?: boolean;
      stale?: boolean;
      distanceFilter?: number;
      minIntervalMs?: number;
      url?: string;
      headers?: Record<string, string>;
    },
    callback: (location?: BgLocation, error?: BgError) => void,
  ): Promise<void>;
  stop(): Promise<void>;
  openSettings(): Promise<void>;
}

const Bg = registerPlugin<BgPlugin>("BackgroundGeolocation");

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://vhifrqcllkspckndwvkc.supabase.co";
// Nom réel de la fonction Supabase (« super-worker » : position + secret, vérification JWT désactivée).
const FN = "super-worker";
const FLAG = "taxibell:bg"; // « 1 » tant que le suivi natif est démarré
const DISCLOSED = "taxibell:bg-info"; // « 1 » quand le chauffeur a lu l'information et accepté

/** Réglages du suivi (modifiables après les essais sur le terrain). */
const SEND_EVERY_MS = 15000; // une position toutes les 15 s, même à l'arrêt (sinon un taxi garé paraît disparu)

export type TrackState = "on" | "denied" | "error" | "unavailable";

export const nativeTrackingAvailable = () =>
  typeof window !== "undefined" && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("BackgroundGeolocation");

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* stockage indisponible */
  }
};

/** Le chauffeur a-t-il déjà lu l'information sur le GPS et accepté ? */
export const trackingInfoAccepted = () => read(DISCLOSED) === "1";
export const acceptTrackingInfo = () => write(DISCLOSED, "1");

/**
 * Démarre le suivi : demande un secret au serveur, puis lance le service GPS natif.
 * onDenied est appelé si l'autorisation de localisation est refusée.
 */
export async function startNativeTracking(
  driverId: string,
  texts: { title: string; message: string },
  onDenied: () => void,
): Promise<TrackState> {
  if (!nativeTrackingAvailable()) return "unavailable";
  try {
    const { data, error } = await supabase.functions.invoke(FN, { body: { action: "start" } });
    const secret = (data as { secret?: string } | null)?.secret;
    if (error || !secret) return "error";

    await Bg.start(
      {
        backgroundTitle: texts.title,
        backgroundMessage: texts.message,
        requestPermissions: true,
        stale: false,
        distanceFilter: 0,
        minIntervalMs: SEND_EVERY_MS,
        url: `${SUPABASE_URL}/functions/v1/${FN}`,
        headers: { "x-driver": driverId, "x-secret": secret },
      },
      (_loc, err) => {
        if (err?.code === "NOT_AUTHORIZED") {
          write(FLAG, null);
          onDenied();
        }
      },
    );
    write(FLAG, "1");
    return "on";
  } catch (e) {
    const code = (e as BgError)?.code;
    // Déjà démarré dans cette session : c'est bon.
    if (code === "ALREADY_STARTED") {
      write(FLAG, "1");
      return "on";
    }
    if (code === "NOT_AUTHORIZED") return "denied";
    return "error";
  }
}

/** Arrête le suivi et révoque le secret : plus aucune position n'est acceptée par le serveur. */
export async function stopNativeTracking(): Promise<void> {
  if (!nativeTrackingAvailable()) return;
  const wasOn = read(FLAG) === "1";
  try {
    await Bg.stop();
  } catch {
    /* rien à arrêter */
  }
  if (!wasOn) return;
  write(FLAG, null);
  try {
    await supabase.functions.invoke(FN, { body: { action: "revoke" } });
  } catch {
    /* le secret expire de toute façon après 16 h */
  }
}

/** Ouvre les réglages de TaxiBell sur le téléphone (autorisation refusée). */
export async function openTrackingSettings() {
  try {
    await Bg.openSettings();
  } catch {
    /* réglages indisponibles */
  }
}
