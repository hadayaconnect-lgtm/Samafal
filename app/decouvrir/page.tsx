import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY, CONTACT_EMAIL } from "@/lib/config";

/** Passer à true le jour où TaxiBell est publié (production) sur Google Play. */
const PLAY_LIVE = false;
const PLAY_URL = "https://play.google.com/store/apps/details?id=com.hadayaconnect.taxibell";

export const metadata: Metadata = {
  title: "TaxiBell — Le taxi, à portée de main | Djibouti",
  description:
    "TaxiBell : voyez les taxis vérifiés autour de vous, proposez votre prix, réservez maintenant ou à l’avance, payez en espèces ou par mobile money. Djibouti.",
  alternates: { canonical: "https://taxibell.vercel.app/decouvrir" },
  openGraph: {
    title: "TaxiBell — Le taxi, à portée de main",
    description: "Réservez un taxi vérifié à Djibouti : maintenant ou à l’avance.",
    url: "https://taxibell.vercel.app/decouvrir",
    siteName: "TaxiBell",
    images: ["/icon-512.png"],
    locale: "fr_FR",
    type: "website",
  },
};

const FEATURES = [
  ["Taxis vérifiés", "Voyez en direct les chauffeurs autour de vous, leur temps d’arrivée et leur note."],
  ["Votre trajet, votre prix", "Indiquez le départ et l’arrivée, proposez votre montant, réservez en quelques secondes."],
  ["Maintenant ou à l’avance", "Besoin d’un taxi tout de suite ? Ou prévoyez-le : choisissez la date et l’heure."],
  ["Paiement flexible", "Espèces, D-Money, Waafi, CAC Pay, Sabapay, Dahab Plus, Eximpay, BCI-Pay."],
  ["Pour les chauffeurs", "Recevez les demandes avec la sonnerie TaxiBell et acceptez en un geste."],
  ["Notes et avis", "Chaque course peut être notée pour une mobilité plus sûre."],
];

const STEPS = [
  ["1", "Ouvrez TaxiBell", "Autorisez la position et connectez-vous avec un code reçu par e-mail."],
  ["2", "Choisissez votre course", "Réservez maintenant ou planifiez une course à l’avance."],
  ["3", "Montez à bord", "Suivez votre chauffeur, payez comme vous voulez, puis notez la course."],
];

export default function Decouvrir() {
  return (
    <main className="min-h-screen bg-ink text-white">
      <section className="mx-auto grid max-w-5xl gap-8 px-5 pb-12 pt-12 md:grid-cols-2 md:items-center">
        <div className="grid gap-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-512.png" alt="Logo TaxiBell" width={88} height={88} className="rounded-2xl" />
          <h1 className="text-4xl font-black leading-tight md:text-5xl">
            TaxiBell<span className="block text-taxi">Le taxi, à portée de main.</span>
          </h1>
          <p className="text-lg text-white/80">
            L’application de taxi de Djibouti : des chauffeurs vérifiés, un prix que vous proposez, et un paiement
            en espèces ou par mobile money.
          </p>
          <div className="flex flex-wrap gap-3">
            {PLAY_LIVE ? (
              <a href={PLAY_URL} className="rounded-2xl bg-taxi px-6 py-3 text-lg font-extrabold text-ink">
                Télécharger sur Google Play
              </a>
            ) : (
              <span className="rounded-2xl border border-white/30 px-6 py-3 text-lg font-bold text-white/80">
                Bientôt sur Google Play
              </span>
            )}
            <Link href="/" className="rounded-2xl bg-taxi px-6 py-3 text-lg font-extrabold text-ink">
              Ouvrir TaxiBell
            </Link>
          </div>
        </div>
        <div className="rounded-3xl border border-white/15 bg-white/5 p-6">
          <p className="text-sm font-bold uppercase tracking-widest text-taxi">Comment ça marche</p>
          <ol className="mt-4 grid gap-4">
            {STEPS.map(([n, t, d]) => (
              <li key={n} className="flex gap-4">
                <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-taxi font-black text-ink">{n}</span>
                <span>
                  <b className="block text-lg">{t}</b>
                  <span className="text-white/75">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 pb-12">
        <h2 className="mb-6 text-2xl font-black">Pourquoi TaxiBell ?</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-white/15 bg-white/5 p-5">
              <b className="text-lg text-taxi">{t}</b>
              <p className="mt-2 text-white/80">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/15 px-5 py-8 text-center text-sm text-white/70">
        <p>
          © {new Date().getFullYear()} TaxiBell · {COMPANY} · Djibouti
          {CONTACT_EMAIL ? ` · ${CONTACT_EMAIL}` : ""}
        </p>
        <p className="mt-2">
          <Link href="/confidentialite" className="underline">
            Politique de confidentialité
          </Link>
        </p>
      </footer>
    </main>
  );
}
