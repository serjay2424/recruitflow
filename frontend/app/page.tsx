"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {Preferences,ThemeStyles,usePreferences} from './preferences';
import { Settings, ChartColumn, ListChecks, ChevronLeft, ChevronRight, Columns3, GripVertical, Layers, LayoutDashboard, Users, Plus, Search, X, ArrowUpRight, Briefcase, CalendarDays, CircleCheck, Pencil } from "lucide-react";

const stages = ['Applied','Screening','Interview','Offer','Hired','Rejected'] as const;
const colors = ['#8264ed','#548cf4','#ec9b45','#df71ac','#1eb293','#e05267'];
const schema = z.object({
  name: z.string().trim().min(2, "Enter at least two characters").max(80),
  email: z.string().trim().email("Enter a valid email address"),
  role: z.string().trim().min(2, "Enter a job title").max(80),
  stage: z.enum(stages),
  phone: z.string().trim().max(30).refine(v=>!v || (/^\+?[0-9() .-]+$/.test(v) && /^\d{7,15}$/.test(v.replace(/\D/g,'')))).optional(),
  telegram: z.string().trim().regex(/^(?:@?[a-zA-Z0-9_]{5,32})?$/).optional(),
  linkedin: z.string().trim().max(240).regex(/^(?:https:\/\/(?:www\.)?linkedin\.com\/in\/[\w%-]+\/?)?$/i).optional(),
  salary: z.string().trim().max(40).optional(),
  skills: z.string().trim().max(250).optional(),
  cv: z.string().trim().max(400).refine(v=>!v || (z.string().url().safeParse(v).success && /^https:\/\//i.test(v))).optional(),
});
type Candidate = z.infer<typeof schema>;
const sample: Candidate[] = [
  ["Mia Chen", "Product Designer", 2], ["Luca Rossi", "Frontend Engineer", 1],
  ["Olivia Reed", "Product Manager", 3], ["Noah Patel", "Backend Engineer", 0],
  ["Sofia Costa", "Product Designer", 4], ["Elena Novak", "Frontend Engineer", 0],
  ["Adam Kim", "Backend Engineer", 1], ["Eva Silva", "Product Manager", 2],
  ["Leo King", "Frontend Engineer", 0], ["Ava Martin", "Product Designer", 1],
  ["Max Lee", "Backend Engineer", 0], ["Sara Bell", "Product Designer", 0],
].map(([name, role, stage]) => ({name: String(name), role: String(role), stage: stages[Number(stage)], email: String(name).toLowerCase().replace(' ', '.') + '@example.com'}));
const storageKey = 'recruitflow.demo.v1';
const panel = 'rounded-2xl bg-white border border-slate-200 shadow-sm';
const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white px-4 py-3 font-semibold';
const input = 'w-full rounded-lg border border-slate-300 px-3 py-2.5 mt-1 outline-violet-600';

const jobSchema = z.object({title: schema.shape.role, location:z.string().trim().min(2).max(70), open:z.boolean()});
type Job = z.infer<typeof jobSchema>;
const jobsKey = 'recruitflow.jobs.v1';
const equalTitle = (a:string,b:string) => a.toLowerCase() === b.toLowerCase();
function withRoles(jobs:Job[], rows:Candidate[]) {
  const result = [...jobs];
  for (const {role} of rows) {
    if (!result.some(j=>equalTitle(j.title,role))) result.push({title:role, location:'Remote', open:true});
  }
  return result;
}

function useBackend() {
  const [status, setStatus] = useState('Connecting…');
  useEffect(() => {
    const controller = new AbortController();
    const base = process.env.NEXT_PUBLIC_ACCOUNTS_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3011/api';
    fetch(base + '/health', {signal: controller.signal})
      .then(r => r.ok ? r.json() : null)
      .then(data => setStatus(data?.status === 'online' ? 'Online · v' + data.version : 'Offline'))
      .catch(() => { if (!controller.signal.aborted) setStatus('Offline'); });
    return () => controller.abort();
  }, []);
  return status;
}


const planKey = 'recruitflow.agenda.v1';
const entrySchema = z.object({
  id:z.string(), kind:z.enum(['Interview','Task']), title:z.string().trim().min(1).max(120),
  date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time:z.string(), email:z.string(), done:z.boolean()
});
type Entry = z.infer<typeof entrySchema>;
function iso(d:Date) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
function dayDate(s:string){return new Date(s+'T12:00:00')}
function offset(date:string,n:number){const d=dayDate(date);d.setDate(d.getDate()+n);return iso(d)}
function formatDay(date:string,locale:string){return dayDate(date).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'})}
function demoPlan(today:string, people:Candidate[]):Entry[]{
  const matches=people.filter(p=>p.stage==='Interview' && p.email.endsWith('@example.com'));
  return matches.slice(0,2).flatMap((p,i):Entry[]=>[
    {id:'call'+i,kind:'Interview',title:i?'Team interview':'Portfolio review',date:offset(today,i),time:i?'11:00':'15:30',email:p.email,done:false},
    {id:'todo'+i,kind:'Task',title:i?'Prepare interview questions':'Collect interview feedback',date:offset(today,i),time:'',email:p.email,done:false}
  ]);
}
const navIcons=[LayoutDashboard,Users,Briefcase,Columns3,CalendarDays,ListChecks,ChartColumn,Settings];
function NavIcon({index}:{index:number}){const Icon=navIcons[index];return <Icon size={18}/>}

export default function Home() {
  const client=usePreferences();
  const {locale,prefs,initials,dark}=client;
  const t=(key:string)=>key==='Rejected'?({en:'Rejected',ru:'Отказ',uk:'Відмова',it:'Rifiutato'}[locale]??key):client.t(key);
  const pretty=(date:string)=>formatDay(date,locale);
  const errorText=(text?:string)=>text&&text.startsWith('Too ')?t('Check this field'):t(text??'');
  const [entries,setEntries]=useState<Entry[]>([]);
  const [today,setToday]=useState('');
  const [day,setDay]=useState('');
  const [scope,setScope]=useState('Open');
  const [draft,setDraft]=useState<Entry|null>(null);
  const [problem,setProblem]=useState('');
  const planDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const timer=setInterval(()=>setToday(iso(new Date())),60000);
    return ()=>clearInterval(timer);
  },[]);
  const [legacyPlan, setLegacyPlan] = useState<Entry[]>([]);

  function storeGuestPlan(next: Entry[]) {
    setEntries(next);
    try { localStorage.setItem(planKey, JSON.stringify(next)); }
    catch { setWarning('Browser storage is unavailable. Schedule changes are temporary.'); }
  }

  async function saveEntry(item: Entry) {
    if (owner) return persist(rows, jobs, {agenda: [item]});
    if (!loaded) return false;
    storeGuestPlan([...entries.filter(entry => entry.id !== item.id), item]);
    return true;
  }

  async function importLegacyPlan() {
    if (!owner || saving) return;
    const pending = legacyPlan.filter(item => !entries.some(entry => entry.id === item.id));
    const batch = pending.slice(0, 50);
    if (!batch.length || !confirm(words.importData + ' · ' + batch.length + '?')) return;
    if (await persist(rows, jobs, {agenda: batch})) {
      setLegacyPlan(pending.slice(batch.length));
      setMessage(t('Saved') + ' · ' + batch.length);
    }
  }

  function editPlan(kind:Entry['kind'],item?:Entry,person?:Candidate){
    setProblem('');
    setDraft(item??{kind,id:'',date:view==='Calendar'&&!person?day:today,time:kind==='Interview'?'10:00':'',title:kind==='Interview'?t('Interview'):'',email:person?.email??'',done:false});
    planDialog.current?.showModal();
  }
  async function submitPlan(){
    if(!draft)return;
    const parsed=entrySchema.safeParse(draft);
    if(!parsed.success){setProblem('Enter a title and valid date.');return;}
    const saved=parsed.data;
    if(saved.kind==='Interview'){
      if(!saved.email||!saved.time){setProblem('Choose a candidate and a time.');return;}
      if(!saved.done&&entries.some(x=>x.id!==saved.id&&!x.done&&x.kind==='Interview'&&x.date===saved.date&&x.time===saved.time)){
        setProblem('Another interview starts at this time. Choose another time.');return;
      }
    }
    if (!await saveEntry({...saved, id: saved.id || crypto.randomUUID()})) {
      setProblem(words.failure);
      return;
    }
    setDay(saved.date);setScope(saved.done?'Completed':'Open');
    navigate(saved.kind==='Interview'?'Calendar':'Tasks');
    setMessage(t('Saved')+' · '+t(saved.kind));planDialog.current?.close();
  }
  const sorted=[...entries].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const tasks=sorted.filter(e=>e.kind==='Task');
  const calls=sorted.filter(e=>e.kind==='Interview');
  const outstanding=tasks.filter(e=>!e.done);
  const pending=calls.filter(e=>!e.done&&e.date>=today);
  const daily=sorted.filter(e=>e.date===day);
  const selectedTasks=tasks.filter(e=>scope==='All'||(scope==='Completed'?e.done:!e.done&&(scope!=='Overdue'||e.date<today)));
  function agenda(list:Entry[],empty:string){
    return list.length?list.map(e=>{
      const person=rows.find(r=>r.email===e.email);
      return <div key={e.id} className="flex items-center gap-3 py-3 border-t border-slate-100">
        <input type="checkbox" aria-label={t('Complete')+' '+e.title} checked={e.done} className="size-4 shrink-0 accent-violet-600" disabled={saving || (e.kind==="Interview" && !e.email)} onChange={()=>void saveEntry({...e,done:!e.done})}/>
        <button className="text-left flex-1 min-w-0 hover:text-violet-700" onClick={()=>editPlan(e.kind,e)}>
          <span className={'block font-semibold truncate '+(e.done?'line-through text-slate-400':'')}>{e.title}</span>
          <span className="block truncate text-xs text-slate-500 mt-1">{person?.name??t('General')} · {t(e.kind)}</span>
        </button>
        <span className={'text-xs text-right '+(!e.done&&e.date<today?'text-rose-600':'text-slate-500')}>{e.date===today?t('Today'):pretty(e.date)}<b className="block mt-1 text-violet-700">{e.time}</b></span>
      </div>
    }):<p className="py-5 text-slate-500">{t(empty)}</p>;
  }

  const status = useBackend();
  const [rows, setRows] = useState(sample);
  const [jobs,setJobs] = useState(()=>withRoles([],sample));
  const [role,setRole] = useState('');
  const [target,setTarget] = useState('');
  const [message,setMessage] = useState('');
  const dragged = useRef<Candidate|null>(null);
  const jobDialog = useRef<HTMLDialogElement>(null);
  const jobForm = useForm<Job>({resolver:zodResolver(jobSchema),defaultValues:{title:'',location:'Remote',open:true}});
  const [view, setView] = useState('Overview');
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [warning, setWarning] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const {register, handleSubmit, reset, setError, formState: {errors}} = useForm<Candidate>({resolver: zodResolver(schema)});
  type EventRow={createdAt:string;stage:string|null;note:string|null};
  type Owner={id:string;email:string};
  const [note,setNote]=useState('');
  const [owner,setOwner]=useState<Owner|null>(null);
  const [loaded,setLoaded]=useState(false);
  const [saving,setSaving]=useState(false);
  type Workspace={recruiter:Owner;revision:number;agenda:Entry[];jobs:Job[];rows:(Candidate & AttachmentInfo & {events:EventRow[]})[]};
  const [attachments,setAttachments]=useState<Record<string,AttachmentInfo>>({});
  const activeFiles=editing && attachments[editing.email];
  const [logs,setLogs]=useState<Record<string,EventRow[]>>({});
  const history=editing?logs[editing.email]??[]:[];
  const revision=useRef(0), writing=useRef(false);
  const endpoint=(process.env.NEXT_PUBLIC_ACCOUNTS_API_URL||process.env.NEXT_PUBLIC_API_URL||'http://localhost:3011/api')+'/auth/workspace';
  const pick=(en:string,ru:string,uk:string,it:string)=>({en,ru,uk,it}[locale]??en);
  const words={
    note:pick('Comment','Комментарий','Коментар','Commento'),history:pick('History','История','Історія','Cronologia'),
    remove:pick('Delete candidate','Удалить кандидата','Видалити кандидата','Elimina candidato'),
    importData:pick('Import from this browser','Импортировать из браузера','Імпортувати з браузера','Importa dal browser'),
    refresh:pick('Refresh','Обновить','Оновити','Aggiorna'),
    failure:pick('Cannot sync. Refresh and check your account.','Нет синхронизации. Обнови страницу и проверь вход.','Немає синхронізації. Онови сторінку й перевір вхід.','Sincronizzazione non riuscita. Aggiorna e verifica l’accesso.'),
    empty:pick('No new records','Нет новых записей','Немає нових записів','Nessun nuovo dato'),
    conflict:pick('Data changed. Refresh before saving.','Данные изменились. Обнови страницу перед сохранением.','Дані змінилися. Онови сторінку перед збереженням.','Dati modificati. Aggiorna la pagina.')
  };
  const applyWorkspace = useCallback((data: Workspace) => {
    setEntries(z.array(entrySchema).parse(data.agenda));
    revision.current=data.revision;setOwner(data.recruiter);setJobs(data.jobs);
    setLogs(Object.fromEntries(data.rows.map(r=>[r.email,r.events])));
    setAttachments(Object.fromEntries(data.rows.map(r=>[r.email,{id:r.id,files:r.files}])));
    setRows(z.array(schema).parse(data.rows));
  }, [setAttachments, setRows, setJobs, setLogs, setOwner, revision]);
  useEffect(()=>{
    const controller=new AbortController();
    const resetSession=()=>location.reload();
    const channel=new BroadcastChannel('recruitflow-session');channel.onmessage=resetSession;
    async function load(){
      const local=iso(new Date());setToday(local);setDay(local);
      const response=await fetch(endpoint,{credentials:'include',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
      if(response.ok){
        const data:Workspace=await response.json();if(controller.signal.aborted)return;
        applyWorkspace(data);
        try {
          const raw = localStorage.getItem(planKey + '.' + data.recruiter.id);
          const older = z.array(entrySchema).parse(JSON.parse(raw ?? '[]'));
          setLegacyPlan(older.filter(item => !data.agenda.some(entry => entry.id === item.id)));
        } catch {
          setWarning('Cannot read the old calendar in this browser.');
        }
      }else if(response.status===401||response.status===404){
        if(controller.signal.aborted)return;
        setOwner(null);setLogs({});
        if(response.status===404){
          const session=await fetch(endpoint.replace(/workspace$/,'me'),{credentials:'include',cache:'no-store',signal:controller.signal});
          if(session.status!==401)throw Error();
        }
        const saved=localStorage.getItem(storageKey),jobData=localStorage.getItem(jobsKey);
        const people=saved?z.array(schema).parse(JSON.parse(saved)):sample;
        setJobs(withRoles(jobData?z.array(jobSchema).parse(JSON.parse(jobData)):[],people));setRows(people);
        const data=localStorage.getItem(planKey);
        setEntries(data?z.array(entrySchema).parse(JSON.parse(data)):demoPlan(local,people));
      }else throw Error();
      setLoaded(true);
    }
    void load().catch(()=>{if(!controller.signal.aborted){setRows([]);setJobs([]);setWarning(words.failure)}});
    return ()=>{controller.abort();channel.close()};
  },[applyWorkspace, endpoint, words.failure]);
  function navigate(next:string,stage='',title=''){
    setRole(title);setMessage('');setView(next);setQuery('');setFilter(stage);
  }
  function openForm(row:Candidate|null){
    if(!loaded||writing.current)return;
    setEditing(row);setNote('');
    reset({phone:'',telegram:'',linkedin:'',salary:'',skills:'',cv:'',
      ...(row ?? {name:'',email:'',role,stage:stages.find(s=>s===filter)??'Applied'})});
    dialog.current?.showModal();
  }
  type WorkspaceEdit = { previous?: string; comment?: string; remove?: string; agenda?: Entry[] };
  async function persist(next: Candidate[], positions: Job[], edit: WorkspaceEdit = {}) {
    const {previous, comment, remove, agenda} = edit;
    if(!loaded||writing.current)return false;
    writing.current=true;setSaving(true);setMessage('');setWarning('');
    try{
      if(!owner){
        localStorage.setItem(storageKey,JSON.stringify(next));localStorage.setItem(jobsKey,JSON.stringify(positions));
        setRows(next);setJobs(positions);return true;
      }
      const changes=next.filter(r=>!rows.includes(r)).map(r=>({...r,previous,note:comment?.trim()||undefined}));
      const payload={owner:owner.id,revision:revision.current,agenda,rows:changes,jobs:positions.filter(j=>!jobs.includes(j)),remove};
      const response=await fetch(endpoint,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(35000)});
      if(response.status===409){setWarning(words.conflict);return false}
      if(!response.ok)throw Error();
      const result=await fetch(endpoint,{credentials:'include',cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(!result.ok)throw Error();
      const updated:Workspace=await result.json();if(updated.recruiter.id!==owner.id)throw Error();
      applyWorkspace(updated);return true;
    }catch{setWarning(words.failure);return false}
    finally{writing.current=false;setSaving(false)}
  }
  async function save(data:Candidate){
    if(owner)data.email=data.email.toLowerCase();
    if(rows.some(r=>r!==editing&&r.email.toLowerCase()===data.email.toLowerCase())){setError('email',{message:'This email is already in use'});return}
    if(jobs.some(j=>!j.open&&equalTitle(j.title,data.role))&&(!editing||!equalTitle(editing.role,data.role))){setError('role',{message:'This job is closed. Reopen it in Jobs first.'});return}
    const next=editing?rows.map(r=>r===editing?data:r):[data,...rows];
    if(!await persist(next,withRoles(jobs,next),{previous:editing?.email, comment:note}))return;
    if(!owner&&editing&&editing.email!==data.email)storeGuestPlan(entries.map(e=>e.email===editing.email?{...e,email:data.email}:e));
    if(view!=='Pipeline')navigate('Candidates');else if(role&&!equalTitle(role,data.role))setRole('');
    setMessage(t('Saved')+' · '+data.name);dialog.current?.close();
  }
  async function removePerson(person:Candidate){
    if(!confirm(words.remove+' — '+person.name+' ('+person.email+')?'))return;
    if(await persist(rows.filter(r=>r!==person),jobs,{remove:person.email})){
      if (!owner) storeGuestPlan(entries.map(e=>e.email===person.email?{...e,email:''}:e));
      dialog.current?.close();setMessage(t('Saved'));
    }
  }
  async function move(row:Candidate,stage:Candidate['stage']){
    if(row.stage!==stage&&await persist(rows.map(r=>r===row?{...r,stage}:r),jobs,{previous:row.email}))setMessage(row.name+' → '+t(stage));
  }
  async function addJob(job:Job){
    if(jobs.some(j=>equalTitle(j.title,job.title))){jobForm.setError('title',{message:'A job with this title already exists'});return}
    if(await persist(rows,[job,...jobs])){jobDialog.current?.close();setMessage(t('Added')+' · '+job.title)}
  }
  const importBox=useRef<HTMLDialogElement>(null);
  const [batch,setBatch]=useState<{people:Candidate[];positions:Job[];duplicates:number;closed:number;invalid:number;stored:number;demoOnly?:boolean}|null>(null);
  const [examples,setExamples]=useState(false);
  const demoLabel=pick('Preview demo candidates','Посмотреть демо-кандидатов','Переглянути демо-кандидатів','Anteprima candidati demo');
  function previewDemo(){
    if(!owner||saving)return;
    setWarning('');setMessage('');setExamples(true);
    setBatch({people:[],positions:[],duplicates:0,closed:0,invalid:0,stored:0,demoOnly:true});
    importBox.current?.showModal();
  }
  function importLocal(){
    if(!owner||saving)return;
    setWarning('');setMessage('');setExamples(false);setBatch(null);
    try{
      const raw=z.array(z.unknown()).parse(JSON.parse(localStorage.getItem(storageKey)??'[]'));
      const saved=z.array(z.unknown()).parse(JSON.parse(localStorage.getItem(jobsKey)??'[]'));
      let duplicates=0,closed=0,invalid=0;
      const people:Candidate[]=[],positions:Job[]=[];
      const used=new Set(rows.map(r=>r.email.toLowerCase()));
      for(const value of saved){
        const result=jobSchema.safeParse(value);
        if(!result.success){invalid++;continue}
        const job=result.data;
        if(![...jobs,...positions].some(j=>equalTitle(j.title,job.title)))positions.push(job);
      }
      for(const value of raw){
        const result=schema.safeParse(value);
        if(!result.success||result.data.email.length>254){invalid++;continue}
        const r=result.data,key=r.email.toLowerCase();
        if(![r.phone,r.telegram,r.linkedin,r.cv,r.salary,r.skills].some(Boolean) &&
          sample.some(s=>s.email===key && s.name===r.name && s.role===r.role && s.stage===r.stage))continue;
        if(used.has(key)){duplicates++;continue}
        if([...jobs,...positions].some(j=>!j.open&&equalTitle(j.title,r.role))){closed++;continue}
        used.add(key);people.push(r);
      }
      setBatch({people,positions,duplicates,closed,invalid,stored:raw.length});
    }catch{setWarning(t('Storage unavailable'))}
    importBox.current?.showModal();
  }
  const custom=batch?.people??[];
  const demoRows=sample.filter(s=>![...rows,...custom].some(r=>r.email.toLowerCase()===s.email)&&![...jobs,...(batch?.positions??[])].some(j=>!j.open&&equalTitle(j.title,s.role)));
  const incoming=examples?[...custom,...demoRows]:custom;
  const extraJobs=(batch?.positions??[]).filter(j=>!sample.some(s=>equalTitle(s.role,j.title))||incoming.some(r=>equalTitle(r.role,j.title))||j.location!=='Remote'||!j.open);
  const combined=withRoles([...jobs,...extraJobs],incoming);
  const newJobs=combined.slice(jobs.length);
  async function confirmImport(){
    if(!owner||!batch||saving||(!incoming.length&&!newJobs.length))return;
    if(await persist([...incoming,...rows],combined)){
      importBox.current?.close();setBatch(null);setExamples(false);
      navigate('Candidates');setMessage(t('Saved')+' · '+t('Candidates')+' '+incoming.length+' · '+t('Jobs')+' '+newJobs.length);
    }
  }
  const importPanel=<dialog ref={importBox} aria-labelledby="import-title" className="m-auto w-[min(500px,94vw)] rounded-2xl p-6 text-slate-900 backdrop:bg-slate-950/50">
    <div className="flex items-center justify-between gap-3"><h2 id="import-title" className="font-bold text-xl">{batch?.demoOnly?demoLabel:words.importData}</h2><button aria-label={t('Close')} onClick={()=>importBox.current?.close()}><X size={20}/></button></div>
    <p className="text-sm text-slate-500 break-all mb-4">{owner?.email}</p>
    {batch&&<div className="space-y-4 text-sm">
      {batch.demoOnly?<p>{pick('Only fictional candidates will be added after confirmation.','После подтверждения добавятся только вымышленные кандидаты.','Після підтвердження додадуться лише вигадані кандидати.','Dopo la conferma saranno aggiunti solo candidati fittizi.')}</p>:<div className="rounded-xl bg-slate-50 p-4 space-y-1">
        <b>{pick('New personal records','Новые собственные записи','Нові власні записи','Nuovi candidati personali')} · {custom.length}</b>
        <p>{pick('Saved in browser','Сохранено в браузере','Збережено у браузері','Salvati nel browser')} · {batch.stored}</p>
        {batch.duplicates>0&&<p>{pick('Duplicates','Дубликаты','Дублікати','Duplicati')} · {batch.duplicates}</p>}
        {batch.closed>0&&<p>{pick('Closed jobs','Закрытые вакансии','Закриті вакансії','Posizioni chiuse')} · {batch.closed}</p>}
        {batch.invalid>0&&<p>{pick('Invalid records','Ошибки формата','Помилки формату','Dati non validi')} · {batch.invalid}</p>}
        {!custom.length&&<p className="text-slate-600">{pick('Try the browser and profile where you added the candidate.','Если ты добавлял кандидата в Edge, открой CRM в том же профиле Edge. Встроенный браузер VS Code хранит записи отдельно.','Якщо ти додавав кандидата в Edge, відкрий CRM у тому самому профілі Edge. Браузер VS Code зберігає записи окремо.','Apri lo stesso browser e profilo usato per aggiungere il candidato.')}</p>}
      </div>}
      {!batch.demoOnly&&demoRows.length>0&&<label className="flex gap-3 items-center cursor-pointer font-medium"><input type="checkbox" className="size-4 accent-violet-600" checked={examples} onChange={e=>setExamples(e.target.checked)}/>{pick('Include demo candidates','Добавить демо-кандидатов','Додати демо-кандидатів','Includi candidati demo')} · {demoRows.length}</label>}
      <div className="max-h-44 overflow-y-auto break-words">{incoming.map(r=><p key={r.email} className="py-1 border-b border-slate-100">{r.name} · {r.role} · {t(r.stage)}</p>)}{newJobs.length>0&&<p className="mt-2 text-slate-500">{t('Jobs')} · {newJobs.map(j=>j.title).join(', ')}</p>}</div>
      <button className={primary+' w-full disabled:opacity-40'} disabled={saving||(!incoming.length&&!newJobs.length)} onClick={confirmImport}>{saving?'…':pick('Import','Импортировать','Імпортувати','Importa')} · {t('Candidates')} {incoming.length} · {t('Jobs')} {newJobs.length}</button>
    </div>}
    {warning&&<p role="alert" className="text-rose-600 mt-3">{warning}</p>}
  </dialog>;
  const counts = stages.map(s => rows.filter(r => r.stage === s).length);
  const term = query.trim().toLowerCase();
  const visible = rows.filter(r => {
    if ((role && !equalTitle(role,r.role)) || (filter && filter!==r.stage)) return false;
    const searchable = [r.name,r.role,r.email,r.skills,r.phone,r.telegram,r.linkedin,r.salary];
    return searchable.some(value=>value?.toLowerCase().includes(term)) ||
      (/^\d+$/.test(term) && r.phone?.replace(/\D/g,'').includes(term));
  });
  const first=day?day.slice(0,7)+'-01':'2000-01-01';
  const gridStart=offset(first,-((dayDate(first).getDay()+6)%7));
  function shiftMonth(n:number){const d=dayDate(first);d.setMonth(d.getMonth()+n);if(d.getFullYear()>=1900&&d.getFullYear()<=9999)setDay(iso(d))}
  const stageTotals=stages.map(s=>visible.filter(r=>r.stage===s).length);
  const title=t(view);
  useEffect(()=>{document.title='RecruitFlow | '+title},[title]);
  const overview = view === 'Overview';
  const metrics = [
    {name:'Candidates', value: rows.length, icon:Users},
    {name:'Open jobs', value:jobs.filter(j=>j.open).length, icon:Briefcase},
    {name:'In interview', value:counts[2], icon:CalendarDays},
    {name:'Hired', value:counts[4], icon:CircleCheck},
  ];
  const [preview,setPreview]=useState<Candidate[]|null>(null);
  const [readError,setReadError]=useState(false);
  useEffect(()=>{
    if(loaded||!warning||status.startsWith('Online'))return;
    const timer=setInterval(async()=>{
      try{
        const res=await fetch(endpoint,{cache:'no-store',credentials:'include',signal:AbortSignal.timeout(3000)});
        if(res.ok||res.status===401)location.reload();
      }catch{/* Wait for the local server. */}
    },5000);
    return ()=>clearInterval(timer);
  },[loaded,warning,status,endpoint]);
  if(!loaded)return <main lang={locale} className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-5">
    <section className={panel+' w-full max-w-lg p-7 space-y-5'}>
      <div className="flex items-center gap-2 font-bold text-xl"><Layers className="bg-violet-600 rounded-xl p-2 text-white" size={36}/>RecruitFlow</div>
      <h1 role="status" className="font-semibold text-xl">{warning?pick('Workspace unavailable','Не удалось загрузить данные','Не вдалося завантажити дані','Dati non disponibili'):pick('Connecting…','Подключение…','Підключення…','Connessione…')}</h1>
      {warning && <><p className="text-slate-600">{pick('Check the server connection. You can review local candidates below.','Проверь подключение к серверу. Ниже можно посмотреть записи из этого браузера.','Перевір підключення до сервера. Нижче можна переглянути записи з браузера.','Verifica il server. Puoi vedere i candidati salvati nel browser.')}</p>
      <div className="flex flex-wrap items-center gap-4"><button className={primary} onClick={()=>location.reload()}>{words.refresh}</button>
      <button className="font-semibold text-violet-700" onClick={()=>{
        try{setPreview(z.array(schema).parse(JSON.parse(localStorage.getItem(storageKey)??'[]')));setReadError(false)}catch{setReadError(true)}
      }}>{pick('View local candidates','Показать местные записи','Показати локальні записи','Mostra candidati locali')}</button></div>
      {readError&&<p role="alert">{t('Storage unavailable')}</p>}
      {preview&&<div><h2 className="font-bold">{t('Candidates')} · {preview.length}</h2><ul className="max-h-64 overflow-y-auto">{preview.map(r=><li key={r.email} className="border-t border-slate-100 py-2 break-words"><b>{r.name}</b> · {r.role} · {t(r.stage)}</li>)}</ul></div>}</>}
    </section>
  </main>;
  return <div lang={locale} className={'rf flex min-h-screen flex-col md:flex-row font-sans text-sm [&_button]:cursor-pointer '+(dark?'night':'')}>
    <ThemeStyles/>
    <aside className="bg-[#191a30] text-white p-5 md:w-60 md:shrink-0 flex flex-col gap-5 md:gap-6">
      <div className="flex gap-3 items-center text-xl font-bold tracking-tight"><Layers className="bg-violet-600 rounded-xl p-2" size={38}/> RecruitFlow</div>
      <nav className="grid grid-cols-2 md:flex md:flex-col gap-2">{['Overview','Candidates','Jobs','Pipeline','Calendar','Tasks','Analytics','Settings'].map((n,i) => <button key={n} aria-pressed={view===n} onClick={()=>navigate(n)} className={'rounded-xl flex items-center gap-3 px-4 py-3 font-medium '+(view===n?'bg-violet-600':'text-slate-300 hover:bg-white/10')}>
        <NavIcon index={i}/>{t(n)}</button>)}</nav>
      <button className="md:mt-auto flex items-center gap-3 text-left border-t border-white/10 pt-4" onClick={()=>navigate('Settings')}>
        <span className="rounded-full bg-violet-500 size-10 grid place-items-center font-semibold shrink-0">{initials}</span>
        <span className="min-w-0"><b className="block truncate">{prefs.name||t('Recruiter')}</b><span className="text-xs text-slate-300 block truncate">{prefs.company||prefs.role||t('Profile')}</span></span>
      </button>
      <div className="md:pb-6 text-xs text-slate-300 flex gap-2 items-center"><span className={'size-2 rounded-full '+(status.startsWith('Online')?'bg-emerald-400':'bg-amber-400')}/>API {status.startsWith('Online')?t('Online')+status.slice(6):t(status)}</div>
    </aside>
    <main className="w-full min-w-0 max-w-7xl mx-auto px-4 py-7 lg:p-10 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-3xl font-bold tracking-tight">{t(overview?'Hiring overview':view)}</h1>
          <p className="mt-1 text-slate-500" aria-live="polite">{saving||!loaded?'…':owner?owner.email+' · PostgreSQL':t('Demo workspace · Saved in this browser only')}</p>
          {owner && view==='Settings' && <button className="mt-3 text-violet-700 font-semibold" disabled={saving} onClick={importLocal}>{words.importData}</button>}
          {warning && <button className="text-violet-700 underline" onClick={()=>location.reload()}>{words.refresh}</button>}
        </div>
        {view==='Calendar'?<button className={primary} onClick={()=>editPlan('Interview')}><Plus size={18}/>{t('Schedule interview')}</button>:view==='Tasks'?<button className={primary} onClick={()=>editPlan('Task')}><Plus size={18}/>{t('Add task')}</button>:(view==='Analytics'||view==='Settings')?null:view==='Jobs'?<button className={primary} onClick={()=>{jobForm.reset();jobDialog.current?.showModal()}}><Plus size={18}/>{t('Add job')}</button>:<button onClick={()=>openForm(null)} className={primary}><Plus size={18}/>{t('Add candidate')}</button>}
      </header>
      {owner && importPanel}
      {(overview||view==='Candidates') && (!owner||rows.length===0) && <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-200 bg-violet-50 p-5 text-violet-950">
        <div className="max-w-xl">
          <h2 className="font-semibold text-base">{owner?pick('Your candidate list is empty','В аккаунте пока нет кандидатов','В обліковому записі ще немає кандидатів','Non ci sono ancora candidati'):pick('Working in demo mode','Ты в деморежиме','Ти в деморежимі','Modalità demo')}</h2>
          <p className="mt-1 text-sm leading-relaxed">{owner?pick('Review records from this browser before importing. The local copy stays here.','Проверь записи из этого браузера перед импортом. Копия останется в браузере.','Перевір записи з цього браузера перед імпортом. Копія залишиться в браузері.','Verifica i dati prima di importarli. La copia locale resta nel browser.'):pick('Sign in to import your candidates from this browser.','Войди в аккаунт, чтобы перенести своих кандидатов из этого браузера.','Увійди, щоб перенести своїх кандидатів із цього браузера.','Accedi per importare i tuoi candidati da questo browser.')}</p>
        </div>
        {owner&&sample.some(s=>!jobs.some(j=>!j.open&&equalTitle(j.title,s.role)))&&<button type="button" className="rounded-xl border border-violet-300 bg-white px-4 py-2 text-violet-700 font-semibold hover:bg-violet-50 disabled:opacity-50" disabled={saving} onClick={previewDemo}>{demoLabel}</button>}
        <button type="button" className={primary} disabled={saving} onClick={()=>owner?importLocal():navigate('Settings')}>{owner?words.importData:pick('Sign in','Войти','Увійти','Accedi')}</button>
      </section>}
      {view==='Settings'&&<Preferences client={client}/>}
      {client.failed&&<p role="alert">{t('Storage unavailable')}</p>}
      {owner && legacyPlan.length > 0 && (view==='Calendar' || view==='Tasks') &&
        <section className={panel+' p-4'}>
          <details>
            <summary>{t('Calendar')} · {words.importData} ({legacyPlan.length})</summary>
            <ul className="my-3 max-h-44 overflow-auto">
              {legacyPlan.map(item => <li key={item.id}>{item.date} {item.time} · {item.title} {item.email}</li>)}
            </ul>
            <button className={primary} disabled={saving} onClick={importLegacyPlan}>{words.importData}</button>
          </details>
        </section>}
      {warning && <p role="alert">{t(warning)}</p>}
      {message && <div role="status" className="flex justify-between rounded-xl bg-emerald-50 text-emerald-900 p-3"><span>{message}</span><button aria-label={t('Close')} onClick={()=>setMessage('')}><X size={16}/></button></div>}
      {(view==='Candidates'||view==='Pipeline') && <div className="flex gap-3 flex-wrap items-center justify-between">
        <select className="bg-white max-w-full rounded-xl px-4 py-3 border border-slate-200" aria-label={t('Filter by job')} value={role} onChange={e=>setRole(e.target.value)}>
          <option value="">{t('All jobs')}</option>{jobs.map(j=><option key={j.title} value={j.title}>{j.title}{!j.open?' ('+t('Closed')+')':''}</option>)}
        </select>
        <button className="text-violet-700 font-medium" onClick={()=>navigate(view==='Pipeline'?'Candidates':'Pipeline','',role)}>{t(view==='Pipeline'?'List view':'Board view')} →</button>
      </div>}
      {overview && <>
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-5">{metrics.map(({name,value,icon:Icon},i)=><div key={name} className={panel+' p-4 lg:p-5'}>
          <div className="flex justify-between items-center gap-1 text-slate-600 font-medium">{t(name)}<Icon size={20} color={colors[[0,1,2,4][i]]}/></div><div className="text-3xl font-semibold mt-2">{value}</div>
        </div>)}</section>
        <section className={panel+' p-5 lg:p-6'}>
          <h2 className="text-lg font-semibold">{t('Hiring pipeline')}</h2>
          <div className="flex gap-1 h-5 my-5 rounded-md overflow-hidden">{stages.map((s,i)=>counts[i]>0 && <button key={s} title={t(s)+' · '+counts[i]} aria-label={t(s)+' '+counts[i]} onClick={()=>navigate('Candidates',s)} style={{background:colors[i],flex:counts[i]}} />)}</div>
          <div className="flex justify-between flex-wrap gap-3">{stages.map((s,i)=><button key={s} onClick={()=>navigate('Candidates',s)} className="flex gap-2 items-center text-slate-600 hover:underline"><span className="size-2.5 rounded-full" style={{background:colors[i]}}/>{t(s)}<b className="text-slate-900">{counts[i]}</b></button>)}</div>
        </section>
      </>}
      {overview && <div className="grid lg:grid-cols-2 gap-4">
        <section className={panel+' p-5'}><button className="font-semibold text-lg flex items-center gap-2 mb-3" onClick={()=>navigate('Calendar')}>{t('Upcoming interviews')} <ArrowUpRight size={17}/></button>{agenda(pending.slice(0,3),'No upcoming interviews')}</section>
        <section className={panel+' p-5'}><button className="font-semibold text-lg flex items-center gap-2 mb-3" onClick={()=>{setScope('Open');navigate('Tasks')}}>{t('Open tasks')} · {outstanding.length} <ArrowUpRight size={17}/></button>{agenda(outstanding.slice(0,3),'All tasks completed')}</section>
      </div>}
      {view==='Calendar' && day && <div className="grid xl:grid-cols-[1.6fr_1fr] gap-5">
        <section className={panel+' p-3 sm:p-5 min-w-0'}>
          <div className="flex justify-between items-center gap-2 mb-5 flex-wrap">
            <h2 className="text-lg font-semibold">{dayDate(day).toLocaleDateString(locale,{month:'long',year:'numeric'})}</h2>
            <div className="flex gap-3 items-center text-violet-700 font-semibold">
              <button aria-label={t('Previous month')} onClick={()=>shiftMonth(-1)}><ChevronLeft size={19}/></button><button onClick={()=>setDay(today)}>{t('Today')}</button><button aria-label={t('Next month')} onClick={()=>shiftMonth(1)}><ChevronRight size={19}/></button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({length:7},(_,i)=>new Date(2024,0,i+1).toLocaleDateString(locale,{weekday:'short'})).map(d=><span className="text-xs text-slate-500 py-2" key={d}>{d}</span>)}
            {Array.from({length:42},(_,i)=>{
              const date=offset(gridStart,i);
              const items=entries.filter(e=>e.date===date&&!e.done);
              return <button key={date} aria-label={pretty(date)+' · '+items.length+' '+t('Open')} aria-pressed={date===day} onClick={()=>setDay(date)} className={'h-14 sm:h-16 rounded-xl flex flex-col items-center justify-center gap-1 '+(date===day?'bg-violet-600 text-white':(date===today?'ring-1 ring-violet-500 ':'')+(date.slice(0,7)===day.slice(0,7)?'bg-slate-50 hover:bg-violet-50':'text-slate-400'))}>
                {Number(date.slice(-2))}<span className="h-2 flex gap-1">{items.some(e=>e.kind==='Interview')&&<span className="rounded-full size-1.5 bg-sky-400"/>}{items.some(e=>e.kind==='Task')&&<span className="rounded-full size-1.5 bg-amber-400"/>}</span>
              </button>
            })}
          </div>
          <div className="flex gap-4 mt-4 text-xs text-slate-500"><span><b className="text-sky-400">●</b> {t('Interview')}</span><span><b className="text-amber-500">●</b> {t('Task')}</span></div>
        </section>
        <section className={panel+' p-5 min-w-0'}><h2 className="text-lg font-semibold">{pretty(day)}</h2><p className="text-xs mt-1 mb-4 text-slate-500">{t('Local time')} · {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>{agenda(daily,'Nothing scheduled for this date.')}
          <button className="text-violet-700 font-semibold mt-3" onClick={()=>editPlan('Task')}>+ {t('Add task for this day')}</button>
        </section>
      </div>}
      {view==='Tasks' && <section className={panel+' p-5'}>
        <div className="flex gap-2 flex-wrap mb-4">{['Open','Overdue','Completed','All'].map((s,i)=><button key={s} aria-pressed={scope===s} className={'rounded-lg px-3 py-2 font-medium '+(scope===s?'bg-violet-100 text-violet-700':'text-slate-500 hover:bg-slate-100')} onClick={()=>setScope(s)}>{t(s)} · {[outstanding.length,outstanding.filter(x=>x.date<today).length,tasks.length-outstanding.length,tasks.length][i]}</button>)}</div>
        {agenda(selectedTasks,'No tasks in this view.')}
      </section>}
      {view==='Analytics' && <>
        <div className="flex flex-wrap gap-3 items-center justify-between"><h2 className="text-lg font-semibold">{t('Current pipeline')} · {t('Candidates')} ({visible.length})</h2>
          <select aria-label={t('Filter by job')} className="bg-white p-3 rounded-xl border border-slate-200 max-w-full" value={role} onChange={e=>setRole(e.target.value)}><option value="">{t('All jobs')}</option>{jobs.map(j=><option key={j.title}>{j.title}</option>)}</select>
        </div>
        <section className="grid lg:grid-cols-2 gap-5">
          <div className={panel+' p-5 min-w-0'}><h2 className="text-lg font-semibold mb-5">{t('Candidates by stage')}</h2>
            <div className="flex h-52 gap-2 items-end border-b border-slate-200">{stages.map((s,i)=>{
              const count=stageTotals[i];
              return <button key={s} aria-label={t(s)+' · '+count} onClick={()=>navigate('Candidates',s,role)} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-2 hover:opacity-75"><b>{count}</b><span className="rounded-t-lg w-4/5" style={{background:colors[i],height:Math.max(1,count*80/Math.max(...stageTotals,1))+'%'}}/></button>
            })}</div>
            <div className="flex gap-2 text-[10px] sm:text-xs mt-3 text-slate-600">{stages.map(s=><span key={s} className="rf-chart-label flex-1 text-center min-w-0 break-words">{t(s)}</span>)}</div>
            <p className="text-xs mt-6 text-slate-500">{t('Select a bar to see the candidates in that stage.')}</p>
          </div>
          <div className={panel+' p-5 min-w-0'}><h2 className="text-lg font-semibold mb-5">{t('Workload by job')}</h2>
            {jobs.filter(j=>!role||equalTitle(j.title,role)).map(j=>{
              const people=visible.filter(p=>equalTitle(j.title,p.role));
              return <button key={j.title} className="block w-full mb-5 hover:text-violet-700" onClick={()=>navigate('Pipeline','',j.title)}><span className="flex gap-2 justify-between mb-2"><span className="truncate">{j.title}</span><b>{people.length}</b></span>
                <span className="block h-2 bg-slate-100 rounded-full overflow-hidden"><span className="bg-violet-500 block h-full rounded-full" style={{width:people.length*100/Math.max(1,visible.length)+'%'}}/></span>
              </button>
            })}
          </div>
        </section>
        <section className={panel+' p-5'}><h2 className="text-lg font-semibold mb-2">{t('Workspace activity · All jobs')}</h2>
          {['Interviews','Tasks'].map((s,i)=>{const list=i?tasks:calls;const done=list.filter(e=>e.done).length;return <button key={s} className="w-full text-left block py-3" onClick={()=>{setScope('All');navigate(i?'Tasks':'Calendar')}}><span className="flex justify-between mb-2">{t(s)}<span>{t('Done')} · {done}/{list.length}</span></span><span className="block bg-slate-100 h-3 rounded-full"><span className="block h-full bg-emerald-500 rounded-full" style={{width:100*done/Math.max(1,list.length)+'%'}}/></span></button>})}
        </section>
      </>}
      {view==='Jobs' && <section className="grid gap-5 lg:grid-cols-2">
        {jobs.map(job=>{
          const people=rows.filter(r=>equalTitle(r.role,job.title));
          return <article key={job.title} className={panel+' p-6 space-y-5'}>
            <div className="flex justify-between items-start gap-2"><Briefcase className="p-2 bg-violet-50 rounded-xl text-violet-600" size={42}/>
              <span className={'rounded-full px-3 py-1 text-xs font-semibold '+(job.open?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600')}>{t(job.open?'Active':'Closed')}</span></div>
            <div className="break-words"><h2 className="font-semibold text-xl">{job.title}</h2><p className="text-slate-500 mt-1">{job.location}</p></div>
            <div className="flex gap-5 text-slate-600"><span>{t('Candidates')} <b>{people.length}</b></span><span>{t('In interview')} <b>{people.filter(r=>r.stage==='Interview').length}</b></span></div>
            <div className="flex gap-3 justify-between border-t border-slate-100 pt-4 flex-wrap">
              <button className="text-violet-700 font-semibold" onClick={()=>navigate('Candidates','',job.title)}>{t('View candidates')} →</button>
              <button disabled={saving} className="text-slate-500 hover:text-violet-700" onClick={async()=>{if(await persist(rows,jobs.map(j=>j===job?{...j,open:!j.open}:j)))setMessage(job.title+' · '+t(job.open?'Closed':'Active'))}}>{t(job.open?'Close job':'Reopen job')}</button>
            </div>
          </article>
        })}
      </section>}
      {view==='Pipeline' && <section className="min-w-0" aria-label={t('Pipeline')}>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 focus-within:ring-2 focus-within:ring-violet-400">
            <Search size={16} className="text-slate-500"/>
            <input type="search" value={query} onChange={e=>setQuery(e.target.value)} className="w-48 max-w-[60vw] bg-transparent outline-none"
              placeholder={t('Search candidates')} aria-label={t('Search candidates')}/>
          </label>
          <span aria-live="polite" className="font-semibold">{t('Candidates')} · {visible.length}</span>
          {(query||role||filter) && <button className="inline-flex items-center gap-1 text-violet-700" onClick={()=>navigate('Pipeline')}>
            <X size={15}/>{pick('Clear filters','Сбросить фильтры','Скинути фільтри','Azzera filtri')}</button>}
          <span className="ml-auto text-xs text-slate-500">{t('Drag a card or choose a new stage on the card.')}</span>
        </div>
        <div className="flex flex-wrap gap-2 mb-4">
          {stages.map((stage,i)=><button key={stage} disabled={!!term && !stageTotals[i]}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium hover:border-violet-400 disabled:opacity-50"
            onClick={()=>{
              const lane = document.getElementById('lane-'+stage);
              const board = lane?.parentElement;
              if (lane && board) board.scrollBy({left: lane.getBoundingClientRect().left - board.getBoundingClientRect().left});
            }}>
            <span className="size-2 rounded-full" style={{background:colors[i]}}/>{t(stage)} <b>{stageTotals[i]}</b>
          </button>)}
        </div>
        {term && !visible.length && <p className={panel+' p-8 text-center'}>{t('No candidates')}</p>}
        <div className="flex min-w-0 gap-4 overflow-x-auto snap-x snap-proximity pb-4" tabIndex={0} aria-label={t('Hiring pipeline')}>
          {stages.map((stage,i)=>{
            const people=visible.filter(r=>r.stage===stage);
            if(term && !people.length)return null;
            return <section id={'lane-'+stage} key={stage} aria-label={t(stage)}
              className={'w-[88%] sm:w-[280px] shrink-0 snap-start rounded-2xl border p-2.5 min-h-48 '+(target===stage?'bg-violet-100 border-violet-400':'bg-slate-200/60 border-transparent')}
              style={{borderTop:'3px solid '+colors[i]}}
              onDragOver={e=>{if(dragged.current&&!saving){e.preventDefault();setTarget(stage)}}}
              onDrop={e=>{e.preventDefault();if(dragged.current&&!saving)void move(dragged.current,stage);dragged.current=null;setTarget('')}}>
              <h2 className="flex items-center gap-2 px-1 py-2 mb-2 font-semibold">
                {t(stage)}<span className="rounded-full bg-white px-2 py-0.5 text-xs tabular-nums">{people.length}</span>
                <button aria-label={t('Add candidate')+' · '+t(stage)} disabled={saving} title={t('Add candidate')+' · '+t(stage)}
                  className="ml-auto rounded-lg p-1 hover:bg-white" onClick={()=>{openForm(null);reset({name:'',email:'',role,stage,phone:'',telegram:'',linkedin:'',salary:'',skills:'',cv:''})}}><Plus size={17}/></button>
              </h2>
              {people.map(r=>{
                const pending=sorted.filter(item=>item.email===r.email&&!item.done);
                const interview=pending.find(item=>item.kind==='Interview');
                const todos=pending.filter(item=>item.kind==='Task');
                const overdue=todos.some(item=>item.date<today);
                const tags=r.skills?.split(/[,;]/).map(tag=>tag.trim()).filter(Boolean)??[];
                const hasCV=r.cv || attachments[r.email]?.files?.some(f=>f.kind==='resume');
                return <article key={r.email} draggable={!saving} onDragStart={e=>{dragged.current=r;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',stage)}}
                  onDragEnd={()=>{dragged.current=null;setTarget('')}} className={panel+' mb-3 p-3.5 cursor-grab transition-shadow hover:shadow-md active:cursor-grabbing'}>
                  <div className="flex items-center gap-2.5">
                    <button className="min-w-0 flex-1 flex items-center gap-2.5 text-left hover:text-violet-700" onClick={()=>openForm(r)}>
                      <span className="rf-avatar grid size-10 shrink-0 place-items-center rounded-xl font-semibold text-xs" style={{background:colors[i]+'25',color:'#31304a'}}>
                        {r.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}
                      </span>
                      <span className="min-w-0"><strong className="block break-words font-semibold">{r.name}</strong><span className="block break-words mt-0.5 text-xs text-slate-500">{r.role}</span></span>
                    </button>
                    <GripVertical size={16} className="text-slate-400"/>
                  </div>
                  {(tags.length>0||hasCV||r.salary) && <div className="flex flex-wrap gap-1.5 mt-3 text-xs">
                    {hasCV && <button onClick={()=>openForm(r)} className="rounded-md px-2 py-1 bg-violet-50 text-violet-700 font-semibold">CV ↗</button>}
                    {r.salary && <span className="max-w-full break-words rounded-md px-2 py-1 bg-slate-100 text-slate-600">{r.salary}</span>}
                    {tags.slice(0,3).map((tag,j)=><span key={j} className="max-w-full break-words rounded-md px-2 py-1 bg-slate-100 text-slate-600">{tag}</span>)}
                    {tags.length>3 && <button onClick={()=>openForm(r)}>+{tags.length-3}</button>}
                  </div>}
                  {interview && <button className="mt-3 flex w-full items-center gap-2 rounded-lg bg-violet-50 px-2 py-2 text-xs text-violet-700" onClick={()=>editPlan('Interview',interview)}>
                    <CalendarDays size={14}/>{pretty(interview.date)} · {interview.time}</button>}
                  <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                    <select disabled={saving} aria-label={t('Stage')+' '+r.name} className="min-w-0 flex-1 cursor-pointer rounded-lg border border-slate-200 px-2 py-2 text-xs text-slate-600" value={r.stage}
                      onChange={e=>{const next=stages.find(s=>s===e.target.value);if(next)void move(r,next)}}>
                      {stages.map(s=><option key={s} value={s}>{t(s)}</option>)}
                    </select>
                    <button title={t('Interview')+' · '+r.name} aria-label={t('Interview')+' · '+r.name} onClick={()=>editPlan('Interview',undefined,r)} className="p-2 text-slate-500 rounded-lg hover:bg-violet-50 hover:text-violet-700"><CalendarDays size={16}/></button>
                    <button title={(todos[0]?.title??t('Task'))+' · '+r.name} aria-label={t('Task')+' · '+r.name} onClick={()=>editPlan('Task',todos[0],r)} className={'flex gap-1 items-center p-2 text-xs rounded-lg hover:bg-violet-50 '+(overdue?'text-rose-600':'text-slate-500')}><ListChecks size={16}/>{todos.length||''}</button>
                  </div>
                </article>;
              })}
              {!people.length && <p className="text-xs text-slate-500 text-center py-8 border border-dashed border-slate-300 rounded-xl">{t('No candidates')}</p>}
            </section>;
          })}
        </div>
      </section>}
      {(overview||view==='Candidates') && <section className={panel+' overflow-hidden'}>
        <div className="flex flex-wrap justify-between items-center gap-3 p-5">
          <h2 className="text-lg font-semibold">{overview?t('Recent candidates'):t('All candidates')+' ('+visible.length+')'}</h2>
          {overview ? <button onClick={()=>navigate('Candidates')} className="text-violet-700 flex gap-1 items-center font-medium">{t('View all')} <ArrowUpRight size={16}/></button> : <div className="flex flex-wrap gap-2"><label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><Search size={16}/><input aria-label={t('Search candidates')} placeholder={t('Search candidates')} value={query} onChange={e=>setQuery(e.target.value)}/></label><select className="border border-slate-200 p-2 rounded-lg" aria-label={t('Filter by stage')} value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{t('All stages')}</option>{stages.map(s=><option key={s} value={s}>{t(s)}</option>)}</select></div>}
        </div>
        {(overview?rows.slice(0,5):visible).map(r=>{
          const color=colors[stages.indexOf(r.stage)];
          return <button key={r.email} onClick={()=>openForm(r)} className="w-full border-t border-slate-100 p-4 sm:px-5 flex items-center gap-3 hover:bg-violet-50 text-left">
            <span className="rf-avatar size-10 shrink-0 hidden sm:grid place-items-center font-semibold rounded-full" style={{color:'#31304a',background:color+'25'}}>{r.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase()}</span>
            <span className="min-w-0 flex-1"><strong className="block truncate font-semibold">{r.name}</strong><span className="text-xs text-slate-500 block truncate">{r.email}</span><span className="block truncate lg:hidden text-xs">{r.role}</span></span>
            <span className="hidden lg:block w-1/3 truncate text-slate-600">{r.role}</span>
            <span className="sm:w-32"><span className="inline-flex items-center gap-2 text-xs font-medium rounded-full py-1 px-3" style={{background:color+'1a'}}><span className="size-2 rounded-full" style={{background:color}}/>{t(r.stage)}</span></span><Pencil size={15} className="text-slate-400"/>
          </button>})}
        {!visible.length && <p className="p-8 text-center">{t('No matches.')} <button className="text-violet-700" onClick={()=>navigate('Candidates')}>{t('Clear filters')}</button></p>}
      </section>}
    </main>
    <dialog ref={planDialog} aria-label={t('Calendar')} className="m-auto w-[min(440px,92vw)] rounded-2xl p-6 text-slate-900 backdrop:bg-slate-950/50">
      {draft && <form className="space-y-4" onSubmit={e=>{e.preventDefault();submitPlan()}}>
        <div className="flex justify-between"><h2 className="text-xl font-semibold">{t((draft.id?'Edit ':'New ')+draft.kind.toLowerCase())}</h2><button type="button" aria-label={t('Close')} onClick={()=>planDialog.current?.close()}><X size={20}/></button></div>
        <label className="block font-medium">{t('Title')}<input className={input} required maxLength={120} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label className="block font-medium">{t('Candidate')}<select className={input} required={draft.kind==='Interview'} value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}>
          <option value="">{t(draft.kind==='Task'?'General task':'Choose a candidate')}</option>{rows.map(p=><option key={p.email} value={p.email}>{p.name} · {p.role}</option>)}
        </select></label>
        <label className="block font-medium">{t('Date')}<input type="date" min="1900-01-01" max="9999-12-31" className={input} value={draft.date} required onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
        {draft.kind==='Interview'&&<label className="block font-medium">{t('Start time (local)')}<input type="time" className={input} required value={draft.time} onChange={e=>setDraft({...draft,time:e.target.value})}/></label>}
        {problem && <p role="alert" className="text-rose-600">{t(problem)}</p>}
        <button disabled={saving} className={primary+' w-full'}>{t('Save '+draft.kind.toLowerCase())}</button>
      </form>}
    </dialog>
    <dialog ref={jobDialog} aria-labelledby="job-heading" className="m-auto w-[min(440px,92vw)] rounded-2xl p-6 text-slate-900 backdrop:bg-slate-950/50">
      <form className="space-y-5" onSubmit={event => jobForm.handleSubmit(addJob)(event)}>
        <div className="flex justify-between"><h2 id="job-heading" className="text-xl font-semibold">{t('Add job')}</h2><button type="button" aria-label={t('Close')} onClick={()=>jobDialog.current?.close()}><X size={18}/></button></div>
        {(['title','location'] as const).map(f=><label key={f} className="block font-medium">{t(f==='title'?'Job title':'Location')}<input className={input} {...jobForm.register(f)}/><span role="alert" className="text-red-600 text-xs">{errorText(jobForm.formState.errors[f]?.message)}</span></label>)}
        <button className={primary+' w-full'}>{t('Save job')}</button>
      </form>
    </dialog>
    <dialog ref={dialog} aria-labelledby="form-title" className="m-auto w-[min(740px,94vw)] max-h-[90dvh] rounded-2xl text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
      <form noValidate onSubmit={event => handleSubmit(save)(event)}>
        <header className="flex items-center gap-3 border-b border-slate-200 p-5">
          <span className="rf-avatar grid size-12 shrink-0 place-items-center rounded-2xl bg-violet-100 font-bold text-violet-700">
            {editing ? editing.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase() : <Users size={22}/>}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="form-title" className="truncate text-xl font-semibold">{editing?.name ?? t('Add candidate')}</h2>
            {editing && <p className="truncate text-sm text-slate-500">{editing.role} · {t(editing.stage)}</p>}
          </div>
          <button type="button" className="rounded-lg p-2 hover:bg-violet-50" aria-label={t('Close')} onClick={()=>dialog.current?.close()}><X size={20}/></button>
        </header>
        <div className="space-y-5 p-5">
          {!owner && <p className="text-slate-500">{t('Use fictional details for this demo.')}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            {(['name','email','role'] as const).map((field,i)=><label key={field} className="min-w-0 font-medium">
              {t(['Full name','Email','Job title'][i])}
              <input type={field==='email'?'email':'text'} list={field==='role'?'job-options':undefined} className={input} {...register(field)} aria-invalid={!!errors[field]}/>
              {errors[field] && <span role="alert" className="text-red-600 text-xs">{errorText(errors[field].message)}</span>}
            </label>)}
            <datalist id="job-options">{jobs.filter(j=>j.open).map(j=><option key={j.title} value={j.title}/>)}</datalist>
            <label className="min-w-0 font-medium">{t('Stage')}<select className={input} {...register('stage')}>{stages.map(s=><option key={s} value={s}>{t(s)}</option>)}</select></label>
          </div>
          {editing && <div className="flex flex-wrap gap-2">
            {(['Interview','Task'] as const).map(k=><button key={k} type="button" disabled={saving || !!note.trim()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-50" onClick={()=>{dialog.current?.close();editPlan(k,undefined,editing)}}>
              {k==='Interview'?<CalendarDays size={16}/>:<ListChecks size={16}/>} + {t(k)}
            </button>)}
          </div>}
          <section className="grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
            {([
              ['phone',{en:'Phone',ru:'Телефон',uk:'Телефон',it:'Telefono'}[locale],'+1 202 555 0147',30],
              ['telegram','Telegram','@username',33],
              ['linkedin','LinkedIn','https://linkedin.com/in/username',240],
              ['cv',{en:'CV link',ru:'Ссылка на резюме',uk:'Посилання на резюме',it:'Link al CV'}[locale],'https://example.com/cv.pdf',400],
              ['salary',{en:'Expected salary',ru:'Ожидаемая зарплата',uk:'Очікувана зарплата',it:'Stipendio desiderato'}[locale],'2 500 EUR',40],
              ['skills',{en:'Skills',ru:'Навыки',uk:'Навички',it:'Competenze'}[locale],'React, TypeScript, Figma',250],
            ] as const).map(([field,label,example,limit])=><div key={field} className="min-w-0">
              <div className="flex items-center justify-between">
                <label htmlFor={'person-'+field} className="font-medium">{label}</label>
                {(field==='cv'||field==='linkedin') && editing?.[field] && /^https:\/\//i.test(editing[field]) &&
                  <a href={editing[field]} target="_blank" rel="noopener noreferrer" aria-label={label} className="text-violet-700"><ArrowUpRight size={18}/></a>}
              </div>
              <input id={'person-'+field} className={input} placeholder={example} type={field==='phone'?'tel':field==='linkedin'||field==='cv'?'url':'text'}
                maxLength={limit} {...register(field)} aria-invalid={!!errors[field]}/>
              {errors[field] && <span role="alert" className="text-rose-600 text-xs">{{en:'Example',ru:'Пример',uk:'Приклад',it:'Esempio'}[locale]} · {example}</span>}
            </div>)}
          </section>
          {owner && editing && activeFiles?.id ? <CandidateFiles key={activeFiles.id} base={endpoint} pick={pick} info={activeFiles}
            onChange={next=>setAttachments(prev=>prev[editing.email]?.id===next.id?{...prev,[editing.email]:next}:prev)}/> :
            <p className="rounded-xl border border-slate-200 p-3 text-xs text-slate-500">{owner?
              pick('Save and reopen to attach files.','Сохрани и открой карточку снова, чтобы добавить файлы.','Збережи й відкрий картку знову, щоб додати файли.','Salva e riapri per allegare file.'):
              pick('Sign in to attach a photo or resume.','Войди в аккаунт, чтобы прикрепить фото или резюме.','Увійди, щоб додати фото або резюме.','Accedi per allegare foto o CV.')}</p>}
          {owner && <section className="space-y-2">
            <div className="flex items-center justify-between"><label htmlFor="candidate-note" className="font-semibold">{words.note}</label><span className="text-xs text-slate-500">{note.length} / 1500</span></div>
            <button type="button" className="text-xs font-medium text-violet-700" disabled={note.length>1460} onClick={()=>{
              setNote(note.trimEnd()+(note.trim()?'\n':'')+({en:'Rejection reason',ru:'Причина отказа',uk:'Причина відмови',it:'Motivo del rifiuto'}[locale])+': ');
              document.getElementById('candidate-note')?.focus();
            }}>+ {{en:'Rejection reason',ru:'Причина отказа',uk:'Причина відмови',it:'Motivo del rifiuto'}[locale]}</button>
            <textarea id="candidate-note" className={input+' resize-y'} value={note} maxLength={1500} rows={3} onChange={e=>setNote(e.target.value)}/>
          </section>}
          {editing && owner && <details key={editing.email} open className="rounded-xl border border-slate-200 p-4">
            <summary className="cursor-pointer font-semibold">{words.history} <span className="ml-1 text-sm text-violet-700">{history.length}</span></summary>
            <ol className="mt-2 max-h-48 overflow-y-auto pl-2">
              {history.map((event,i)=><li className="relative border-l border-slate-200 py-2 pl-4 break-words" key={i}>
                <span className="absolute -left-1 top-3 size-2 rounded-full" style={{background:colors[stages.findIndex(s=>s===event.stage)] ?? '#8264ed'}}/>
                <time className="block text-xs text-slate-500">{new Date(event.createdAt).toLocaleString(locale)}</time>
                {event.stage && <strong>{t(event.stage)}</strong>}
                {event.note && <p className="mt-1 whitespace-pre-wrap">{event.note}</p>}
              </li>)}
            </ol>
          </details>}
          {warning && <p role="alert" className="text-rose-600">{warning}</p>}
        </div>
        <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white p-4">
          {editing && <button type="button" disabled={saving} className="text-rose-600 text-sm font-medium" onClick={()=>removePerson(editing)}>{words.remove}</button>}
          <button type="submit" disabled={saving} className={primary+' ml-auto disabled:opacity-50'}>{t('Save candidate')}</button>
        </footer>
      </form>
    </dialog>
  </div>;
}

type AttachmentInfo={id:string;files:{kind:string;extension:string}[]};
function CandidateFiles({info,base,pick,onChange}:{
  info:AttachmentInfo; base:string; pick:(en:string,ru:string,uk:string,it:string)=>string;
  onChange:(next:AttachmentInfo)=>void;
}){
  const [busy,setBusy]=useState('');
  const [message,setMessage]=useState('');
  const [version,setVersion]=useState(0);
  const url=base+'/'+info.id+'/';
  async function upload(kind:string,file:File,limit:number){
    if(!file.size || file.size>limit*1024*1024){
      setMessage(pick('Check file size','Проверь размер файла','Перевір розмір файлу','Controlla la dimensione'));return;
    }
    setBusy(kind);setMessage('');
    try{
      const body=new FormData();body.append('file',file);
      const response=await fetch(url+kind,{method:'POST',credentials:'include',body,signal:AbortSignal.timeout(30000)});
      if(!response.ok)throw new Error();
      const result=await response.json();
      onChange({...info,files:[...info.files.filter(f=>f.kind!==kind),result]});
      setVersion(v=>v+1);
      setMessage(pick('File saved','Файл сохранён','Файл збережено','File salvato'));
    }catch{
      setMessage(pick('Upload failed. Check format and login.','Не удалось загрузить. Проверь формат и вход в аккаунт.','Перевір формат і вхід в акаунт.','Verifica formato e accesso.'));
    }finally{setBusy('')}
  }
  return <section className="space-y-3 border-t border-slate-200 pt-4">
    <p className="text-xs text-slate-500">{pick('Files are saved immediately','Файлы сохраняются сразу','Файли зберігаються одразу','I file vengono salvati subito')}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {(['photo','resume'] as const).map(kind=>{
        const photo=kind==='photo';
        const current=info.files.find(f=>f.kind===kind);
        const title=photo?pick('Photo','Фото','Фото','Foto'):pick('Resume','Резюме','Резюме','CV');
        const action=current?pick('Replace','Заменить','Замінити','Sostituisci'):pick('Upload','Загрузить','Завантажити','Carica');
        return <div key={kind} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
          {photo && current && <span role="img" aria-label={title} className="size-14 rounded-full bg-cover bg-center" style={{backgroundImage:'url('+url+'photo?v='+version+')'}}/>}
          <div className="flex-1"><strong>{title}</strong><p className="text-xs text-slate-500">{photo?'JPG, PNG · 2 MB':'PDF, DOCX · 5 MB'}</p>
            {!photo && current && <a className="text-violet-700 underline" href={url+kind}>{pick('Download','Скачать','Завантажити','Scarica')} {current.extension.toUpperCase()}</a>}
          </div>
          <label className="cursor-pointer rounded-lg bg-violet-50 px-2 py-2 text-xs font-semibold text-violet-700 focus-within:ring-2">
            {busy===kind?'…':action}
            <input type="file" className="sr-only" aria-label={action+' '+title} disabled={!!busy} accept={photo?'.jpg,.jpeg,.png':'.pdf,.docx'} onChange={e=>{
              const file=e.target.files?.[0];e.target.value='';
              if(file && (!current || window.confirm(action+' · '+title+'?')))void upload(kind,file,photo?2:5);
            }}/>
          </label>
        </div>;
      })}
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
