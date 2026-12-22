"use client";

import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "tb-theme";

/** Mode clair/sombre : mémorisé sur l'appareil ; la première fois, on suit le téléphone. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "dark" || saved === "light") {
        setTheme(saved);
        return;
      }
    } catch {}
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) setTheme("dark");
  }, []);
  const toggle = useCallback(() => {
    setTheme((t) => {
      const n: Theme = t === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(KEY, n);
      } catch {}
      return n;
    });
  }, []);
  return [theme, toggle];
}

/** La page entière prend la couleur du thème (plus de bande claire derrière la zone sombre). */
export function useThemePage(theme: Theme) {
  useEffect(() => {
    const el = document.documentElement;
    el.classList.toggle("tb-dark-page", theme === "dark");
    const meta = document.querySelector('meta[name="theme-color"]');
    const old = meta?.getAttribute("content") ?? null;
    meta?.setAttribute("content", theme === "dark" ? "#0e1512" : "#0b3a26");
    return () => {
      el.classList.remove("tb-dark-page");
      if (meta && old) meta.setAttribute("content", old);
    };
  }, [theme]);
}
