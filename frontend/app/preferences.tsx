"use client";

import {AccountPanel} from './account';
import {useEffect,useState} from 'react';
import {Globe, Monitor, Moon, Sun, UserRound, Check} from 'lucide-react';
import {z} from 'zod';

const words:Record<string, string[]> = {
  "Overview": ["Обзор","Огляд","Panoramica"],
  "Candidates": ["Кандидаты","Кандидати","Candidati"],
  "Jobs": ["Вакансии","Вакансії","Posizioni"],
  "Pipeline": ["Воронка","Воронка","Selezione"],
  "Calendar": ["Календарь","Календар","Calendario"],
  "Tasks": ["Задачи","Завдання","Attività"],
  "Analytics": ["Аналитика","Аналітика","Analisi"],
  "Settings": ["Настройки","Налаштування","Impostazioni"],
  "Recruiter profile": ["Профиль рекрутера","Профіль рекрутера","Profilo recruiter"],
  "Recruiter": ["Рекрутер","Рекрутер","Recruiter"],
  "Company": ["Компания","Компанія","Azienda"],
  "Appearance": ["Оформление","Оформлення","Aspetto"],
  "Light": ["Светлая","Світла","Chiaro"],
  "Dark": ["Тёмная","Темна","Scuro"],
  "System": ["Системная","Системна","Sistema"],
  "Language": ["Язык","Мова","Lingua"],
  "Save profile": ["Сохранить профиль","Зберегти профіль","Salva profilo"],
  "Profile saved": ["Профиль сохранён","Профіль збережено","Profilo salvato"],
  "Changes apply immediately": ["Изменения применяются сразу","Зміни застосовуються відразу","Le modifiche sono immediate"],
  "Hiring overview": ["Обзор найма","Огляд найму","Panoramica selezione"],
  "Demo workspace · Saved in this browser only": ["Демо · Данные хранятся только в этом браузере","Демо · Дані зберігаються лише в цьому браузері","Demo · Dati salvati solo in questo browser"],
  "Add candidate": ["Добавить кандидата","Додати кандидата","Aggiungi candidato"],
  "Open jobs": ["Открытые вакансии","Відкриті вакансії","Posizioni aperte"],
  "In interview": ["На интервью","На співбесіді","Al colloquio"],
  "Hired": ["Наняты","Найняті","Assunti"],
  "Hiring pipeline": ["Воронка найма","Воронка найму","Fasi di selezione"],
  "Applied": ["Отклики","Відгуки","Candidature"],
  "Screening": ["Отбор","Відбір","Preselezione"],
  "Interview": ["Интервью","Співбесіда","Colloquio"],
  "Offer": ["Оффер","Пропозиція","Offerta"],
  "Upcoming interviews": ["Ближайшие интервью","Найближчі співбесіди","Prossimi colloqui"],
  "No upcoming interviews": ["Нет предстоящих интервью","Немає запланованих співбесід","Nessun colloquio previsto"],
  "Open tasks": ["Открытые задачи","Відкриті завдання","Attività aperte"],
  "All tasks completed": ["Все задачи выполнены","Усі завдання виконано","Tutto completato"],
  "Recent candidates": ["Новые кандидаты","Нові кандидати","Candidati recenti"],
  "View all": ["Все кандидаты","Усі кандидати","Vedi tutti"],
  "All candidates": ["Все кандидаты","Усі кандидати","Tutti i candidati"],
  "All jobs": ["Все вакансии","Усі вакансії","Tutte le posizioni"],
  "List view": ["Список","Список","Elenco"],
  "Board view": ["Доска","Дошка","Bacheca"],
  "Search candidates": ["Поиск кандидатов","Пошук кандидатів","Cerca candidati"],
  "All stages": ["Все этапы","Усі етапи","Tutte le fasi"],
  "Filter by job": ["Фильтр по вакансии","Фільтр за вакансією","Filtra per posizione"],
  "Filter by stage": ["Фильтр по этапу","Фільтр за етапом","Filtra per fase"],
  "No matches.": ["Ничего не найдено.","Нічого не знайдено.","Nessun risultato."],
  "Clear filters": ["Сбросить фильтры","Скинути фільтри","Azzera filtri"],
  "Add job": ["Добавить вакансию","Додати вакансію","Aggiungi posizione"],
  "Job title": ["Должность","Посада","Ruolo"],
  "Location": ["Место работы","Місце роботи","Sede"],
  "Save job": ["Сохранить вакансию","Зберегти вакансію","Salva posizione"],
  "Open": ["Открытые","Відкриті","Aperte"],
  "Active": ["Открыта","Відкрита","Aperta"],
  "Closed": ["Закрыта","Закрита","Chiusa"],
  "View candidates": ["Кандидаты","Кандидати","Vedi candidati"],
  "Close job": ["Закрыть вакансию","Закрити вакансію","Chiudi posizione"],
  "Reopen job": ["Открыть снова","Відкрити знову","Riapri posizione"],
  "Drag a card or choose a new stage on the card.": ["Перетащи карточку или выбери этап в списке.","Перетягни картку або вибери етап у списку.","Trascina una scheda o scegli una fase dal menu."],
  "No candidates": ["Нет кандидатов","Немає кандидатів","Nessun candidato"],
  "Stage": ["Этап","Етап","Fase"],
  "Edit candidate": ["Изменить данные кандидата","Редагувати дані кандидата","Modifica candidato"],
  "Full name": ["Имя и фамилия","Ім’я та прізвище","Nome e cognome"],
  "Email": ["Электронная почта","Електронна пошта","Email"],
  "Save candidate": ["Сохранить кандидата","Зберегти кандидата","Salva candidato"],
  "Use fictional details for this demo.": ["Используй вымышленные данные.","Використовуй вигадані дані.","Usa dati di fantasia per la demo."],
  "Schedule interview": ["Назначить интервью","Призначити співбесіду","Pianifica colloquio"],
  "Today": ["Сегодня","Сьогодні","Oggi"],
  "Local time": ["Местное время","Місцевий час","Ora locale"],
  "Task": ["Задача","Завдання","Attività"],
  "Nothing scheduled for this date.": ["На этот день ничего не запланировано.","На цей день нічого не заплановано.","Nessun impegno per questa data."],
  "Add task for this day": ["Добавить задачу на этот день","Додати завдання на цей день","Aggiungi attività per questo giorno"],
  "Add task": ["Добавить задачу","Додати завдання","Aggiungi attività"],
  "Overdue": ["Просроченные","Прострочені","Scadute"],
  "Completed": ["Выполненные","Виконані","Completate"],
  "All": ["Все","Усі","Tutte"],
  "No tasks in this view.": ["В этой категории нет задач.","У цій категорії немає завдань.","Nessuna attività in questa categoria."],
  "General": ["Общая","Загальне","Generale"],
  "Current pipeline": ["Текущая воронка","Поточна воронка","Selezione attuale"],
  "Candidates by stage": ["Кандидаты по этапам","Кандидати за етапами","Candidati per fase"],
  "Select a bar to see the candidates in that stage.": ["Нажми на столбец, чтобы увидеть кандидатов.","Натисни на стовпчик, щоб побачити кандидатів.","Seleziona una barra per vedere i candidati."],
  "Workload by job": ["Кандидаты по вакансиям","Кандидати за вакансіями","Candidati per posizione"],
  "Workspace activity · All jobs": ["Активность по всем вакансиям","Активність за всіма вакансіями","Attività per tutte le posizioni"],
  "Interviews": ["Интервью","Співбесіди","Colloqui"],
  "Done": ["Выполнено","Виконано","Completate"],
  "New interview": ["Новое интервью","Нова співбесіда","Nuovo colloquio"],
  "Edit interview": ["Изменить интервью","Змінити співбесіду","Modifica colloquio"],
  "New task": ["Новая задача","Нове завдання","Nuova attività"],
  "Edit task": ["Изменить задачу","Змінити завдання","Modifica attività"],
  "Title": ["Название","Назва","Titolo"],
  "Candidate": ["Кандидат","Кандидат","Candidato"],
  "Choose a candidate": ["Выбери кандидата","Вибери кандидата","Scegli un candidato"],
  "General task": ["Общая задача","Загальне завдання","Attività generale"],
  "Date": ["Дата","Дата","Data"],
  "Start time (local)": ["Начало по местному времени","Початок за місцевим часом","Ora di inizio locale"],
  "Save interview": ["Сохранить интервью","Зберегти співбесіду","Salva colloquio"],
  "Save task": ["Сохранить задачу","Зберегти завдання","Salva attività"],
  "Close": ["Закрыть","Закрити","Chiudi"],
  "Previous month": ["Предыдущий месяц","Попередній місяць","Mese precedente"],
  "Next month": ["Следующий месяц","Наступний місяць","Mese successivo"],
  "Online": ["В сети","У мережі","Online"],
  "Offline": ["Нет связи","Немає зв’язку","Offline"],
  "Connecting…": ["Подключение…","З’єднання…","Connessione…"],
  "Enter at least two characters": ["Введите минимум два символа","Введіть щонайменше два символи","Inserisci almeno due caratteri"],
  "Enter a valid email address": ["Проверь адрес почты","Перевір адресу пошти","Controlla l’indirizzo email"],
  "Enter a job title": ["Укажи должность","Вкажи посаду","Inserisci il ruolo"],
  "This email is already in use": ["Этот адрес уже используется","Ця адреса вже використовується","Email già utilizzata"],
  "This job is closed. Reopen it in Jobs first.": ["Сначала открой вакансию в разделе «Вакансии».","Спочатку відкрий вакансію в розділі «Вакансії».","Riapri prima la posizione nella sezione Posizioni."],
  "A job with this title already exists": ["Такая вакансия уже есть","Така вакансія вже існує","Questa posizione esiste già"],
  "Another interview starts at this time. Choose another time.": ["На это время уже назначено интервью.","На цей час уже призначено співбесіду.","Hai già un colloquio a quest’ora."],
  "Choose a candidate and a time.": ["Выбери кандидата и время.","Вибери кандидата й час.","Scegli candidato e ora."],
  "Enter a title and valid date.": ["Проверь название и дату.","Перевір назву й дату.","Verifica titolo e data."],
  "Saved": ["Сохранено","Збережено","Salvato"],
  "Added": ["Добавлено","Додано","Aggiunto"],
  "Storage unavailable": ["Хранилище браузера недоступно","Сховище браузера недоступне","Archivio del browser non disponibile"],
  "Browser storage is unavailable. Schedule changes are temporary.": ["Расписание сохранено только до перезагрузки.","Розклад збережено лише до перезавантаження.","Calendario salvato solo fino al ricaricamento."],
  "Could not load saved candidates. Showing sample data.": ["Не удалось загрузить сохранённые данные.","Не вдалося завантажити збережені дані.","Impossibile caricare i dati salvati."],
  "Browser storage unavailable. Changes will be lost on reload.": ["Изменения исчезнут после перезагрузки.","Зміни зникнуть після перезавантаження.","Le modifiche andranno perse al ricaricamento."],
  "Check this field": ["Проверь поле","Перевір поле","Controlla il campo"],
  "Complete": ["Завершить","Завершити","Completa"],
  "Profile": ["Профиль","Профіль","Profilo"]
};
const languages = {en:'English',ru:'Русский',uk:'Українська',it:'Italiano'};
const modes = ['Light','Dark','System'] as const;
const prefsSchema=z.object({
  lang:z.enum(['en','ru','uk','it']), theme:z.enum(modes),
  name:z.string().trim().max(80), email:z.union([z.literal(''),z.string().email()]),
  company:z.string().trim().max(90), role:z.string().trim().max(80)
});
type Prefs=z.infer<typeof prefsSchema>;
const defaults:Prefs={lang:'en',theme:'Light',name:'',email:'',company:'',role:''};
const storage='recruitflow.preferences.v1';
export function usePreferences(){
  const [prefs,setPrefs]=useState(defaults);
  const [failed,setFailed]=useState(false);
  const [night,setNight]=useState(false);
  const locale=prefs.lang;
  const column=Object.keys(languages).indexOf(locale)-1;
  function t(key:string){return words[key]?.[column]??key}
  useEffect(()=>{
    const media=window.matchMedia('(prefers-color-scheme: dark)');
    const detect=()=>setNight(media.matches);
    media.addEventListener('change',detect);
    Promise.resolve().then(()=>{
      detect();
      try{const raw=localStorage.getItem(storage); if(raw)setPrefs(prefsSchema.parse(JSON.parse(raw)))}
      catch{setFailed(true)}
    });
    return ()=>media.removeEventListener('change',detect);
  },[]);
  useEffect(()=>{document.documentElement.lang=locale},[locale]);
  function update(change:Partial<Prefs>){
    const next={...prefs,...change};
    setPrefs(next);
    try {localStorage.setItem(storage,JSON.stringify(next));setFailed(false);return true}
    catch{setFailed(true);return false}
  }
  const dark=prefs.theme==='Dark'||(prefs.theme==='System'&&night);
  const initials=prefs.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()||'RF';
  return {prefs,locale,t,update,dark,initials,failed};
}

type Client=ReturnType<typeof usePreferences>;
export function Preferences({client}:{client:Client}){
  const {prefs,t,update,initials,failed}=client;
  const [saved,setSaved]=useState(false);
  const [error,setError]=useState('');
  const box='rounded-2xl bg-white border border-slate-200 shadow-sm p-5 sm:p-7 space-y-5 min-w-0';
  const fields=[['name','Full name'],['email','Email'],['company','Company'],['role','Job title']] as const;
  return <div className="grid lg:grid-cols-2 gap-5 items-start">
    <form className={box} onChange={()=>{setSaved(false);setError('')}} onSubmit={event=>{
      event.preventDefault();
      const data=Object.fromEntries(new FormData(event.currentTarget));
      const model=prefsSchema.safeParse({...prefs,...data});
      if(!model.success){setError('Enter a valid email address');return}
      if(fields.some(([k])=>model.data[k]) && model.data.name.length<2){setError('Enter at least two characters');return}
      setSaved(update(model.data));
    }}>
      <h2 className="text-lg font-semibold flex gap-2 items-center"><UserRound size={19}/>{t('Recruiter profile')}</h2>
      <div className="flex gap-4 items-center rounded-xl bg-violet-50 p-4">
        <span className="grid place-items-center size-14 shrink-0 rounded-full bg-violet-600 text-white text-lg font-bold">{initials}</span>
        <div className="min-w-0"><b className="block truncate text-base">{prefs.name||t('Recruiter')}</b><span className="block truncate text-slate-600">{[prefs.role,prefs.company].filter(Boolean).join(' · ')||'RecruitFlow'}</span></div>
      </div>
      {fields.map(([k,label])=><label key={k} className="block font-medium">{t(label)}<input name={k}  maxLength={k==='email'?254:80} type={k==='email'?'email':'text'} autoComplete="off" defaultValue={prefs[k]} className="mt-1.5 block font-normal px-3 py-2.5 w-full rounded-xl border border-slate-300 outline-violet-500"/></label>)}
      {error&&<p role="alert" className="text-rose-600">{t(error)}</p>}
      <div className="flex flex-wrap items-center gap-3"><button className="bg-violet-600 text-white font-semibold rounded-xl py-3 px-5 hover:bg-violet-700">{t('Save profile')}</button>{saved&&!failed&&<span role="status" className="flex gap-1 items-center text-emerald-600"><Check size={16}/>{t('Profile saved')}</span>}</div>
    </form>
    <div className="space-y-5 min-w-0">
      <AccountPanel locale={prefs.lang}/>
      <section className={box}><h2 className="text-lg font-semibold">{t('Appearance')}</h2>
        <div className="grid grid-cols-3 gap-2">{modes.map((mode,i)=>{
          const Icon=[Sun,Moon,Monitor][i];
          return <button key={mode} aria-pressed={mode===prefs.theme} onClick={()=>update({theme:mode})} className={'rf-mode flex min-w-0 flex-col items-center gap-3 border rounded-xl py-4 text-xs sm:text-sm '+(mode===prefs.theme?'border-violet-500 bg-violet-50 text-violet-700':'border-slate-200 hover:border-violet-400')}><Icon size={22}/>{t(mode)}</button>
        })}</div>
      </section>
      <section className={box}><h2 className="text-lg font-semibold flex items-center gap-2"><Globe size={19}/>{t('Language')}</h2>
        <div className="grid grid-cols-2 gap-2">{(Object.keys(languages) as Prefs['lang'][]).map(lang=><button key={lang} lang={lang} aria-pressed={lang===prefs.lang} onClick={()=>update({lang})} className={'rounded-xl py-3 border font-medium '+(lang===prefs.lang?'bg-violet-600 border-violet-600 text-white':'border-slate-200 hover:border-violet-400')}>{languages[lang]}</button>)}</div>
        <p className="text-xs text-slate-500">{t('Changes apply immediately')}</p>
      </section>
    </div>
  </div>
}

export function ThemeStyles(){return <style>{`
.rf {color-scheme:light; background:#f6f7fb;color:#141a2f}
.rf aside {color-scheme:dark}
@media(min-width:768px){.rf aside{position:sticky;top:0;height:100dvh;overflow-y:auto;gap:16px;padding-bottom:10px}.rf aside nav{gap:4px}.rf aside nav button{padding-block:10px}.rf aside>div:last-child{padding:0 0 10px 50px}.rf aside>button{padding-top:10px}}
.rf dialog {background:white;color:#141a2f}
.rf input,.rf select {min-width:0}
.rf select option {background:white;color:#141a2f}
.rf nav button {overflow-wrap:anywhere;text-align:left;min-width:0}
.rf nav svg {flex-shrink:0}
.rf.night {color-scheme:dark;background:#101323;color:#edf0fb}
.rf.night dialog,.rf.night .bg-white {background-color:#1c2135;color:#edf0fb}
.rf.night .text-slate-900 {color:#f6f7ff}
.rf.night :is(.text-slate-400,.text-slate-500,.text-slate-600) {color:#c1cbe1}
.rf.night :is(.border-slate-100,.border-slate-200,.border-slate-300) {border-color:#45516e}
.rf.night :is(.border-violet-200,.border-violet-300,.border-violet-400) {border-color:#8574c2}
.rf.night :is(.bg-slate-50,.bg-slate-100,[class~='bg-slate-200/60']) {background-color:#262c43}
.rf.night :is(.bg-violet-50,.bg-violet-100) {background-color:#372f5d}
.rf.night .text-violet-950 {color:#f0ebff}
.rf.night :is(.text-violet-600,.text-violet-700) {color:#d7caff}
.rf.night [class~='hover:bg-violet-50']:hover {background-color:#423966}
.rf.night [class~='hover:bg-slate-100']:hover {background-color:#303950}
.rf.night [class~='hover:text-violet-700']:hover {color:#e6dcff}
.rf.night .bg-emerald-50 {background-color:#153937;color:#93f6d7}
.rf.night :is(.text-red-600,.text-rose-600) {color:#ffabb8}
.rf.night :is(.text-emerald-600,.text-emerald-700,.text-emerald-900) {color:#93f6d7}
.rf.night .rf-avatar {color:white!important}
.rf.night :is(input:not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea,option) {
  color-scheme:dark;color:#f2f5ff;background-color:#141a2c;border-color:#72809e;caret-color:#decfff;
}
.rf.night input[type=search] {background-color:transparent}
.rf.night :is(input,textarea)::placeholder {color:#aebbd5;opacity:1}
.rf.night :is(input,textarea,select):focus-visible {outline:2px solid #bfa8ff;outline-offset:2px}
.rf.night input:autofill {-webkit-text-fill-color:#f2f5ff;box-shadow:0 0 0 1000px #141a2c inset}
.rf.night button[disabled] {opacity:.73}
.rf.night button[aria-pressed=true].bg-violet-600 {background-color:#7640d4;color:white}
.rf.night ::selection {background:#7053b4;color:white}
.rf .rf-chart-label {overflow-wrap:anywhere}
.rf button:focus-visible {outline:3px solid #a28bff;outline-offset:2px}
@media(max-width:420px){.rf nav button{padding:10px 6px;gap:6px}.rf main{padding:18px 12px}.rf .rf-mode{font-size:10px}}
`}</style>}
