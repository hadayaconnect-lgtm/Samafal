import { isNativeApp } from "./notify";

const REMINDER_ID = 7701;
const CHANNEL = "taxibell-reminder";

/**
 * Rappel « vous êtes hors ligne » : une notification chaque matin à 8 h tant que le chauffeur est hors ligne
 * (application Android). Dès qu'il passe disponible, le rappel est annulé.
 */
export async function setOfflineReminder(on: boolean, title: string, body: string) {
  if (!isNativeApp()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    if (!on) {
      await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
      return;
    }
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") return;
    await LocalNotifications.createChannel({ id: CHANNEL, name: "Rappels", importance: 3, visibility: 1 });
    await LocalNotifications.schedule({
      notifications: [{ id: REMINDER_ID, title, body, channelId: CHANNEL, schedule: { on: { hour: 8, minute: 0 }, allowWhileIdle: true } }],
    });
  } catch {
    /* notifications indisponibles : le bandeau dans l'appli suffit */
  }
}
