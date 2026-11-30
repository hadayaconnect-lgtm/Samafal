import type { ReactNode } from "react";

const mk = (d: ReactNode) =>
  function Icon({ className = "h-5 w-5" }: { className?: string }) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {d}
      </svg>
    );
  };

export const PI = {
  globe: mk(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>),
  home: mk(<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" />),
  building: mk(<path d="M5 21V4h9v17M14 9h5v12M9 8h1M9 12h1M9 16h1M3 21h18" />),
  pin: mk(<><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>),
  plus: mk(<path d="M12 5v14M5 12h14" />),
  phone: mk(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />),
  doc: mk(<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />),
  lock: mk(<path d="M6 11h12v10H6zM8 11V8a4 4 0 018 0v3" />),
  trash: mk(<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6" />),
  camera: mk(<><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>),
  close: mk(<path d="M6 6l12 12M18 6L6 18" />),
};

export const addrIconKey = (k: "home" | "work" | "other") => (k === "home" ? PI.home : k === "work" ? PI.building : PI.pin);
