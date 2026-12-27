"use client";

import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {Preferences,ThemeStyles,usePreferences} from './preferences';
import { Settings, ChartColumn, ListChecks, ChevronLeft, ChevronRight, Columns3, GripVertical, Layers, LayoutDashboard, Users, Plus, Search, X, ArrowUpRight, Briefcase, CalendarDays, CircleCheck, Pencil } from "lucide-react";

const stages = ["Applied", "Screening", "Interview", "Offer", "Hired"] as const;
const colors = ["#8264ed", "#548cf4", "#ec9b45", "#df71ac", "#1eb293"];
const schema = z.object({
  name: z.string().trim().min(2, "Enter at least two characters").max(80),
  email: z.string().trim().email("Enter a valid email address"),
  role: z.string().trim().min(2, "Enter a job title").max(80),
  stage: z.enum(stages),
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
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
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
  const {locale,t,prefs,initials,dark}=client;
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
  function storePlan(next:Entry[]){
    setEntries(next);
    try {localStorage.setItem(planKey,JSON.stringify(next));}
    catch {setWarning('Browser storage is unavailable. Schedule changes are temporary.');}
  }
  function editPlan(kind:Entry['kind'],item?:Entry,person?:Candidate){
    setProblem('');
    setDraft(item??{kind,id:'',date:view==='Calendar'&&!person?day:today,time:kind==='Interview'?'10:00':'',title:kind==='Interview'?t('Interview'):'',email:person?.email??'',done:false});
    planDialog.current?.showModal();
  }
  function submitPlan(){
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
    storePlan(saved.id?entries.map(x=>x.id===saved.id?saved:x):[...entries,{...saved,id:crypto.randomUUID()}]);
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
        <input type="checkbox" aria-label={t('Complete')+' '+e.title} checked={e.done} className="size-4 shrink-0 accent-violet-600" onChange={()=>storePlan(entries.map(x=>x.id===e.id?{...x,done:!x.done}:x))}/>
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
  useEffect(() => {

    Promise.resolve().then(() => {
      try {
        const saved = localStorage.getItem(storageKey);
        const people = saved ? z.array(schema).parse(JSON.parse(saved)) : sample;
        const jobData = localStorage.getItem(jobsKey);
        setJobs(withRoles(jobData ? z.array(jobSchema).parse(JSON.parse(jobData)) : [], people));
        setRows(people);
        const local=iso(new Date());setToday(local);setDay(local);
        const data=localStorage.getItem(planKey);
        const schedule=data!==null?z.array(entrySchema).parse(JSON.parse(data)):demoPlan(local,people);
        setEntries(schedule);
        if(data===null)localStorage.setItem(planKey,JSON.stringify(schedule));
      } catch {setWarning('Could not load saved candidates. Showing sample data.');}
    });
  }, []);
  function navigate(next: string, stage = '', title = '') {
    setRole(title); setMessage('');
    setView(next); setQuery(''); setFilter(stage);
  }
  function openForm(row: Candidate | null) {
    setEditing(row);
    reset(row ?? {name:'', email:'', role, stage:stages.find(s=>s===filter) ?? 'Applied'});
    dialog.current?.showModal();
  }
  function save(data: Candidate) {
    if (rows.some(r => r !== editing && r.email.toLowerCase() === data.email.toLowerCase())) {
      setError('email', {message:'This email is already in use'}); return;
    }
    if (jobs.some(j=>!j.open && equalTitle(j.title,data.role)) && (!editing || !equalTitle(editing.role,data.role))) {
      setError('role',{message:'This job is closed. Reopen it in Jobs first.'});return;
    }
    const next = editing ? rows.map(r => r === editing ? data : r) : [data, ...rows];
    const linked = withRoles(jobs,next);
    if(editing && editing.email!==data.email)storePlan(entries.map(e=>e.email===editing.email?{...e,email:data.email}:e));
    persist(next,linked);
    if (view !== 'Pipeline') navigate('Candidates');
    else if (role && !equalTitle(role,data.role)) setRole('');
    setMessage(t('Saved')+' · '+data.name);
    dialog.current?.close();
  }
  function persist(next:Candidate[],positions:Job[]) {
    setRows(next); setJobs(positions);
    try {
      localStorage.setItem(storageKey,JSON.stringify(next));
      localStorage.setItem(jobsKey,JSON.stringify(positions));
      setWarning('');
    }
    catch {setWarning('Browser storage unavailable. Changes will be lost on reload.');}
  }
  function move(row:Candidate,stage:Candidate['stage']) {
    if(row.stage===stage) return;
    persist(rows.map(person=>person===row?{...person,stage}:person),jobs);
    setMessage(row.name+' → '+t(stage));
  }
  function addJob(job:Job) {
    if(jobs.some(j=>equalTitle(j.title,job.title))) {
      jobForm.setError('title',{message:'A job with this title already exists'});return;
    }
    persist(rows,[job,...jobs]); jobDialog.current?.close();
    setMessage(t('Added')+' · '+job.title);
  }
  const counts = stages.map(s => rows.filter(r => r.stage === s).length);
  const visible = rows.filter(r => (!role || equalTitle(role,r.role)) && (!filter || filter === r.stage) && [r.name,r.role,r.email].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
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
        <div><h1 className="text-3xl font-bold tracking-tight">{t(overview?'Hiring overview':view)}</h1><p className="mt-1 text-slate-500">{t('Demo workspace · Saved in this browser only')}</p></div>
        {view==='Calendar'?<button className={primary} onClick={()=>editPlan('Interview')}><Plus size={18}/>{t('Schedule interview')}</button>:view==='Tasks'?<button className={primary} onClick={()=>editPlan('Task')}><Plus size={18}/>{t('Add task')}</button>:(view==='Analytics'||view==='Settings')?null:view==='Jobs'?<button className={primary} onClick={()=>{jobForm.reset();jobDialog.current?.showModal()}}><Plus size={18}/>{t('Add job')}</button>:<button onClick={()=>openForm(null)} className={primary}><Plus size={18}/>{t('Add candidate')}</button>}
      </header>
      {view==='Settings'&&<Preferences client={client}/>}
      {client.failed&&<p role="alert">{t('Storage unavailable')}</p>}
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
              <button className="text-slate-500 hover:text-slate-900" onClick={()=>{persist(rows,jobs.map(j=>j===job?{...j,open:!j.open}:j));setMessage(job.title+' · '+t(job.open?'Closed':'Active'))}}>{t(job.open?'Close job':'Reopen job')}</button>
            </div>
          </article>
        })}
      </section>}
      {view==='Pipeline' && <section>
        <p className="mb-4 text-slate-500">{t('Drag a card or choose a new stage on the card.')}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 items-stretch gap-3">
          {stages.map((stage,i)=>{
            const people=visible.filter(r=>r.stage===stage);
            return <div key={stage} className={'rounded-2xl border p-2.5 min-h-36 '+(target===stage?'bg-violet-100 border-violet-400':'bg-slate-200/60 border-transparent')}
              onDragOver={e=>{if(dragged.current){e.preventDefault();setTarget(stage)}}}
              onDrop={e=>{e.preventDefault();if(dragged.current)move(dragged.current,stage);dragged.current=null;setTarget('')}}>
              <h2 className="flex items-center gap-2 px-1 py-2 mb-2 font-semibold"><span className="size-2 rounded-full" style={{background:colors[i]}}/>{t(stage)}<span className="text-slate-500 ml-auto">{people.length}</span></h2>
              {people.map(r=><article key={r.email} draggable onDragStart={e=>{dragged.current=r;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','RecruitFlow')}} onDragEnd={()=>{dragged.current=null;setTarget('')}} className={panel+' cursor-grab p-3 mb-3'}>
                <div className="flex items-center justify-between mb-3"><span className="size-8 rounded-full grid place-items-center text-xs font-bold" style={{background:colors[i]+'22'}}>{r.name.slice(0,1).toUpperCase()}</span><GripVertical size={17} className="text-slate-400"/></div>
                <button className="text-left font-semibold hover:text-violet-700 break-all" onClick={()=>openForm(r)}>{r.name}</button>
                <p className="text-xs mt-1 text-slate-500 break-words">{r.role}</p>
                <select aria-label={t('Stage')+' '+r.name} className="mt-4 border-t border-slate-100 w-full py-2 text-xs text-slate-600" value={r.stage} onChange={e=>move(r,e.target.value as Candidate['stage'])}>
                  {stages.map(s=><option key={s} value={s}>{t(s)}</option>)}
                </select>
              </article>)}
              {!people.length && <p className="text-xs text-slate-500 text-center py-5 border border-dashed border-slate-300 rounded-xl">{t('No candidates')}</p>}
            </div>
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
        <button className={primary+' w-full'}>{t('Save '+draft.kind.toLowerCase())}</button>
      </form>}
    </dialog>
    <dialog ref={jobDialog} aria-labelledby="job-heading" className="m-auto w-[min(440px,92vw)] rounded-2xl p-6 text-slate-900 backdrop:bg-slate-950/50">
      <form className="space-y-5" onSubmit={jobForm.handleSubmit(addJob)}>
        <div className="flex justify-between"><h2 id="job-heading" className="text-xl font-semibold">{t('Add job')}</h2><button type="button" aria-label={t('Close')} onClick={()=>jobDialog.current?.close()}><X size={18}/></button></div>
        {(['title','location'] as const).map(f=><label key={f} className="block font-medium">{t(f==='title'?'Job title':'Location')}<input className={input} {...jobForm.register(f)}/><span role="alert" className="text-red-600 text-xs">{errorText(jobForm.formState.errors[f]?.message)}</span></label>)}
        <button className={primary+' w-full'}>{t('Save job')}</button>
      </form>
    </dialog>
    <dialog ref={dialog} aria-labelledby="form-title" className="m-auto w-[min(440px,92vw)] rounded-2xl p-6 text-slate-900 backdrop:bg-slate-950/50">
      <form noValidate onSubmit={handleSubmit(save)} className="space-y-4">
        <div className="flex justify-between"><h2 id="form-title" className="text-xl font-semibold">{t(editing?'Edit candidate':'Add candidate')}</h2><button type="button" aria-label={t('Close')} onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
        {editing&&<div className="flex gap-4 text-violet-700 font-semibold">{(['Interview','Task'] as const).map(k=><button key={k} type="button" onClick={()=>{dialog.current?.close();editPlan(k,undefined,editing)}}>+ {t(k)}</button>)}</div>}
        <p className="text-slate-500">{t('Use fictional details for this demo.')}</p>
        {(['name','email','role'] as const).map((field,i)=><label key={field} className="block font-medium">{t(['Full name','Email','Job title'][i])}<input type={field==='email'?'email':'text'} list={field==='role'?'job-options':undefined} className={input} {...register(field)} aria-invalid={!!errors[field]}/>{errors[field] && <span role="alert" className="text-red-600 text-xs">{errorText(errors[field].message)}</span>}</label>)}
        <datalist id="job-options">{jobs.filter(j=>j.open).map(j=><option key={j.title} value={j.title}/>)}</datalist>
        <label className="block font-medium">{t('Stage')}<select className={input} {...register('stage')}>{stages.map(s=><option key={s} value={s}>{t(s)}</option>)}</select></label>
        <button type="submit" className={primary+' w-full'}>{t('Save candidate')}</button>
      </form>
    </dialog>
  </div>;
}
