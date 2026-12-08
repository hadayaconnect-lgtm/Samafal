import type { Metadata } from "next";
import { BackBar } from "@/components/BackBar";
import { COMPANY, CONTACT_EMAIL, HELP_PHONE_LABEL } from "@/lib/config";

export const metadata: Metadata = { title: "Conditions d'utilisation — TaxiBell" };

export default function Terms() {
  return (
    <main className="mx-auto grid max-w-2xl gap-5 p-5 leading-relaxed">
      <BackBar title="Conditions d’utilisation" />
      <h1 className="text-2xl font-bold">Conditions d’utilisation — TaxiBell</h1>
      <p className="text-sm text-ink/60">Dernière mise à jour : novembre 2026</p>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">1. Le service</h2>
        <p>
          TaxiBell met en relation des clients et des chauffeurs de taxi à Djibouti. L’application est éditée par {COMPANY}.
          TaxiBell n’est pas transporteur : la course est réalisée par le chauffeur, sous sa responsabilité.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">2. Compte</h2>
        <p>
          Vous devez donner des informations exactes (nom, téléphone, e-mail). Vous êtes responsable de l’usage de votre compte.
          Vous pouvez le supprimer à tout moment depuis l’onglet Profil.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">3. Clients</h2>
        <ul className="list-disc ps-5">
          <li>Le client propose un prix ; le chauffeur l’accepte ou le refuse avant la course.</li>
          <li>Le client indique un lieu de départ et de destination exacts, et reste joignable pendant la course.</li>
          <li>Une réservation planifiée peut être annulée avant l’heure prévue.</li>
          <li>Le paiement se fait en espèces ou par portefeuille mobile, directement au chauffeur.</li>
        </ul>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">4. Chauffeurs</h2>
        <ul className="list-disc ps-5">
          <li>Le chauffeur est inscrit après vérification et doit posséder les autorisations légales pour transporter des passagers.</li>
          <li>Il ajoute une photo réelle de son taxi (plaque visible), qui est affichée aux clients.</li>
          <li>Il se déclare disponible seulement lorsqu’il peut réellement prendre des courses.</li>
          <li>Il respecte le client, le prix accepté et la sécurité routière.</li>
        </ul>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">5. Comportements interdits</h2>
        <p>
          Fausses informations, fausses photos, harcèlement, fausses demandes répétées, usage frauduleux. Un compte peut être
          suspendu ou supprimé en cas de manquement.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">6. Responsabilité</h2>
        <p>
          TaxiBell fait de son mieux pour que l’application soit disponible mais ne garantit pas l’absence d’interruption.
          Les litiges sur une course se règlent d’abord entre le client et le chauffeur ; vous pouvez nous contacter pour de l’aide.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">7. Données personnelles</h2>
        <p>
          Voir la <a className="underline" href="/confidentialite">politique de confidentialité</a>.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-bold">8. Contact</h2>
        <p>
          {CONTACT_EMAIL ? `E-mail : ${CONTACT_EMAIL}. ` : ""}Téléphone / WhatsApp : {HELP_PHONE_LABEL}.
        </p>
      </section>
    </main>
  );
}
