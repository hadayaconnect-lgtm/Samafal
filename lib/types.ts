import type { ZoneId } from "./zones";

export type Driver = {
  id: string;
  name: string;
  phone: string;
  plate: string;
  vehicle: string;
  lat: number;
  lng: number;
  verified: boolean;
  suspended: boolean;
  /** Supprimé par l'administrateur : masqué des listes, mais ses anciennes courses restent. */
  deleted: boolean;
  available: boolean;
  /** Dernière mise à jour de sa position (ms, 0 si inconnue). */
  seenAt: number;
  rating: number;
  rides: number;
  /** Moyenne des étoiles données par les clients (null si aucun avis). */
  clientRating: number | null;
  clientRatings: number;
  joinedAt: number;
  walletOperator: string;
  walletNumber: string;
  /** Tous les paiements mobiles acceptés (le premier = walletOperator / walletNumber). */
  wallets: { operator: string; number: string }[];
  /** Photo du taxi (null si pas encore ajoutée). */
  photoUrl: string | null;
  /** Photo du visage du chauffeur (null si pas encore ajoutée). */
  faceUrl: string | null;
  /** Dernière inspection du syndicat (null si jamais inspecté). */
  inspection: { car: number; clean: number; ac: number; at: number } | null;
};

export type RideStatus = "requested" | "accepted" | "arrived" | "started" | "completed" | "declined" | "cancelled";
export type Payment = "cash" | "mobile";
export type PayStatus = "pending" | "claimed" | "confirmed";

export type Ride = {
  id: string;
  driverId: string;
  clientName: string;
  clientPhone: string;
  pickup: { lat: number; lng: number; gps: boolean };
  pickupZone: ZoneId;
  destZone: ZoneId;
  /** Lieux écrits par le client (vides pour les anciennes courses : on affiche alors la zone). */
  pickupText: string;
  destText: string;
  price: number;
  payment: Payment;
  /** Portefeuille choisi par le client pour payer en mobile money (null si espèces ou ancienne course). */
  payOperator: string | null;
  /** Heure du rendez-vous si la course est planifiée à l'avance (null = course immédiate). */
  scheduledAt: number | null;
  /** « sambil » = livraison d'un colis ; « taxi » = course de personne. */
  kind: "taxi" | "sambil";
  /** Ce qu'il faut livrer (Sambil). */
  parcel: string;
  /** Course commandée pour quelqu'un d'autre : nom et téléphone de la personne transportée (vides sinon). */
  forName: string;
  forPhone: string;
  payStatus: PayStatus;
  status: RideStatus;
  createdAt: number;
  updatedAt: number;
  /** Le client a déjà commenté cette course. */
  commented: boolean;
  /** Étoiles données par le client (null si pas encore noté). */
  stars: number | null;
};

export type Comment = {
  rideId: string;
  driverId: string;
  author: string;
  text: string;
  at: number;
};

export type State = {
  drivers: Driver[];
  rides: Ride[];
  comments: Comment[];
  /** Prix en FDJ entre zones, clé « zoneA-zoneB » (ordre alphabétique). Vide tant que la base n'est pas lue. */
  prices: Record<string, number>;
  /** Faux tant que la première lecture de la base n'est pas terminée. */
  ready: boolean;
};
