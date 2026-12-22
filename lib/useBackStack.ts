"use client";

import { useEffect, useRef } from "react";

/**
 * Bouton « retour » du téléphone : quand l'écran est « profond » (onglet autre que l'accueil,
 * fiche ouverte…), un retour système revient d'un cran au lieu de quitter l'application.
 * `depth` = nombre de niveaux ouverts ; `back` ferme un niveau.
 *
 * Plusieurs écrans peuvent l'utiliser en même temps : la pile et l'écouteur « popstate » sont
 * PARTAGÉS. Un seul niveau (le plus récent) réagit à un retour ; sinon fermer une fiche par un
 * bouton de l'appli faisait aussi « reculer » l'écran de dessous (retour à l'accueil).
 */
type Owner = { n: number; cb: () => void };
const stack: Owner[] = [];
let skip = 0;
let listening = false;

function onPop() {
  if (skip > 0) {
    skip--;
    return;
  }
  const top = stack.pop();
  if (top) {
    top.n--;
    top.cb();
  }
}

export function useBackStack(depth: number, back: () => void) {
  const me = useRef<Owner>({ n: 0, cb: back });
  me.current.cb = back;

  useEffect(() => {
    if (!listening) {
      window.addEventListener("popstate", onPop);
      listening = true;
    }
    const o = me.current;
    return () => {
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i] === o) stack.splice(i, 1);
      o.n = 0;
    };
  }, []);

  useEffect(() => {
    const o = me.current;
    while (o.n < depth) {
      window.history.pushState({ tb: stack.length + 1 }, "");
      stack.push(o);
      o.n++;
    }
    if (o.n > depth) {
      const k = o.n - depth;
      o.n = depth;
      let r = k;
      for (let i = stack.length - 1; i >= 0 && r > 0; i--) {
        if (stack[i] === o) {
          stack.splice(i, 1);
          r--;
        }
      }
      skip = 1;
      window.history.go(-k);
    }
  }, [depth]);
}
