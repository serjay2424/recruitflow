"use client";
import { useEffect, useState } from "react";

type Person = { id: string; name: string; email: string };
type Team = {
  id: string;
  factor: boolean;
  owned: { role: string; member: Person }[];
  joined: { role: string; owner: Person }[];
  activity: {
    id: string;
    actorId: string;
    action: string;
    createdAt: string;
    target?: string;
  }[];
};
type Shared = {
  role: string;
  owner: {
    revision: number;
    jobs: {
      title: string;
      candidates: { id: string; name: string; stage: string }[];
    }[];
  };
};
const stages = [
  "Applied",
  "Screening",
  "Interview",
  "Offer",
  "Hired",
  "Rejected",
];
const field = "block p-2 border border-slate-300 rounded-lg w-full";
const button =
  "rounded-xl bg-violet-600 px-4 py-2 text-white font-semibold disabled:opacity-50";
const labels = {
  en: [
    "Team",
    "Your ID",
    "Colleague ID",
    "View only",
    "Change stages",
    "Grant access",
    "Remove",
    "Activity",
    "Security",
    "Current password",
    "Code",
    "Enable 2FA",
    "Disable 2FA",
    "Generate recovery key",
    "Save this key offline. It replaces the previous key.",
    "Enter this secret in an authenticator app, then confirm with its code.",
    "Confirm",
    "Refresh",
    "Check the details and try again with a fresh code.",
    "Done",
    "Changes sign out other sessions.",
    "Close",
    "Grant access to names, jobs and stages?",
  ],
  ru: [
    "Команда",
    "Твой ID",
    "ID коллеги",
    "Только просмотр",
    "Изменение этапов",
    "Открыть доступ",
    "Отозвать",
    "Журнал действий",
    "Безопасность",
    "Текущий пароль",
    "Код",
    "Включить 2FA",
    "Отключить 2FA",
    "Создать ключ восстановления",
    "Сохрани ключ в надёжном месте. Он заменяет предыдущий.",
    "Добавь секрет вручную в приложение-аутентификатор и введи код из него.",
    "Подтвердить",
    "Обновить",
    "Проверь данные и попробуй ещё раз со свежим кодом.",
    "Готово",
    "Изменения завершат другие сеансы.",
    "Закрыть",
    "Открыть доступ к именам, вакансиям и этапам?",
  ],
  uk: [
    "Команда",
    "Твій ID",
    "ID колеги",
    "Лише перегляд",
    "Зміна етапів",
    "Надати доступ",
    "Відкликати",
    "Журнал дій",
    "Безпека",
    "Поточний пароль",
    "Код",
    "Увімкнути 2FA",
    "Вимкнути 2FA",
    "Створити ключ відновлення",
    "Збережи ключ у безпечному місці. Він замінює попередній.",
    "Додай секрет у застосунок автентифікації та введи код.",
    "Підтвердити",
    "Оновити",
    "Перевір дані та введи новий код.",
    "Готово",
    "Зміни завершать інші сеанси.",
    "Закрити",
    "Надати доступ до імен, вакансій та етапів?",
  ],
  it: [
    "Team",
    "Il tuo ID",
    "ID collega",
    "Sola lettura",
    "Modifica fasi",
    "Concedi accesso",
    "Revoca",
    "Attività",
    "Sicurezza",
    "Password attuale",
    "Codice",
    "Attiva 2FA",
    "Disattiva 2FA",
    "Genera chiave di recupero",
    "Conserva la chiave al sicuro. Sostituisce la precedente.",
    "Inserisci il segreto nella tua app di autenticazione e conferma il codice.",
    "Conferma",
    "Aggiorna",
    "Controlla i dati e riprova con un nuovo codice.",
    "Fatto",
    "Le altre sessioni verranno chiuse.",
    "Chiudi",
    "Condividere nomi, posizioni e fasi?",
  ],
};
async function request<T>(url: string, body?: object): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!response.ok) throw Error();
  return response.json();
}
export function TeamPanel({
  api,
  locale,
}: {
  api: string;
  locale: keyof typeof labels;
}) {
  const l = labels[locale];
  const [data, setData] = useState<Team>();
  const [shared, setShared] = useState<Shared>();
  const [workspace, setWorkspace] = useState("");
  const [notice, setNotice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState("");
  const [backup, setBackup] = useState("");
  useEffect(() => {
    let active = true;
    request<Team>(api + "team")
      .then((t) => {
        if (active) setData(t);
      })
      .catch(() => {
        if (active) setNotice(18);
      });
    return () => {
      active = false;
    };
  }, [api]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice(0);
    try {
      await action();
      setNotice(19);
    } catch {
      setNotice(18);
      setShared(undefined);
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    setData(await request<Team>(api + "team"));
    setShared(undefined);
  }
  async function grant(memberId: string, role: string) {
    if (role !== "Remove" && !confirm(l[22] + " " + memberId + " · " + role))
      return;
    await request(api + "member", { memberId, role });
    await refresh();
  }
  async function open(id: string) {
    setWorkspace(id);
    setShared(await request<Shared>(api + "shared/" + id));
  }
  if (!data) return <p role="status">{notice ? l[notice] : "…"}</p>;
  return (
    <fieldset
      disabled={busy}
      className="border-t border-slate-200 pt-4 space-y-4 min-w-0"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-bold">{l[0]}</h3>
        <button className="text-violet-700" onClick={() => run(refresh)}>
          {l[17]}
        </button>
      </div>
      <div className="text-xs break-all">
        {l[1]} · <code className="select-all">{data.id}</code>
      </div>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void run(() =>
            grant(String(f.get("id")).trim(), String(f.get("role"))),
          );
        }}
      >
        <input
          name="id"
          placeholder={l[2]}
          aria-label={l[2]}
          required
          className={field}
        />
        <select name="role" aria-label={l[0]} className={field}>
          <option value="HiringManager">Hiring Manager · {l[3]}</option>
          <option value="Recruiter">Recruiter · {l[4]}</option>
        </select>
        <button className={button}>{l[5]}</button>
      </form>
      {data.owned.map(({ member, role }) => (
        <div key={member.id} className="break-words">
          {member.email} · {role}{" "}
          <button
            className="text-rose-600"
            onClick={() => run(() => grant(member.id, "Remove"))}
          >
            {l[6]}
          </button>
        </div>
      ))}
      {data.joined.map(({ owner, role }) => (
        <button
          className="block text-violet-700 break-all"
          key={owner.id}
          onClick={() => run(() => open(owner.id))}
        >
          {owner.email} · {role} →
        </button>
      ))}
      {shared && (
        <section className="max-h-72 overflow-y-auto p-3 rounded-xl bg-slate-50">
          <b>
            {data.joined.find((j) => j.owner.id === workspace)?.owner.name} ·{" "}
            {shared.role}
          </b>
          {shared.owner.jobs.map((job) => (
            <div className="mt-3" key={job.title}>
              <b>{job.title}</b>
              {job.candidates.map((c) => (
                <div className="py-1" key={c.id}>
                  {c.name}
                  <select
                    className={field}
                    aria-label={c.name}
                    value={c.stage}
                    disabled={shared.role !== "Recruiter"}
                    onChange={(e) => {
                      const stage = e.target.value;
                      void run(async () => {
                        await request(api + "shared/" + workspace, {
                          id: c.id,
                          stage,
                          revision: shared.owner.revision,
                        });
                        await open(workspace);
                      });
                    }}
                  >
                    {stages.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          ))}
        </section>
      )}
      <details>
        <summary className="cursor-pointer font-bold">{l[7]}</summary>
        <div className="max-h-64 overflow-y-auto">
          {data.activity.map((e) => (
            <div
              key={e.id}
              className="py-2 border-b border-slate-200 break-words"
            >
              {e.action}
              <div className="text-xs text-slate-500">
                {new Date(e.createdAt).toLocaleString(locale)} ·{" "}
                {e.actorId === data.id
                  ? "Admin"
                  : (data.owned.find((m) => m.member.id === e.actorId)?.member
                      .name ?? e.actorId.slice(0, 8))}{" "}
                {e.target?.slice(0, 8)}
              </div>
            </div>
          ))}
        </div>
      </details>
      <h3 className="font-bold">
        {l[8]} · 2FA {data.factor ? "✓" : "—"}
      </h3>
      <p className="text-slate-500">{l[20]}</p>
      {secret && (
        <p>
          {l[15]} <code className="block break-all select-all">{secret}</code>
        </p>
      )}
      {backup && (
        <div className="bg-violet-50 rounded-lg p-3">
          {l[14]}
          <code className="block break-all select-all">{backup}</code>
          <button onClick={() => setBackup("")}>{l[21]}</button>
        </div>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
            "value",
          );
          if (!action) return;
          if (action === "disable" && !confirm(l[12] + "?")) return;
          if (action === "recovery" && !confirm(l[13] + "? " + l[14])) return;
          const fields = Object.fromEntries(new FormData(form));
          form.reset();
          void run(async () => {
            const result = await request<{ key?: string; secret?: string }>(
              api + "security",
              { ...fields, action },
            );
            setSecret(result.secret ?? "");
            setBackup(result.key ?? "");
            await refresh();
          });
        }}
      >
        <input
          className={field}
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder={l[9]}
          aria-label={l[9]}
          required
        />
        {(data.factor || secret) && (
          <input
            className={field}
            name="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            placeholder={l[10]}
            aria-label={l[10]}
            required
          />
        )}
        <button
          className={button}
          value={secret ? "enable" : data.factor ? "disable" : "setup"}
        >
          {secret ? l[16] : data.factor ? l[12] : l[11]}
        </button>
        {!secret && (
          <button className="block text-violet-700" value="recovery">
            {l[13]}
          </button>
        )}
      </form>
      {notice > 0 && (
        <p
          role="status"
          className={notice === 18 ? "text-rose-600" : "text-emerald-600"}
        >
          {l[notice]}
        </p>
      )}
    </fieldset>
  );
}
