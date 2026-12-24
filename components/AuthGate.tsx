"use client";

import { badName } from "@/lib/names";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ADMIN_EMAIL,
  signInAdmin,
  setMySpace,
  type Space,
  normalizePhone,
  phoneInUse,
  SPACE_KEY,
  sendCode,
  sendEmailCode,
  signOut,
  useAuth,
  validEmail,
  verifyCode,
  verifyEmailCode,
  type Profile,
} from "@/lib/auth";
import { registerPush } from "@/lib/push";
import { useT } from "./LangProvider";
import { TopBar } from "./TopBar";
import { ChevronIcon } from "./Icons";


/** Vrai une fois le message de bienvenue montré pendant cette ouverture de l'app. */
let welcomedThisLoad = false;

export function AuthGate({
  title,
  role,
  space,
  fullScreen,
  methods = ["phone", "email"],
  children,
}: {
  title: string;
  role?: "union";
  /** Espace de cette page : enregistré à la première connexion, puis verrouillé. */
  space?: Space;
  fullScreen?: boolean;
  /** Modes de connexion proposés (par défaut : SMS et e-mail). */
  methods?: ("phone" | "email")[];
  children: (me: Profile) => ReactNode;
}) {
  const { t } = useT();
  const { session, profile, loading, saveName } = useAuth();
  const pathname = usePathname();

  // Retient l'espace de la personne connectée : à la réouverture, elle y revient directement.
  const ready = Boolean(session && profile?.full_name && profile?.phone);
  useEffect(() => {
    if (!ready || role === "union") return;
    if (pathname !== "/client" && pathname !== "/chauffeur") return;
    try {
      localStorage.setItem(SPACE_KEY, pathname);
    } catch {
      /* stockage indisponible */
    }
  }, [ready, role, pathname]);

  // Premier passage : l'espace choisi (client ou chauffeur) est enregistré dans le compte.
  // Ensuite, la personne est toujours ramenée vers son espace.
  const router = useRouter();
  const mySpace = profile?.space ?? null;
  const spaceAsked = useRef(false);
  useEffect(() => {
    if (!ready || role === "union" || !space || profile?.role === "union") return;
    if (mySpace === null && profile && "space" in profile) {
      if (spaceAsked.current) return;
      spaceAsked.current = true;
      void setMySpace(space).catch(() => {
        /* migration non appliquée : l'app fonctionne comme avant */
      });
    } else if (mySpace && mySpace !== space) {
      router.replace(mySpace === "driver" ? "/chauffeur" : "/client");
    }
  }, [ready, role, space, mySpace, profile, router]);

  // Application Android : enregistre l'appareil pour les notifications push.
  useEffect(() => {
    if (ready) void registerPush();
  }, [ready]);

  // Message de bienvenue avec le prénom : une fois à chaque ouverture de l'app (et à chaque connexion).
  const [welcome, setWelcome] = useState<string | null>(null);
  useEffect(() => {
    if (!loading && !session) welcomedThisLoad = false;
    if (ready && !welcomedThisLoad && profile?.full_name) {
      welcomedThisLoad = true;
      setWelcome(profile.full_name);
    }
  }, [loading, session, ready, profile?.full_name]);
  useEffect(() => {
    if (welcome === null) return;
    const id = setTimeout(() => setWelcome(null), 4500);
    return () => clearTimeout(id);
  }, [welcome]);

  let body: ReactNode;
  if (loading || (session && !profile)) body = <p className="p-4">{t("loading")}</p>;
  else if (!session || !profile) body = <Login methods={role === "union" ? ["email"] : methods} simple={role === "union"} />;
  else if (role !== "union" && (!profile.full_name || badName(profile.full_name) || !profile.phone)) body = <NameStep profile={profile} onSave={saveName} warnDup={role === "client"} />;
  else if (role !== "union" && space && mySpace && mySpace !== space) body = <p className="p-4">{t("loading")}</p>;
  else if (role === "union" && profile.role !== "union") {
    body = (
      <div className="card mx-auto grid w-full max-w-sm gap-3 p-5">
        <p className="font-bold">{t("auth_not_union")}</p>
        <p className="text-sm text-ink/70">{t("auth_not_union_help")}</p>
        <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
          {t("auth_logout")}
        </button>
      </div>
    );
  } else {
    return (
      <>
        {children(profile)}
        {welcome && (
          <div
            role="status"
            className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-2xl bg-green px-4 py-3 text-center font-semibold text-white shadow-lg"
          >
            {t("welcome_name", { name: welcome })}
          </div>
        )}
      </>
    );
  }

  return (
    <div className={fullScreen ? "min-h-dvh bg-mist" : "min-h-dvh"}>
      <TopBar title={title} />
      <main className="mx-auto grid max-w-md gap-4 p-4 pt-8">
        {!loading && !session && role !== "union" && (
          <Link href="/?choose=1" className="btn btn-ghost btn-sm w-fit">
            <ChevronIcon className="h-4 w-4 rotate-180 rtl:rotate-0" />
            {t("btn_back")}
          </Link>
        )}
        {body}
      </main>
    </div>
  );
}

function AdminLogin({ onEmail }: { onEmail: () => void }) {
  const { t } = useT();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card grid gap-4 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await signInAdmin(code);
        } catch {
          setError(t("auth_admin_wrong"));
          setBusy(false);
        }
      }}
    >
      <div>
        <h2 className="text-xl font-bold">{t("auth_admin_title")}</h2>
        <p className="mt-1 text-sm text-ink/70">{t("auth_admin_code_sub")}</p>
      </div>
      {/* Champ d'identifiant caché : permet au navigateur de proposer d'enregistrer le code. */}
      <input type="email" name="username" autoComplete="username" value={ADMIN_EMAIL} readOnly hidden />
      <div>
        <label className="label" htmlFor="admin-code">{t("auth_admin_code_label")}</label>
        <input
          id="admin-code"
          className="field"
          type="password"
          autoComplete="current-password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          dir="ltr"
        />
      </div>
      {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy || code.length < 6}>
        {busy ? t("loading") : t("auth_admin_enter")}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onEmail}>
        {t("auth_admin_forgot")}
      </button>
    </form>
  );
}

function Login({ methods, simple }: { methods: ("phone" | "email")[]; simple?: boolean }) {
  const { t } = useT();
  const [mode, setMode] = useState<"phone" | "email">(methods[0] ?? "phone");
  const [viaEmail, setViaEmail] = useState(false);
  if (simple && !viaEmail) return <AdminLogin onEmail={() => setViaEmail(true)} />;
  return (
    <div className="grid gap-4">
      {methods.length > 1 && (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("auth_phone_title")}>
          {methods.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`btn btn-sm border ${
                mode === m ? "border-green bg-green-soft text-green-dark ring-2 ring-green" : "border-line bg-white"
              }`}
            >
              {t(m === "phone" ? "auth_tab_phone" : "auth_tab_email")}
            </button>
          ))}
        </div>
      )}
      <CodeLogin key={mode} mode={mode} simple={simple} />
    </div>
  );
}

function CodeLogin({ mode, simple }: { mode: "phone" | "email"; simple?: boolean }) {
  const { t } = useT();
  const isEmail = mode === "email";
  const [input, setInput] = useState("");
  const [target, setTarget] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Attente avant de pouvoir redemander un code (évite la limite d'envois du service SMS).
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const waitLeft = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [waitUntil]);
  const waitLabel = `${Math.floor(waitLeft / 60)}:${String(waitLeft % 60).padStart(2, "0")}`;
  async function send() {
    if (waitLeft > 0) return;
    const v = isEmail ? validEmail(input) : normalizePhone(input);
    if (!v) return setError(t(isEmail ? "auth_bad_email" : "auth_bad_phone"));
    setBusy(true);
    setError(null);
    try {
      await (isEmail ? sendEmailCode(v) : sendCode(v));
      setTarget(v);
      setNow(Date.now());
      setWaitUntil(Date.now() + 60_000);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      const tooMany = /429|rate|too many|max send|attempt/i.test(msg);
      setError(t(tooMany ? "auth_too_many" : "auth_error"));
      setNow(Date.now());
      setWaitUntil(Date.now() + (tooMany ? 600_000 : 30_000));
    }
    setBusy(false);
  }

  async function verify() {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await (isEmail ? verifyEmailCode(target, code) : verifyCode(target, code));
    } catch {
      setError(t("auth_wrong_code"));
      setBusy(false);
    }
  }

  const idOk = isEmail ? validEmail(input) !== null : normalizePhone(input) !== null;

  const phoneField = (id: string, value: string, set: (v: string) => void) => (
    <div className="flex items-center gap-2" dir="ltr">
      <span className="rounded-xl bg-mist px-3 py-3 font-semibold">+253</span>
      <input
        id={id}
        className="field"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="77 00 00 00"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );

  return target === null ? (
    <form
      className="card grid gap-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div>
        <h2 className="text-xl font-bold">{t(simple ? "auth_admin_title" : isEmail ? "auth_welcome" : "auth_phone_title")}</h2>
        <p className="mt-1 text-sm text-ink/70">
          {t(simple ? "auth_admin_sub" : isEmail ? "auth_welcome_sub" : "auth_phone_hint")}
        </p>
      </div>

      <div>
        <label className="label" htmlFor="login-id">{t(isEmail ? "auth_email_label" : "auth_phone_label")}</label>
        {isEmail ? (
          <input
            id="login-id"
            className="field"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="nom@exemple.com"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            dir="ltr"
          />
        ) : (
          phoneField("login-id", input, setInput)
        )}
        {isEmail && <p className="mt-1 text-xs text-ink/60">{t("auth_email_hint")}</p>}
      </div>

      {error && <p className="rounded-xl bg-bad/10 p-3 text-sm text-bad" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy || !idOk || waitLeft > 0}>
        {busy ? t("loading") : waitLeft > 0 ? t("auth_wait", { s: waitLabel }) : t("auth_send_code")}
      </button>
    </form>
  ) : (
    <form
      className="card grid gap-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void verify();
      }}
    >
      <h2 className="text-lg font-bold">{t(isEmail ? "auth_code_label_email" : "auth_code_label")}</h2>
      <p className="text-sm text-ink/70" dir="ltr">{target}</p>
      <input
        className="field text-center text-2xl tracking-[0.4em]"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        dir="ltr"
        aria-label={t("auth_code_label")}
      />
      {error && <p className="text-sm text-bad">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy || code.length < 6}>
        {t("auth_verify")}
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => {
          setTarget(null);
          setCode("");
          setError(null);
        }}
      >
        {t(isEmail ? "auth_change_email" : "auth_change_number")}
      </button>
    </form>
  );
}

function NameStep({ profile, onSave, warnDup }: { profile: Profile; onSave: (n: string, phone?: string) => Promise<void>; warnDup?: boolean }) {
  const { t } = useT();
  const needName = !profile.full_name || badName(profile.full_name);
  const needPhone = !profile.phone;
  const [name, setName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = normalizePhone(phoneInput);
  const [dup, setDup] = useState(false);
  // Avertit (sans bloquer) quand le numéro est déjà utilisé par un autre compte.
  useEffect(() => {
    setDup(false);
    if (!warnDup || !needPhone || !phone) return;
    let live = true;
    const id = setTimeout(() => {
      void phoneInUse(phone).then((v) => {
        if (live) setDup(v);
      });
    }, 400);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [phone, warnDup, needPhone]);
  const nameLooksBad = badName(name);
  const ready = (!needName || (name.trim().length >= 2 && !nameLooksBad)) && (!needPhone || phone !== null);
  return (
    <form
      className="card grid gap-3 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready) return;
        setBusy(true);
        setError(null);
        try {
          await onSave(needName ? name.trim() : "", needPhone && phone ? phone : undefined);
        } catch {
          setError(t("auth_error"));
          setBusy(false);
        }
      }}
    >
      <h2 className="text-lg font-bold">{t("auth_name_title")}</h2>
      {needName && profile.full_name && <p className="rounded-xl bg-taxi/20 p-3 text-sm">{t("name_fix_info")}</p>}
      {needName && (
        <div>
          <label className="label" htmlFor="full-name">{t("name_label")}</label>
          <input
            id="full-name"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            placeholder={t("name_placeholder")}
          />
          {nameLooksBad && <p className="mt-1 text-xs text-bad">{t("name_invalid")}</p>}
        </div>
      )}
      {needPhone && (
        <div>
          <label className="label" htmlFor="contact-ph">{t("auth_contact_phone")}</label>
          <div className="flex items-center gap-2" dir="ltr">
            <span className="rounded-xl bg-mist px-3 py-3 font-semibold">+253</span>
            <input
              id="contact-ph"
              className="field"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="77 00 00 00"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
            />
          </div>
          <p className="mt-1 text-xs text-ink/60">{t("auth_contact_phone_hint")}</p>
          {dup && (
            <p role="status" className="mt-2 rounded-xl border border-taxi bg-taxi/20 p-3 text-sm">
              {t("phone_dup_warn")}
            </p>
          )}
        </div>
      )}
      {error && <p className="text-sm text-bad">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
        {t("auth_name_save")}
      </button>
    </form>
  );
}
