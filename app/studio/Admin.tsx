'use client';
import {Billing,displayPlan,type Subscription} from './Billing';
import {useState} from 'react';
import {Check,ChevronRight,UsersRound,ShieldCheck,SlidersHorizontal,Trash2} from 'lucide-react';
import {WORKSPACE_BYTES,type Data} from './model';
import {control,descriptions,keys,metrics,plans,quotaError,roles,usage,type Role,type Member,type Plan,type Control} from './access';
import './admin.css';

type Props={billing?:Subscription;data:Data;role:Role;owner:string;local:boolean;preview:(role:Role)=>void;save:(data:Data,message:string)=>Promise<void>};
const names=Object.keys(plans) as Plan[];
const tabs=['Summary','Plans','Team'];
const money=(n:number)=>'₹'+n.toLocaleString('en-IN');
export function Admin({billing,data,role,owner,local,preview,save}:Props){
 const [tab,show]=useState('Summary');
 const [error,fail]=useState('');
 const usedBytes=new TextEncoder().encode(JSON.stringify(data)).length;
 const config=control(data),plan=config.plan,limits=plans[plan],counts=usage(data);
 const manage=role==='Owner';
 function update(changes:Partial<Control>,msg:string){
  fail('');return save({...data,control:{...config,...changes}},msg);
 }
 function add(form:HTMLFormElement){
  const fields=new FormData(form);
  const id=local?crypto.randomUUID():String(fields.get('uid')).toLowerCase().trim();
  const name=String(fields.get('name')).trim();
  const nextRole=String(fields.get('role')) as Member['role'];
  if(!name)return fail('Enter a team member name.');
  if(id===owner||config.members.some(m=>m.id===id||m.name.toLowerCase()===name.toLowerCase()))return fail('This user or name is already listed.');
  if(!local&&!confirm('Grant '+name+' access to all contacts, messages and workspace data? Verify their user ID first.'))return;
  void update({members:[...config.members,{id,name,role:nextRole}]},'Team member added');
  form.reset();
 }
 return <div className="admin">
 <div className="adminBar">
 <div className="tabs">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{show(t);fail('')}}>{t}</button>)}</div>
 {local?<label>Preview role<select value={role} onChange={e=>{preview(e.target.value as Role);fail('')}}>{roles.map(r=><option key={r}>{r}</option>)}</select></label>:<b>{role} access</b>}
 </div>
 <div className="accessLine"><ShieldCheck/><span><b>{role}</b> · {descriptions[role]}</span></div>
 {!local&&tab!=='Team'&&(billing?<Billing key={billing.kind+billing.plan} info={billing} manage={manage}/>:<article>Billing is unavailable. Reload after creating your workspace or contact support.</article>)}
 {tab==='Summary'&&<>
 {local&&<article className="planStrip"><div><small>Current plan · Test subscription</small><h2>{plan}</h2><p>{money(limits.price)} / month · No charges</p></div>
 <button className="primary" onClick={()=>show('Plans')}>Compare plans<ChevronRight/></button></article>}
 {!local&&<button className="primary" onClick={()=>show('Plans')}>Compare plans</button>}
 <article><header><h2>Workspace usage</h2><small>Current capacity</small></header>
 <div className="meters">{keys.map(k=>{
 const pct=counts[k]/limits[k]*100;
 return <div key={k} className={pct>=100?'meter full':'meter'}><header><b>{metrics[k]}</b><span>{counts[k]} / {limits[k]}</span></header>
 <progress aria-label={metrics[k]} max={limits[k]} value={Math.min(counts[k],limits[k])}/>
 <small>{pct>=100?'Limit reached':(limits[k]-counts[k])+' remaining'}</small></div>
 })}</div>
 <p>Paused rules and completed jobs free up capacity. </p>
 <label>Workspace storage · {(usedBytes/1000000).toFixed(2)} of 4 MB
 <progress aria-label="Workspace storage" value={usedBytes} max={WORKSPACE_BYTES}/></label>
 {usedBytes>=WORKSPACE_BYTES*.8&&<p role="alert">Storage is nearly full. Export contacts and review old conversations before your next campaign.</p>}</article>
 <div className="columns"><article><h2><UsersRound/> Team</h2><p>{counts.seats} of {limits.seats} seats in use, including the owner.</p><button onClick={()=>show('Team')}>View team <ChevronRight/></button></article>
 <article><h2><SlidersHorizontal/> Operations</h2><p>{data.rules.filter(r=>r.status==='Draft').length} drafts · {data.threads?.filter(t=>t.unread&&!t.closed).length||0} unread conversations</p><p>{data.jobs?.filter(j=>j.status==='Completed').length||0} completed follow-ups</p></article></div>
 </>}
 {tab==='Plans'&&<>
 <p>{local?'Preview plans locally. No charges.':'Paid plans last 30 days. Match allowances reset on the first of each month at 00:00 UTC. Trials have a separate 500-match allowance. On expiry Free limits apply. Your data stays available. Reduce excess active rules and seats to resume matching.'}</p>
 <div className="planGrid">{names.map(name=>{
 const selected=name===plan,reason=quotaError(data,name);
 return <article key={name} className={selected?'current':''}>
 <header><h2>{displayPlan(name)}</h2>{selected&&<span className="badge Active">Current</span>}</header>
 <strong>{money(plans[name].price)}</strong> / 30 days
 <ul><li><Check/>{plans[name].matches} monthly comment matches</li>{keys.map(k=><li key={k}><Check/>{plans[name][k]} {metrics[k].toLowerCase()}</li>)}</ul>
 {local&&<button disabled={selected||!manage||!!reason} className="primary" onClick={()=>{if(confirm('Switch to '+name+' now? No payment will be taken.'))update({plan:name},name+' plan selected')}}>{selected?'Current plan':!manage?'Owner only':'Switch to '+name}</button>}
 {reason&&!selected&&<p>{reason} Reduce usage first. No records will be deleted.</p>}
 </article>
 })}</div></>}
 {tab==='Team'&&<>
 <article><header><h2>Workspace members</h2><span className="badge">{counts.seats} / {limits.seats} seats</span></header>
 <p>{local?'Local sample members only. Preview roles above to test permissions. No invitations are sent.':'Add an existing verified user by their account ID. Members can read all workspace data.'}</p>
 <div className="member"><span className="avatar">O</span><div><b>Workspace owner</b><small>{local?'Local preview':owner}</small></div><span className="badge">Owner</span></div>
 {config.members.map(m=><div className="member" key={m.id}><span className="avatar">{m.name[0].toUpperCase()}</span><div><b>{m.name}</b><small>{local?descriptions[m.role]:m.id}</small></div>
 <select aria-label={'Role for '+m.name} value={m.role} disabled={!manage} onChange={e=>update({members:config.members.map(x=>x.id===m.id?{...x,role:e.target.value as Member['role']}:x)},'Role updated')}>
 {roles.slice(1).map(r=><option key={r}>{r}</option>)}</select>
 {manage&&<button className="danger" aria-label={'Remove '+m.name} onClick={()=>{if(confirm('Remove '+m.name+' from this workspace?'))update({members:config.members.filter(x=>x.id!==m.id)},'Member removed')}}><Trash2/></button>}</div>)}
 {manage&&(counts.seats>=limits.seats?<button onClick={()=>show('Plans')}>All seats filled · Compare plans <ChevronRight/></button>:
 <form onSubmit={e=>{e.preventDefault();add(e.currentTarget)}}>
 <label>Display name<input name="name" required maxLength={80} placeholder="Alex Chen"/></label>
 {!local&&<label>Account ID<input name="uid" required pattern="[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}"/></label>}
 <label>Role<select name="role" defaultValue="Viewer">{roles.slice(1).map(r=><option key={r}>{r}</option>)}</select></label>
 <button className="primary">Add member</button></form>)}
 {error&&<p role="alert">{error}</p>}</article>
 <article><h2>Permissions</h2>{roles.map(r=><div className="split" key={r}><b>{r}</b><p>{descriptions[r]}</p></div>)}</article>
 </>}
 </div>
}
