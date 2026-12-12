"use client";

import { useEffect, useRef } from "react";

/**
 * Bouton « retour » du téléphone : quand l'écran est « profond » (onglet autre que l'accueil,
 * fiche ouverte…), un retour système revient d'un cran au lieu de quitter l'application.
 * `depth` = nombre de niveaux ouverts ; `back` ferme un niveau.
 */
export function useBackStack(depth: number, back: () => void) {
  const pushed = useRef(0);
  const skip = useRef(0);
  const cb = useRef(back);
  cb.current = back;

  useEffect(() => {
    const onPop = () => {
      if (skip.current > 0) {
        skip.current--;
        return;
      }
      if (pushed.current > 0) {
        pushed.current--;
        cb.current();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    while (pushed.current < depth) {
      window.history.pushState({ tb: pushed.current + 1 }, "");
      pushed.current++;
    }
    if (pushed.current > depth) {
      const n = pushed.current - depth;
      pushed.current = depth;
      skip.current = 1;
      window.history.go(-n);
    }
  }, [depth]);
}
