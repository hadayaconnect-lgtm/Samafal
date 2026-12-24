"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { forgetPush } from "./push";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type Space = "client" | "driver";
export type Profile = {
  id: string;
  phone: string | null;
  email: string | null;
  full_name: string | null;
  role: "client" | "union";
  /** Espace choisi à la première connexion (verrouillé ensuite). Absent tant que la migration n'est pas appliquée. */
  space?: Space | null;
};

/** 77 00 00 00 -> +25377000000. Un numéro déjà international est conservé. */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 8) d = "253" + d;
  if (d.length < 10 || d.length > 15) return null;
  return "+" + d;
}

/** Vrai si ce numéro est déjà enregistré sur un autre compte (fonction Supabase phone_in_use). En cas d'erreur : faux, on ne gêne personne. */
export async function phoneInUse(phone: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc("phone_in_use", { p_phone: phone });
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function sendCode(phone: string) {
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw new Error(`${error.status ?? ""} ${error.message}`.trim());
}

export async function verifyCode(phone: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ phone, token: token.trim(), type: "sms" });
  if (error) throw new Error(error.message);
}

export function validEmail(input: string): string | null {
  const e = input.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

export async function sendEmailCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw new Error(error.message);
}

export async function verifyEmailCode(email: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ email, token: token.trim(), type: "email" });
  if (error) throw new Error(error.message);
}

/** Enregistre l'espace (client ou chauffeur) dans le compte : une seule fois, ensuite verrouillé. */
export async function setMySpace(space: Space) {
  const { error } = await supabase.rpc("set_my_space", { p_space: space });
  if (error) throw new Error(error.message);
  window.dispatchEvent(new Event(PROFILE_EVENT));
}

/** Compte administrateur : connexion par code secret (l'adresse n'est pas un secret, le code l'est). */
export const ADMIN_EMAIL = "gouledhassan86@gmail.com";

export async function signInAdmin(code: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: ADMIN_EMAIL, password: code });
  if (error) throw new Error(error.message);
}

/** Enregistre le nom et le numéro saisis avant la connexion (première connexion par e-mail). */
export async function saveLoginDetails(name: string, phone: string) {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await supabase.from("profiles").update({ full_name: name, phone }).eq("id", data.user.id);
  // Prévient l'application de relire le profil : la personne entre directement, sans redonner ses infos.
  window.dispatchEvent(new Event(PROFILE_EVENT));
}

const PROFILE_EVENT = "tb:profile-updated";

/** Espace (client ou chauffeur) où rouvrir l'application tant que la personne reste connectée. */
export const SPACE_KEY = "tb:space";

export async function signOut() {
  try {
    localStorage.removeItem(SPACE_KEY);
  } catch {
    /* stockage indisponible */
  }
  await forgetPush();
  // Le suivi GPS natif du chauffeur s'arrête et son secret est révoqué (avant la fin de la session).
  try {
    const { stopNativeTracking } = await import("./tracking");
    await stopNativeTracking();
  } catch {
    /* pas de suivi natif */
  }
  await supabase.auth.signOut();
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  // Seule la lecture la plus récente compte (évite qu'une réponse ancienne écrase le nom tout juste enregistré).
  const seq = useRef(0);
  const loadProfile = useCallback(async (uid: string) => {
    const n = ++seq.current;
    const { data } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
    if (n === seq.current) setProfile((data as Profile | null) ?? null);
  }, []);

  useEffect(() => {
    const reload = () => {
      void supabase.auth.getSession().then(({ data }) => {
        if (data.session) void loadProfile(data.session.user.id);
      });
    };
    window.addEventListener(PROFILE_EVENT, reload);
    return () => window.removeEventListener(PROFILE_EVENT, reload);
  }, [loadProfile]);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      if (data.session) await loadProfile(data.session.user.id);
      if (alive) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) void loadProfile(s.user.id);
      else setProfile(null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const saveName = useCallback(
    async (name: string, phone?: string) => {
      if (!session) return;
      const patch: { full_name?: string; phone?: string } = {};
      if (phone) patch.phone = phone;
      if (name) {
        // Met à jour le profil et la fiche chauffeur ; sans la migration, on retombe sur l'ancienne méthode.
        const { error: rpcError } = await supabase.rpc("set_my_name", { p_name: name });
        if (rpcError) patch.full_name = name;
      }
      if (Object.keys(patch).length > 0) {
        const { error } = await supabase.from("profiles").update(patch).eq("id", session.user.id);
        if (error) throw new Error(error.message);
      }
      await loadProfile(session.user.id);
    },
    [session, loadProfile],
  );

  return { session, profile, loading, saveName };
}
