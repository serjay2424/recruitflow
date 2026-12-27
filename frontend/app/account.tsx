"use client";

import { useEffect, useState } from "react";
import { TeamPanel } from "./team";
import { KeyRound } from "lucide-react";

const labels = {
  en: [
    "Recruiter account",
    "Sign in",
    "Register",
    "Sign out",
    "Full name",
    "Password · 15–128 characters",
    "Account created. Sign in to continue.",
    "Check email and password.",
    "Account API unavailable. Start the accounts server.",
    "Registration unavailable for this address.",
    "Candidates and your demo profile stay in this browser, even after sign-out.",
    "Check the fields.",
    "Too many attempts. Try again later.",
  ],
  ru: [
    "Аккаунт рекрутера",
    "Войти",
    "Регистрация",
    "Выйти",
    "Имя и фамилия",
    "Пароль · 15–128 символов",
    "Аккаунт создан. Теперь можно войти.",
    "Проверь почту и пароль.",
    "Сервис аккаунтов недоступен. Запусти сервер регистрации.",
    "Регистрация для этого адреса недоступна.",
    "Кандидаты и демо-профиль остаются в браузере даже после выхода.",
    "Проверь заполнение полей.",
    "Слишком много попыток. Попробуй позже.",
  ],
  uk: [
    "Обліковий запис",
    "Увійти",
    "Реєстрація",
    "Вийти",
    "Ім’я та прізвище",
    "Пароль · 15–128 символів",
    "Обліковий запис створено. Тепер можна увійти.",
    "Перевір пошту й пароль.",
    "Сервіс недоступний. Запусти сервер реєстрації.",
    "Реєстрація для цієї адреси недоступна.",
    "Кандидати й демо-профіль залишаються у браузері навіть після виходу.",
    "Перевір заповнення полів.",
    "Забагато спроб. Спробуй пізніше.",
  ],
  it: [
    "Account recruiter",
    "Accedi",
    "Registrati",
    "Esci",
    "Nome e cognome",
    "Password · 15–128 caratteri",
    "Account creato. Ora puoi accedere.",
    "Controlla email e password.",
    "Servizio non disponibile. Avvia il server degli account.",
    "Registrazione non disponibile per questo indirizzo.",
    "Candidati e profilo demo rimangono nel browser anche dopo la disconnessione.",
    "Controlla i campi.",
    "Troppi tentativi. Riprova più tardi.",
  ],
};
const api =
  (process.env.NEXT_PUBLIC_ACCOUNTS_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3011/api") + "/auth/";
const field =
  "block mt-1 w-full rounded-xl border border-slate-300 p-2.5 outline-violet-500";
const primary =
  "rounded-xl bg-violet-600 text-white font-semibold px-5 py-3 disabled:opacity-50";
type Account = { name: string; email: string };
export function AccountPanel({ locale }: { locale: keyof typeof labels }) {
  const l = labels[locale];
  const [recover, setRecover] = useState(false);
  const sec = {
    en: [
      "Reset password",
      "Recovery key",
      "New password",
      "Authenticator code if enabled",
      "Password changed. Sign in again.",
      "Your calendar and tasks sync after sign-in.",
    ],
    ru: [
      "Восстановить пароль",
      "Ключ восстановления",
      "Новый пароль",
      "Код из приложения, если включена 2FA",
      "Пароль изменён. Войди заново.",
      "После входа календарь и задачи синхронизируются.",
    ],
    uk: [
      "Відновити пароль",
      "Ключ відновлення",
      "Новий пароль",
      "Код із застосунку, якщо ввімкнено 2FA",
      "Пароль змінено. Увійди знову.",
      "Після входу календар і завдання синхронізуються.",
    ],
    it: [
      "Reimposta password",
      "Chiave di recupero",
      "Nuova password",
      "Codice se 2FA attiva",
      "Password cambiata. Accedi di nuovo.",
      "Calendario e attività si sincronizzano dopo l’accesso.",
    ],
  }[locale];
  const [user, setUser] = useState<Account | null>(null);
  const [register, setRegister] = useState(false);
  const [notice, setNotice] = useState(0);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    fetch(api + "me", {
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    })
      .then(async (response) => {
        if (response.ok) {
          const me = await response.json();
          if (active) setUser(me);
        } else if (active && response.status !== 401) setNotice(8);
      })
      .catch(() => {
        if (active) setNotice(8);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(form?: HTMLFormElement) {
    const action = !form
      ? "logout"
      : recover
        ? "recover"
        : register
          ? "register"
          : "login";
    setBusy(true);
    setNotice(0);
    try {
      const response = await fetch(api + action, {
        method: "POST",
        credentials: "include",
        signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          form ? Object.fromEntries(new FormData(form)) : {},
        ),
      });
      if (!response.ok) {
        setNotice(
          response.status === 409
            ? 9
            : response.status === 400
              ? 11
              : response.status === 401
                ? 7
                : response.status === 429
                  ? 12
                  : 8,
        );
        return;
      }
      form?.reset();
      if (action === "recover") {
        setRecover(false);
        setNotice(99);
      } else if (action === "register") {
        setRegister(false);
        setNotice(6);
      } else {
        const channel = new BroadcastChannel("recruitflow-session");
        channel.postMessage("changed");
        channel.close();
        window.location.reload();
      }
    } catch {
      setNotice(8);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 sm:p-7 space-y-4">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <KeyRound size={19} />
        {l[0]}
      </h2>
      <p className="text-sm text-slate-500">{sec[5]}</p>
      {user ? (
        <div className="space-y-3">
          <b className="block break-words">
            {user.name} · {user.email}
          </b>
          <button disabled={busy} className={primary} onClick={() => submit()}>
            {l[3]}
          </button>
          <TeamPanel api={api} locale={locale} />
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            {[false, true].map((m, i) => (
              <button
                key={i}
                type="button"
                disabled={busy}
                aria-pressed={!recover && register === m}
                className={
                  "rounded-lg px-3 py-2 font-semibold " +
                  (register === m
                    ? "bg-violet-100 text-violet-700"
                    : "text-slate-500")
                }
                onClick={() => {
                  setRecover(false);
                  setRegister(m);
                  setNotice(0);
                }}
              >
                {l[i + 1]}
              </button>
            ))}
          </div>
          <form
            key={recover ? "recover" : String(register)}
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(e.currentTarget);
            }}
          >
            {register && (
              <label className="block">
                {l[4]}
                <input
                  className={field}
                  name="name"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                />
              </label>
            )}
            <label className="block">
              Email
              <input
                className={field}
                type="email"
                name="email"
                autoComplete="username"
                maxLength={254}
                required
              />
            </label>
            <label className="block">
              {recover ? sec[2] : l[5]}
              <input
                className={field}
                type="password"
                name="password"
                minLength={15}
                maxLength={128}
                autoComplete={
                  register || recover ? "new-password" : "current-password"
                }
                required
              />
            </label>
            {recover && (
              <label className="block">
                {sec[1]}
                <input
                  className={field}
                  name="key"
                  type="password"
                  autoComplete="off"
                  required
                />
              </label>
            )}
            {!register && (
              <label className="block">
                {sec[3]}
                <input
                  className={field}
                  name="otp"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                />
              </label>
            )}
            <button className={primary} disabled={busy}>
              {busy ? "…" : recover ? sec[0] : l[register ? 2 : 1]}
            </button>
          </form>
          {!register && !recover && (
            <button
              className="text-violet-700"
              disabled={busy}
              onClick={() => {
                setRecover(true);
                setNotice(0);
              }}
            >
              {sec[0]}
            </button>
          )}
        </>
      )}
      {notice > 0 && (
        <p
          role="status"
          className={
            notice === 6 || notice === 99 ? "text-emerald-600" : "text-rose-600"
          }
        >
          {notice === 99 ? sec[4] : l[notice]}
        </p>
      )}
    </section>
  );
}
