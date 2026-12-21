'use client';
import {useEffect,useState,useRef} from 'react';
import {Activity,Building2,ReceiptText,ScrollText,RefreshCw,ShieldCheck} from 'lucide-react';
import Payments from './Payments';
import Link from 'next/link';
import './platform.css';

type Customer={id:string;name:string;paused:boolean;plan:string;revision:number;usage:number[]};
type Snapshot={local?:boolean;checked:string;period:string;customers:Customer[];
 events:{seq:number;actor:string;customer:string;action:string;detail:string;at:string}[];
 drafts:{customer:string;period:string;plan:string;amount:number}[]};
const tabs=['Customers','Billing','Audit log','Health'];
const icons=[Building2,ReceiptText,ScrollText,Activity];
const money=(n:number)=>'₹'+(n/100).toLocaleString('en-IN');
export default function Platform(){
 const [data,set]=useState<Snapshot>(),[tab,show]=useState('Customers'),[query,search]=useState('');
 const [busy,wait]=useState(false),[error,fail]=useState(''),[ms,latency]=useState(0);
 const [pending,choose]=useState<{c:Customer;op:string}>();
 const lock=useRef(false);
 async function run(op='read',c?:Customer,reason?:string){
  if(lock.current)return;
  lock.current=true;wait(true);fail('');
  const start=performance.now();
  try{
   const response=await fetch('/api/platform',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},body:JSON.stringify({op,target:c?.id,expected:c?.revision,reason})});
   if(response.status===403){set(undefined);throw Error('Operator access required.')}
   if(response.status===409)throw Error('Change rejected. Refresh and check the workspace and billing period.');
   if(!response.ok)throw Error();
   const snapshot=await response.json();
   set(snapshot);latency(Math.round(performance.now()-start));if(op!=='read')choose(undefined);
  }catch(e){if(!(e instanceof Error&&e.message.startsWith('Change rejected'))){set(undefined);choose(undefined)}fail(e instanceof Error&&/^(Operator|Change rejected)/.test(e.message)?e.message:'Check failed. Verify your session and database, then refresh.')}
  finally{lock.current=false;wait(false)}
 }
 useEffect(()=>{
  const check=()=>{if(!document.hidden)void run()};
  const first=setTimeout(check,0),timer=setInterval(check,30000);
  return ()=>{clearTimeout(first);clearInterval(timer)}
 },[]);
 const customers=data?.customers||[];
 const who=(id:string)=>customers.find(c=>c.id===id)?.name||id;
 const match=(text:string)=>text.toLowerCase().includes(query.trim().toLowerCase());
 const rows=customers.filter(c=>match([c.name,c.id,c.plan,c.paused?'paused':'active'].join(' ')));
 const drafts=data?.drafts.filter(d=>d.period===data.period)||[];
 const events=data?.events.filter(e=>match([who(e.customer),e.customer,e.actor,e.action,e.detail].join(' ')))||[];
 return <main className="ops"><div className="opsWrap">
 <header><strong><ShieldCheck/> LinkDrop <small>Super admin</small></strong><Link href="/studio">Open studio ↗</Link></header>
 <section><div><h1>Platform overview</h1><p>{data?.local?'Local preview · Sample customers · Resets on restart':'Workspace operations'} · Manual billing</p></div>
 <button disabled={busy} onClick={()=>run()}><RefreshCw size={15}/>{busy?'Checking…':'Refresh'}</button></section>
 {error&&<p role="alert">{error}</p>}
 {data&&<>
 <div className="opsStats">{[['Customers',customers.length],['Paused',customers.filter(c=>c.paused).length],['Drafts this month',money(drafts.reduce((n,d)=>n+d.amount,0))],['Last check',error?'Review':ms+' ms']].map(([title,value],i)=>{
 const Icon=[Building2,ShieldCheck,ReceiptText,Activity][i];return <article key={title}><Icon/><p>{title}</p><b>{value}</b></article>})}</div>
 <nav>{tabs.map((name,i)=>{const Icon=icons[i];return <button key={name} aria-pressed={tab===name} onClick={()=>{show(name);search('');choose(undefined)}}><Icon size={17}/>{name}</button>})}</nav>
 <article><section><h2>{tab}</h2>{tab!=='Health'&&<input aria-label="Search" placeholder="Search records" value={query} onChange={e=>search(e.target.value)}/>}</section>
 {pending&&<form onSubmit={e=>{e.preventDefault();void run(pending.op,pending.c,String(new FormData(e.currentTarget).get('reason')))}}><b>{pending.op} · {pending.c.name}</b>
 <p>{pending.op==='Draft'?'Create one estimate for this UTC month. No charge.':pending.op==='Pause'?'Block workspace saves. Existing data remains readable.':'Allow workspace saves again.'}</p>
 <input name="reason" placeholder="Reason for audit log" required minLength={3} maxLength={160}/><button disabled={busy}>Confirm {pending.op}</button><button type="button" disabled={busy} onClick={()=>choose(undefined)}>Cancel</button></form>}
 {tab==='Customers'&&<p>Pause restricts workspace edits. Search by name, ID, status or plan.</p>}
 {tab==='Billing'&&<Payments who={who} reload={()=>void run()}/>}
 {tab==='Billing'&&<p>{data.period.slice(0,7)} · Monthly estimates in INR. Taxes and payments excluded.</p>}
 {(tab==='Billing'||tab==='Customers')&&(rows.length?rows.map(c=>{
 const draft=drafts.find(d=>d.customer===c.id);
 const op=tab==='Billing'?'Draft':c.paused?'Resume':'Pause';
 return <section className="opsRow" key={c.id}><div><b>{c.name}</b> <small>{c.plan==='Agency'?'Scale':c.plan}</small><p>{c.id}</p></div>
 {tab==='Customers'?<div><b>{c.paused?'Paused':'Active'}</b><p>{c.usage[0]} active rules · {c.usage[1]} contacts · {c.usage[2]} queued · {c.usage[3]} seats</p></div>:<b>{draft?draft.plan+' · '+money(draft.amount):c.plan==='Free'?'No fee':c.paused?'Paused':'Ready for draft'}</b>}
 <button disabled={busy||!!pending||op==='Draft'&&(!!draft||c.paused||c.plan==='Free')} onClick={()=>choose({c,op})}>{op==='Draft'&&draft?'Drafted':op}</button></section>
 }):<p>No customers found.</p>)}
 {tab==='Billing'&&<details><summary>Draft history</summary>{data.drafts.filter(d=>match(who(d.customer))).map(d=><p key={d.customer+d.period}>{d.period} · {who(d.customer)} · {d.plan} · {money(d.amount)}</p>)}</details>}
 {tab==='Audit log'&&<><p>Latest 200 events · Times shown in your time zone</p>{!events.length&&<p>No matching events.</p>}{events.map(e=><details key={e.seq}><summary>{e.action} · {who(e.customer)} · {new Date(e.at).toLocaleString()}</summary><p>{e.detail}</p><p>Actor {e.actor||'System'} · Customer {e.customer}</p></details>)}</>}
 {tab==='Health'&&<><p>Checks every 30 seconds while visible. Last success {new Date(data.checked).toLocaleString()}</p>
 <section className="opsRow"><b>Application and database</b><span>{error?'Refresh required':'Responding · '+ms+' ms round trip'}</span></section>
 <section className="opsRow"><b>Audit history</b><span>{data.events.length} recent records loaded</span></section>
 <section className="opsRow"><b>Payment verification</b><span>Manual</span></section></>}
 </article></>}
 </div></main>
}
