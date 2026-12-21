'use client';
import {useRouter} from 'next/navigation';
import {instagramReport} from './instagramEvents';
import {nextStep,type ConnectionGuide} from './onboarding';
import {QuickReply} from './QuickReply';
import {Privacy} from './Privacy';
import type {Subscription} from './Billing';
import {Admin} from './Admin';
import {ShieldCheck} from 'lucide-react';
import {type Role,permissionError,validControl,control} from './access';
import {Reports,Schedule,Center,Importer} from './Reports';
import {notices,processDue} from './operations';
import {Menu,X,ChartColumn,Bell,CalendarClock,Upload} from 'lucide-react';
import {useEffectEvent} from 'react';
import {Inbox,Library,Pipeline} from './Desk';
import {MessagesSquare,PanelsTopLeft,BookmarkPlus} from 'lucide-react';
import {starter,score} from './model';
import './phase4.css';
import Link from 'next/link';
import {useState,useEffect,useSyncExternalStore,type ReactNode} from 'react';
import {LayoutDashboard,Workflow,Users,Settings2,Plus,Search,Download,Copy,Play,Trash2,Pause,ArrowRight,ChevronRight,CheckCircle2,FlaskConical} from 'lucide-react';
import {ThemeToggle} from '../_components/ThemeToggle';
import {LinkDropLogo} from '../_components/LinkDropLogo';
import {type Person,type Rule,type Data,commentReady,parts,blankPerson,templates,stages,record,csv,empty,sampleData,valid,WORKSPACE_BYTES} from './model';
import {Builder,Contact,Dialog,Setup} from './Forms';
import Overview,{ActivityList} from './Overview';
import './studio.css';
import './design.css';

type Props={billing?:Subscription;guide?:ConnectionGuide;compose?:boolean;messaging?:boolean;initialTab?:'Admin'|'Automations'|'Analytics'|'Contacts'|'Overview';role?:Role;owner?:string;initial?:Data;revision?:number;saveAction?:(data:Data,revision:number)=>Promise<boolean>;account?:ReactNode};
// Keep the original storage namespace so existing browser profiles retain their records.
const key='pingvale.local.v1';
const subscribe=()=>()=>{};
const menu=[['Overview',LayoutDashboard],['Automations',Workflow],['Inbox',MessagesSquare],['Contacts',Users],['Templates',PanelsTopLeft],['Analytics',ChartColumn],['Schedule',CalendarClock],['Notifications',Bell],['Admin',ShieldCheck],['Settings',Settings2]] as const;
type Modal={kind:'quick'|'setup'|'templates'|'import'}|{kind:'edit'|'test';rule:Rule}|{kind:'person';person:Person};

export default function Studio(props:Props){
 const ready=useSyncExternalStore(subscribe,()=>true,()=>false);
 return ready?<Workspace {...props}/>:<div className="p-8">{props.initial?.profile.name||'LinkDrop'} · Loading workspace…{props.account}</div>
}
function Workspace({billing,guide,compose,messaging,initialTab='Overview',role:assigned='Owner',owner='local',initial,revision=-1,saveAction,account}:Props){
 const [state,setState]=useState(()=>{
  if(initial)return {data:initial,revision,raw:null,blocked:false};
  try{
   const raw=localStorage.getItem(key);
   const data:Data=raw?JSON.parse(raw):sampleData(Date.now());
   if(!valid(data)||!validControl(data.control))throw Error();
   return {data,revision,raw,blocked:false};
  }catch{return {data:sampleData(Date.now()),revision,raw:null,blocked:true}}
 });
 const {data}=state;
 const router=useRouter();
 const live=instagramReport(data,0,Number.MAX_SAFE_INTEGER,'');
 const [preview,simulate]=useState<Role>('Owner');
 const role=initial?assigned:preview;
 const writable=role!=='Viewer';
 const settings=role==='Owner'||role==='Manager';
 const [expanded,expand]=useState(false);
 const [tab,setTab]=useState<string>(initialTab);
 const [modal,display]=useState<Modal|null>(initial&&!initial.profile.name&&assigned==='Owner'?{kind:'setup'}:compose&&assigned==='Owner'?{kind:'quick'}:null);
 const [query,search]=useState('');
 const [filter,choose]=useState('');
 const [tag,pick]=useState('');
 const [board,layout]=useState(false);
 const [due,dueOnly]=useState(false);
 const [focus,select]=useState('');
 const [busy,wait]=useState(false);
 const watch=!!initial&&!modal&&!busy&&['Overview','Contacts','Inbox','Analytics','Admin'].includes(tab);
 useEffect(()=>{
  if(!watch)return;
  function refresh(){if(document.visibilityState==='visible')router.refresh()}
  const interval=setInterval(refresh,60000);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',refresh)};
 },[watch,router]);
 if(watch&&initial&&revision>state.revision)setState({data:initial,revision,raw:null,blocked:false});
 const [error,fail]=useState('');
 const [toast,notify]=useState('');
 useEffect(()=>{const timer=setTimeout(()=>notify(''),3500);return ()=>clearTimeout(timer)},[toast]);
 function go(name:string){fail('');expand(false);dueOnly(false);setTab(name);search('');choose('');pick('')}
 function close(){if(!busy){display(null);fail('')}}
 async function commit(next:Data,message:string,destination?:string,afterSave?:()=>void){
  if(busy)return;
  fail('');wait(true);
  try{
   const issue=permissionError(data,next,role);
   if(issue)throw Error(issue);
   if(state.blocked||!valid(next))throw Error('Storage is unavailable or damaged. Existing data has been left untouched.');
   const raw=JSON.stringify(next);
   if(new Blob([raw]).size>WORKSPACE_BYTES)throw Error('Workspace storage is full. Export your contacts before clearing records.');
   if(saveAction){
     let saved=false;
     try{saved=await saveAction(next,state.revision)}catch{throw Error('Connection interrupted. Reload to verify whether the change was saved.')}
     if(!saved)throw Error('Could not save. Reload to check for changes in another tab.');
   }else{
    if(localStorage.getItem(key)!==state.raw)throw Error('Another tab changed this workspace. Reload before editing.');
    try{localStorage.setItem(key,raw)}catch{throw Error('Browser storage unavailable or full. Export your data and check storage settings.')}
   }
   setState({data:next,revision:state.revision+1,raw,blocked:false});display(null);notify(message);
   if(destination)go(destination);
   if(initial&&state.revision===-1)router.refresh();
   afterSave?.();
  }catch(e){fail(e instanceof Error?e.message:'Could not save this change.')}finally{wait(false)}
 }
 function erase(){
  if(role!=='Owner'||busy)return;
  if(initial){
   void commit({...empty({name:'My workspace',handle:'',industry:'Other',goal:'Collect leads'}),control:{plan:control(data).plan,members:[]}},'Workspace data erased','Overview');
   return;
  }
  try{
   if(localStorage.getItem(key)!==state.raw){fail('Storage changed. Reload before erasing.');return}
   localStorage.removeItem(key);window.location.reload();
  }catch{fail('Unable to erase local data. Check your browser storage settings.')}
 }
 const [now,tick]=useState(()=>Date.now());
 const refresh=useEffectEvent(()=>{
  const time=Date.now();tick(time);
  if(!writable||busy||modal||error||state.blocked)return;
  const next=processDue(data,time);
  if(next!==data)void commit(next,'Scheduled activity processed');
 });
 useEffect(()=>{
  const timer=setInterval(refresh,15000);
  const first=setTimeout(refresh,100);
  window.addEventListener('focus',refresh);
  return ()=>{clearTimeout(first);clearInterval(timer);window.removeEventListener('focus',refresh)};
 },[]);
 const unread=notices(data,now).filter(n=>!n.read).length;
 const tools={data,now,save:commit,open:(id:string)=>{select(id);go('Inbox')}};
 const caption:Record<string,string>={Admin:'Manage your plan, capacity and team access.',Analytics:'Track comments, contacts and replies by campaign.',Notifications:'Inbox alerts, due contacts and scheduled activity.',Schedule:'Plan local follow-ups and review the queue.'};
 const person=(p:Person)=>display({kind:'person',person:p});
 const edit=(rule:Rule)=>writable?display({kind:'edit',rule}):fail('Read-only access.');
 const create=()=>display({kind:initial?'quick':'templates'});
 const update=(rule:Rule,msg='Automation saved')=>commit({...data,rules:[rule,...data.rules.filter(r=>r.id!==rule.id)]},msg,'Automations');
 const setup=()=>settings?display({kind:'setup'}):go('Admin');
 const first=data.sample||!data.profile.name;
 const match=(...fields:string[])=>fields.join(' ').toLowerCase().includes(query.toLowerCase().trim());
 const today=new Date().toLocaleDateString('sv-SE');
 const people=data.people.filter(p=>(!due||!!p.due&&p.due<=today)&&match(p.name,p.handle,p.email,p.phone,p.tags,p.notes)&&(!filter||p.stage===filter)&&(!tag||parts(p.tags).includes(tag)));
 const rules=data.rules.filter(r=>match(r.name,r.keywords,r.trigger)&&(!filter||r.status===filter));
 function download(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv(people)],{type:'text/csv;charset=utf-8;'}));a.download='linkdrop-contacts.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 }
 const canChoose=guide?.state==='connected'&&guide.enabled;
 const step=guide&&role==='Owner'&&!first?nextStep(guide,data.rules,messaging):null;
 const isCRM=tab==='Contacts';

 const alert=error&&<p role="alert">{error}</p>;
 return <div className="studio">
 <aside>
 <div className="identity"><Link href="/"><LinkDropLogo/></Link><button className="mobileMenu" aria-label="Toggle navigation" aria-expanded={expanded} aria-controls="studio-nav" onClick={()=>expand(!expanded)}>{expanded?<X/>:<Menu/>}</button></div>
 <button className="business" onClick={setup}><span className="avatar">{(data.profile.name||'P').slice(0,1)}</span><span><b>{data.profile.name||'New workspace'}</b><small>{data.sample?'Sample business':data.profile.industry}</small></span><ChevronRight/></button>
 <nav id="studio-nav" className={expanded?"expanded":""}>{menu.map(([name,Icon])=><button key={name} aria-current={tab===name?'page':undefined} onClick={()=>go(name)}><Icon/>{name}{name==="Notifications"&&unread>0&&<span className="count">{unread}</span>}</button>)}</nav>
 <div className="sideEnd"><FlaskConical/><b>{initial?'Workspace':'Simulation mode'}</b><p>{initial?'Check sending status in Instagram settings':'Live sends are off'}</p></div>
 </aside>
 <div className="work" inert={busy}>
 <div className="top"><span>{initial?'LinkDrop':'Local workspace'} <ChevronRight/> <b>{data.profile.name||'Workspace'}</b></span><div><ThemeToggle/>{account||<Link href="/">Exit preview</Link>}</div></div>
 <main>
 <header><div><h1>{tab}</h1><p>{caption[tab]??(tab==='Inbox'?'Review comments and manage handoffs.':tab==='Templates'?'Start with a sequence or reuse a saved automation.':tab==='Overview'?'Track campaign activity and recent conversations.':isCRM?'Manage conversations, leads and follow-ups.':tab==='Automations'?'Create rules and test customer journeys.':'Manage your business profile and data.')}</p></div>
 {writable&&!caption[tab]&&tab!=='Settings'&&<button className="primary" onClick={isCRM?()=>person(blankPerson()):create}><Plus/>{isCRM?'Add contact':'New automation'}</button>}</header>
 {billing&&role==='Owner'&&tab!=='Admin'&&(billing.eligible||billing.used>=billing.cap*.8||billing.expires&&Date.parse(billing.expires)-now<3*86400000||billing.paused)&&<div className="welcome">
 <p>{billing.paused?'Workspace paused':billing.used>=billing.cap?'Match limit reached':billing.used>=billing.cap*.8?(billing.cap-billing.used)+' matches left':billing.eligible?'Ready to launch? Try Studio for 14 days. No card needed.':billing.kind+' access ends '+new Date(billing.expires!).toLocaleDateString()}</p>
 <button onClick={()=>go('Admin')}>Plans & usage →</button></div>}
 {initial&&tab==='Overview'&&<>
 {step&&guide&&<article className="launchGuide">
 <div><small>{step.done[3]?'Instagram automation':'Getting started'} {guide.username?' · @'+guide.username:''}</small>
 <h2>{step.done[3]?'Your replies are enabled':guide.scheduled?'Your replies are scheduled':'Set up your first automation'}</h2>
 <p>{step.description}</p></div>
 {step.href?<Link className="primary" href={step.href}>{step.label} →</Link>:<button className="primary" onClick={create}>{step.label} →</button>}
 {!step.done[3]&&<ol>{['Workspace','Instagram','Reply','Activate'].map((label,i)=><li key={label} className={step.done[i]?'complete':''}><span aria-label={step.done[i]?'Completed':'Step '+(i+1)}>{step.done[i]?'✓':i+1}</span>{label}</li>)}</ol>}
 </article>}
 <article><h2>Instagram activity</h2>
 <p>{live.comments} matched comments · {live.contacts} contacts · {live.accepted} DMs accepted by Meta</p>
 <small>Retained history · Refreshes every minute while visible</small>
 {guide?.username&&<p><Link href="/dashboard/instagram#execution-history">View delivery history →</Link></p>}
</article>
 <article><h2>Recent Instagram comments</h2>
 {(data.threads||[]).flatMap(t=>t.messages.filter(m=>m.instagram).map(m=>({m,id:t.id}))).sort((a,b)=>b.m.time-a.m.time).slice(0,5).map(({m,id})=><button className="quickEvent" key={m.instagram?.comment} onClick={()=>{select(id);go('Inbox')}}><b>@{data.people.find(p=>p.id===id)?.handle}</b><span>{m.text}</span><small>{m.instagram?.status}</small></button>)}
 {!live.comments&&<p>Matching comments will appear here once replies are enabled.</p>}</article></>}
 {state.blocked&&<p role="alert">Browser storage unavailable. This preview is read-only.</p>}
 {!modal&&alert}
 {settings&&first&&tab==='Overview'&&<div className="welcome"><div><b>{data.sample?'Sample workspace':'Welcome to LinkDrop'}</b><p>{data.sample?'Explore Studio Olive or start with your own business.':'Name your workspace to get started.'}</p></div><button onClick={setup}>Set up workspace <ArrowRight/></button></div>}
 {tab==='Admin'&&<Admin billing={billing} data={data} owner={owner} local={!initial} role={role} preview={r=>{simulate(r);fail('')}} save={commit}/>}
 {tab!=='Admin'&&role!=='Owner'&&<div className="accessLine"><ShieldCheck/>{role} access · {control(data).plan} plan { !initial&&<button onClick={()=>go('Admin')}>Change preview</button>}</div>}
 {tab==='Analytics'&&<Reports workspace={!!initial} data={data} now={now}/>}
 {tab==='Schedule'&&<fieldset disabled={!writable} style={{minWidth:0}}>{messaging&&<p>For Instagram DMs, schedule and cancel follow-ups in the Inbox. This calendar tracks internal activity only.</p>}<Schedule {...tools}/></fieldset>}
 {tab==='Notifications'&&<Center {...tools}/>}
 {tab==='Inbox'&&<Inbox writable={writable} messaging={messaging} workspace={!!initial} data={data} save={commit} person={person} focus={focus}/>}
 {tab==='Templates'&&<Library data={data} save={commit} edit={edit}/>}
 {!initial&&tab==='Overview'&&<Overview data={data} open={edit} go={go}/>}
 {(tab==='Automations'||isCRM)&&<article>
 <div className="tools">
 <label className="search"><Search/><input aria-label="Search" value={query} placeholder={isCRM?'Search contacts or tags':'Search rules or keywords'} onChange={e=>search(e.target.value)}/></label>
 <select aria-label="Filter" value={filter} onChange={e=>choose(e.target.value)}><option value="">{isCRM?'All stages':'All statuses'}</option>{(isCRM?stages:['Active','Draft','Paused']).map(x=><option key={x}>{x}</option>)}</select>
 {isCRM&&<><button disabled={!writable} onClick={()=>display({kind:'import'})}><Upload/>Import CSV</button><button aria-pressed={board} onClick={()=>layout(!board)}>{board?'List view':'Pipeline'}</button><button aria-pressed={due} onClick={()=>dueOnly(!due)}>Due now</button><select aria-label="Tag" value={tag} onChange={e=>pick(e.target.value)}><option value="">All tags</option>{Array.from(new Set(data.people.flatMap(p=>parts(p.tags)))).map(x=><option key={x}>{x}</option>)}</select><button disabled={!people.length} onClick={download}><Download/> Export CSV</button></>}
 </div>
 {isCRM&&board?<Pipeline people={people} data={data} save={commit} person={person} chat={id=>{select(id);go('Inbox')}}/>:isCRM?<><div className="tableWrap"><table><thead><tr><th>Contact</th><th>Stage</th><th>Score</th><th>Tags</th><th>Follow-up</th><th>Email</th></tr></thead>
 <tbody>{people.map((p,i)=><tr key={p.id} onClick={()=>person(p)}><td><button><span className={'avatar tone'+i%4}>{p.name.charAt(0)}</span><span>{p.name}<small>@{p.handle}</small></span></button></td><td><span className={'badge '+p.stage}>{p.stage}</span></td><td>{score(p,data)}</td><td>{p.tags||'—'}</td><td className={p.due&&p.due<=today?'danger':''}>{p.due||'—'}</td><td>{p.email||'—'}</td></tr>)}</tbody></table></div>
 <p>{people.length} {people.length===1?'contact':'contacts'} · {people.filter(p=>p.due&&p.due<=today).length} follow-ups due</p></>:<>
 {rules.map((r,i)=><div className="rule" key={r.id}>
 <button className="ruleName" onClick={()=>edit(r)}><span className={'avatar tone'+i%4}><Workflow/></span><span>{r.name}<small>{r.trigger} · {r.steps?.length||0} steps · {r.mode==='Any'?'Any text':r.keywords}</small></span></button>
 <span className={'badge '+r.status}>{initial&&r.status==='Active'?(commentReady(r,messaging)?(canChoose?'Ready':'Saved'):'Preview only'):r.status}</span>
 <div className="actions" inert={!writable}>
 {initial&&role==='Owner'&&guide&&guide.state!=='unavailable'&&r.status==='Active'&&commentReady(r,messaging)&&<Link href={canChoose?'/dashboard/instagram?rule='+encodeURIComponent(r.id)+'#activate':'/dashboard/instagram'}>{canChoose?'Choose post or reel':guide.state==='disconnected'?'Connect Instagram':'Check connection'} →</Link>}
 {!initial&&r.status==='Active'&&<button onClick={()=>display({kind:'test',rule:r})}><FlaskConical/>Test</button>}
 <button aria-label={r.status==='Active'?'Pause '+r.name:'Activate '+r.name} onClick={()=>update({...r,status:r.status==='Active'?'Paused':'Active'})}>{r.status==='Active'?<Pause/>:<Play/>}</button>
 <button title="Save as template" aria-label={'Save template '+r.name} onClick={()=>commit({...data,library:[{...r,id:crypto.randomUUID(),status:'Draft'},...(data.library||[])]},'Saved to Templates')}><BookmarkPlus/></button>
 <button aria-label={'Duplicate '+r.name} onClick={()=>edit({...r,id:'',name:r.name+' copy',status:'Draft'})}><Copy/></button>
 <button aria-label={'Delete '+r.name} onClick={()=>{if(confirm('Delete this automation? Historical counts will remain.'))commit({...data,rules:data.rules.filter(x=>x.id!==r.id)},'Automation deleted')}}><Trash2/></button>
 </div></div>)}
 {!rules.length&&<p>No matching automations. Change the filters or create a new rule.</p>}</>}
 </article>}
 {tab==='Settings'&&<article><h2>{data.profile.name||'Business profile'}</h2><p>{data.profile.handle?'@'+data.profile.handle+' · ':''}{data.profile.industry} · {data.profile.goal}</p>
 <button className="primary" disabled={!settings} onClick={setup}>{first?'Set up workspace':'Edit profile'}</button>
 <h3>Storage</h3><p>{initial?'Saved to your signed-in workspace.':'Data stays in this browser profile. Anyone using this profile can access it. Use fictional records only.'}</p>
 <button onClick={download}><Download/> Export all contacts</button>
 {role==='Owner'&&<Privacy data={data} busy={busy} local={!initial} erase={erase}/>}
 {!initial&&role==='Owner'&&<button className="danger" onClick={()=>{if(confirm('Replace all your local changes with the original sample records?'))commit(sampleData(Date.now()),'Sample restored','Overview')}}>Restore sample data</button>}</article>}
 </main></div>
 {toast&&<div role="status" className="toast"><CheckCircle2/>{toast}</div>}
 {modal&&<Dialog title={modal.kind==='quick'?'Comment to DM':modal.kind==='import'?'Import contacts':modal.kind==='setup'?'Workspace setup':modal.kind==='templates'?'Choose a starting point':modal.kind==='person'?'Contact details':modal.kind==='test'?modal.rule.name:'Automation builder'} close={close} wide={modal.kind==='edit'}>
 {alert}
 <fieldset disabled={busy||!writable}>
 {modal.kind==='import'&&<Importer data={data} save={commit}/>}
 {modal.kind==='quick'&&<QuickReply proceed={canChoose} save={rule=>commit({...data,rules:[rule,...data.rules]},canChoose?'Reply saved. Choose an upload to activate it.':'Reply saved. Sending stays off until you connect and confirm an upload.','Automations',()=>{
  if(canChoose)router.push('/dashboard/instagram?rule='+encodeURIComponent(rule.id)+'#activate');
 })} advanced={()=>display({kind:'templates'})}/>}
 {modal.kind==='setup'&&<Setup quick={!!initial&&first} profile={data.profile} first={first} finish={profile=>{
  if(initial&&first){void commit({...data,profile},'Workspace created','Overview');return}
  const rule=templates[['Book appointments','Collect leads','Share prices','Answer story replies'].indexOf(profile.goal)]||templates[0];
  commit(first?{...empty(profile),control:data.control,rules:[{...starter(rule),id:crypto.randomUUID()}]}:{...data,profile},'Workspace saved',first?'Automations':'Overview');
 }}/>}
 {modal.kind==='templates'&&<div className="choices">{templates.map(t=><button key={t.id} className="choice" onClick={()=>edit(starter(t))}><span>{t.name}<small>{t.trigger}</small></span><ChevronRight/></button>)}
 <button className="choice" onClick={()=>edit({...templates[0],id:'',name:'',keywords:'',reply:'',message:'',tag:'',url:'',status:'Draft'})}><Plus/>Start from scratch</button></div>}
 {modal.kind==='edit'&&<Builder rule={modal.rule} save={update}/>}
 {modal.kind==='test'&&<Builder rule={modal.rule} save={update} test={(user,text,follows,click)=>{
 try{const next=record(data,modal.rule,user,text,follows,click,Date.now(),crypto.randomUUID());select(next.runs[0].person);commit(next,'Simulation recorded · '+next.runs[0].outcome,next.runs[0].person?'Inbox':undefined)}
 catch(e){fail((e as Error).message)}
 }}/>}
 {modal.kind==='person'&&<Contact person={modal.person} people={data.people} save={p=>commit({...data,people:[p,...data.people.filter(x=>x.id!==p.id)]},'Contact saved','Contacts')}
 history={modal.person.id&&<><button type="button" onClick={()=>{select(modal.person.id);close();go('Inbox')}}>Open conversation</button><h3>Recent interactions</h3><ActivityList data={data} person={modal.person.id}/></>}
 remove={()=>{if(confirm('Delete this contact and their history?'))commit({...data,people:data.people.filter(p=>p.id!==modal.person.id),jobs:data.jobs?.filter(j=>j.contact!==modal.person.id),threads:data.threads?.filter(t=>t.id!==modal.person.id),runs:data.runs.filter(r=>r.person!==modal.person.id)},'Contact deleted','Contacts')}}/>}
 </fieldset></Dialog>}
 </div>
}

