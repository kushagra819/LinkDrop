'use client';
import {useState} from 'react';
import {Download,ArrowRight,CalendarClock,CheckCheck,Upload} from 'lucide-react';
import {type Data,type Person,type Job,csvCell,stages} from './model';
import {parseCSV,report,localDate,notices} from './operations';
import {stamp} from './Overview';
import './reports.css';
import {instagramReport} from './instagramEvents';

type Props={data:Data;now:number;save:(d:Data,msg:string)=>Promise<void>;open:(id:string)=>void};
function download(name:string,rows:(string|number)[][]){
 const blob=new Blob([rows.map(row=>row.map(x=>csvCell(String(x))).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name+'.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
export function Reports({data,now,workspace}:Pick<Props,'data'|'now'>&{workspace?:boolean}){
 const [days,period]=useState(30),[id,filter]=useState('');
 const today=new Date(now);today.setHours(24,0,0,0);
 const end=today.getTime(),start=today.setDate(today.getDate()-days);
 const current=report(data,start,end,id),prior=report(data,today.setDate(today.getDate()-days),start,id);
 const live=instagramReport(data,start,end,id);
 if(workspace){
  const rows=data.rules.filter(r=>!id||r.id===id).map(r=>({name:r.name,...instagramReport(data,start,end,r.id)}));
  return <> <div className="tools"><select aria-label="Reporting period" value={days} onChange={e=>period(+e.target.value)}>{[7,14,30,90].map(n=><option value={n} key={n}>Last {n} days</option>)}</select>
 <select aria-label="Campaign" value={id} onChange={e=>filter(e.target.value)}><option value="">All automations</option>{data.rules.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>

  <button disabled={!rows.length} onClick={()=>download('instagram-'+localDate(now),[['Automation','Comments','Contacts','Accepted DMs'],...rows.map(r=>[r.name,r.comments,r.contacts,r.accepted])])}>Export CSV</button></div>
  <div className="stats">{Object.entries({'Matched comments':live.comments,'Contacts':live.contacts,'DMs accepted':live.accepted,'Capture only':live.captured}).map(([label,value])=><article key={label}><span>{label}</span><h2>{value}</h2></article>)}</div>
  <article><h2>Instagram activity</h2><p>Based on saved comments. Meta acceptance does not confirm delivery.</p>
  <div className="tableWrap"><table><thead><tr><th>Automation</th><th>Comments</th><th>Contacts</th><th>DMs accepted</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td>{r.name}</td><td>{r.comments}</td><td>{r.contacts}</td><td>{r.accepted}</td></tr>)}</tbody></table></div>
  {!live.comments&&<p>No matching comments in this period.</p>}</article></>
 }
 const metrics=[['tests','Trigger tests'],['sent','Opening replies'],['unique','People reached'],['rate','Click rate']] as const;
 return <>
 <div className="tools"><select aria-label="Reporting period" value={days} onChange={e=>period(+e.target.value)}>{[7,14,30,90].map(n=><option value={n} key={n}>Last {n} days</option>)}</select>
 <select aria-label="Campaign" value={id} onChange={e=>filter(e.target.value)}><option value="">All automations</option>{data.rules.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select>
 <button disabled={!current.tests} onClick={()=>download('campaigns-'+localDate(now),[['Campaign','Tests','Sent','Clicks','Click rate (%)','Waiting','Skipped','People'],...current.campaigns.map(c=>[c.name,c.tests,c.sent,c.clicks,c.rate,c.waiting,c.skipped,c.unique])])}><Download/>Export report</button></div>
 {!data.sample&&<><article><h2>Instagram activity</h2><p>{live.comments} matched comments · {live.contacts} contacts · {live.captured} capture only · {live.accepted} private replies accepted by Meta</p><small>Based on retained inbox records. Acceptance does not confirm delivery. Refreshes every minute while visible.</small></article><h2>Simulation results</h2></>}
 <div className="stats">{metrics.map(([k,label])=>{
 const diff=+(current[k]-prior[k]).toFixed(1);
 return <article key={k}><div>{label}</div><strong>{current[k]}{k==='rate'?'%':''}</strong><p>{diff>0?'+':''}{diff}{k==='rate'?' pp':''} vs previous {days} days</p></article>
 })}</div>
 <div className="columns"><article><h2>From trigger to click</h2><p>{current.waiting} waiting for a follow · {current.skipped} skipped</p>
 {([['Tests',current.tests],['Matched',current.tests-current.skipped],['Replies',current.sent],['Link clicks',current.clicks]] as const).map(([label,n])=><div className="rank" key={label}><span>{label}</span><b>{n}</b><i><em style={{width:100*n/(current.tests||1)+'%'}}/></i></div>)}</article>
 <article><h2>Lead stages</h2><p>Current CRM · All contacts</p>{stages.map(stage=><div className="split" key={stage}><span>{stage}</span><b>{data.people.filter(p=>p.stage===stage).length}</b></div>)}</article></div>
 <article><h2>Campaign comparison</h2><p>Click rate measures clicks per simulated opening reply.</p>
 <div className="tableWrap"><table><thead><tr>{['Automation','Tests','Replies','Clicks','Click rate','Waiting','Skipped'].map(x=><th key={x}>{x}</th>)}</tr></thead>
 <tbody>{current.campaigns.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.tests}</td><td>{c.sent}</td><td>{c.clicks}</td><td>{c.rate}%</td><td>{c.waiting}</td><td>{c.skipped}</td></tr>)}</tbody></table></div>{!current.tests&&<p>No tests in this period.</p>}</article>
 </>
}
export function Importer({data,save}:Pick<Props,'data'|'save'>){
 const [preview,set]=useState<{people:Person[];issues:string[]}>(),[error,fail]=useState('');
 const [loading,wait]=useState(false);
 return <div className="choices"><p>Include a unique Handle for each contact. Existing contacts are never overwritten. Use fictional data for testing.</p>
 <button onClick={()=>download('contact-template',[['Name','Handle','Email','Phone','Stage','Tags','Notes','Follow up']])}><Download/>Download blank CSV</button>
 <label>Choose CSV · 500 KB maximum<input type="file" accept=".csv,text/csv" disabled={loading} onChange={async e=>{
 const file=e.target.files?.[0];set(undefined);fail('');if(!file)return;
 wait(true);
 try{
 if(file.size>500000)throw Error('File exceeds 500 KB.');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 set(parseCSV(text,data.people,Date.now()));
 }catch(err){fail(err instanceof Error?err.message:'Cannot read file.')}finally{wait(false)}
 }}/></label>
 {error&&<p role="alert">{error}</p>}
 {preview&&<><h3>{preview.people.length} ready · {preview.issues.length} skipped</h3>
 {preview.people.slice(0,5).map(p=><p key={p.id}>{p.name} · @{p.handle} · {p.stage}</p>)}
 {preview.issues.length>0&&<details><summary>Skipped records</summary>{preview.issues.map(x=><p key={x}>{x}</p>)}</details>}
 <button className="primary" disabled={!preview.people.length} onClick={()=>save({...data,people:[...preview.people,...data.people]},'Imported '+preview.people.length+' contacts')}><Upload/>Import valid contacts</button></>}
 </div>
}
export function Schedule({data,save,open,now}:Props){
 const [job,edit]=useState<Job>(),[error,fail]=useState('');
 const jobs=[...(data.jobs||[])].sort((a,b)=>a.at-b.at);
 const [filter,show]=useState('Scheduled');
 return <div className="columns schedule">
 <article><h2>{job?'Edit follow-up':'Schedule a follow-up'}</h2><p>Workspace only · No Instagram message will be sent · {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
 <form key={job?.id||'new'} onSubmit={e=>{
 e.preventDefault();const form=new FormData(e.currentTarget);
 const contact=String(form.get('contact')),at=new Date(String(form.get('at'))).getTime(),body=String(form.get('body')).trim();
 if(!Number.isFinite(at)||at<=Date.now()||!body||!contact)return fail('Choose a contact, future time and message.');
 const item:Job={id:job?.id||crypto.randomUUID(),contact,at,body,status:'Scheduled'};
 fail('');void save({...data,jobs:[...jobs.filter(j=>j.id!==item.id),item]},'Follow-up scheduled');edit(undefined);e.currentTarget.reset();show('Scheduled')
 }}>
 <label>Contact<select required name="contact" defaultValue={job?.contact||''}><option value="">Select a contact</option>{data.people.filter(p=>p.stage!=='Closed'&&!data.threads?.find(t=>t.id===p.id)?.closed).map(p=><option key={p.id} value={p.id}>@{p.handle}</option>)}</select></label>
 <label>Local date and time<input type="datetime-local" required name="at" defaultValue={job?new Date(job.at-new Date(job.at).getTimezoneOffset()*60000).toISOString().slice(0,16):''}/></label>
 <label>Message<textarea name="body" required maxLength={1000} defaultValue={job?.body} placeholder="Hi {{username}}, would you like to book a time?"/></label>
 {error&&<p role="alert">{error}</p>}
 <button className="primary" disabled={!data.people.length}><CalendarClock/>{job?'Save changes':'Schedule'}</button>
 {job&&<button type="button" onClick={()=>edit(undefined)}>Discard edits</button>}</form>
 <p>Local jobs run while this workspace is open and catch up when reopened. Closed conversations are skipped.</p></article>
 <article><header><h2>Queue</h2><select aria-label="Job status" value={filter} onChange={e=>show(e.target.value)}>{['Scheduled','Completed','Cancelled'].map(x=><option key={x}>{x}</option>)}</select></header>
 {jobs.filter(j=>j.status===filter).map(j=><section key={j.id} className="job">
 <button onClick={()=>open(j.contact)}>@{data.people.find(p=>p.id===j.contact)?.handle}<ArrowRight/></button>
 <time>{stamp(j.at)}{j.at<=now&&filter==='Scheduled'?' · Due':''}</time><p>{j.body}</p>
 {filter==='Scheduled'&&<div className="actions"><button onClick={()=>edit(j)}>Reschedule</button>
 <button className="danger" onClick={()=>{edit(undefined);save({...data,jobs:jobs.map(x=>x.id===j.id?{...x,status:'Cancelled' as const,finished:Date.now()}:x)},'Cancelled')}}>Cancel</button></div>}</section>)}
 {!jobs.some(j=>j.status===filter)&&<p>No {filter.toLowerCase()} follow-ups.</p>}</article></div>
}
export function Center({data,now,save,open}:Props){
 const items=notices(data,now);
 const [unread,toggle]=useState(false);
 const shown=items.filter(n=>!unread||!n.read);
 const mark=(id:string)=>save({...data,seen:items.filter(n=>n.id===id?!n.read:n.read).map(n=>n.id)},'Notifications updated');
 return <article><header><div className="tabs">{['All','Unread'].map((s,i)=><button key={s} aria-pressed={Boolean(i)===unread} onClick={()=>toggle(Boolean(i))}>{s}</button>)}</div>
 <button disabled={!items.some(n=>!n.read)} onClick={()=>save({...data,seen:items.map(n=>n.id)},'All marked read')}><CheckCheck/>Mark all read</button></header>
 {shown.map(n=><div className="event notice" key={n.id}><div><button onClick={()=>open(n.contact)}>{!n.read&&<i/>}{n.title} · @{data.people.find(p=>p.id===n.contact)?.handle}</button><time>{stamp(n.time)}</time></div>
 <button onClick={()=>mark(n.id)}>{n.read?'Mark unread':'Mark read'}</button></div>)}
 {!shown.length&&<p>You’re caught up.</p>}</article>
}
