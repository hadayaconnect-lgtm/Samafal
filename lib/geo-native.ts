"use client";

/**
 * Localisation native (application Android à partir de la version 8) : la position est demandée
 * directement à Android, sans passer par le moteur web. Si la fonction native n'est pas dans
 * l'application installée (versions 6 et 7), hasNativeGeo() renvoie false et le site utilise
 * l'ancienne méthode.
 */
import { Capacitor } from "@capacitor/core";

export type NativeGeo = "ok" | "denied" | "off";

export const hasNativeGeo = () =>
  typeof window !== "undefined" && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Geolocation");

/** ok = position disponible · denied = autorisation refusée · off = localisation du téléphone éteinte. */
export async function nativeGeoCheck(): Promise<NativeGeo> {
  const { Geolocation } = await import("@capacitor/geolocation");
  try {
    let p = await Geolocation.checkPermissions();
    if (p.location === "prompt" || p.location === "prompt-with-rationale") p = await Geolocation.requestPermissions();
    if (p.location !== "granted" && p.coarseLocation !== "granted") return "denied";
  } catch {
    // La vérification échoue quand la localisation du téléphone est éteinte.
    return "off";
  }
  try {
    await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    return "ok";
  } catch (e) {
    // Délai dépassé alors que le GPS est allumé : le premier point arrive lentement, on entre quand même.
    const msg = String((e as { message?: string })?.message ?? e).toLowerCase();
    return msg.includes("time") ? "ok" : "off";
  }
}

/** Ouvre directement l'écran de réglages concerné : localisation (GPS éteint) ou autorisations de TaxiBell (refusée). */
export async function openLocationSettings(denied: boolean) {
  try {
    const { NativeSettings, AndroidSettings } = await import("capacitor-native-settings");
    await NativeSettings.openAndroid({
      option: denied ? AndroidSettings.ApplicationDetails : AndroidSettings.Location,
    });
  } catch {
    /* réglages indisponibles : l'utilisateur suit les consignes écrites */
  }
}
