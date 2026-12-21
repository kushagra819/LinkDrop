'use client';
import {useState} from 'react';
import {ArrowRight,Send,Star,Trash2,Inbox as Tray} from 'lucide-react';
import {type Data,type Person,type Rule,type Action,interact,score,templates,starter,threadFor,stages,parts} from './model';
import {stamp} from './Overview';

type Save=(next:Data,message:string)=>Promise<void>;
export function Inbox({data,save,person,focus,workspace}:{workspace?:boolean;data:Data;save:Save;person:(p:Person)=>void;focus:string}){
 const [id,select]=useState(focus);
 const [filter,view]=useState('All');
 const [search,find]=useState('');
 const [mode,setMode]=useState<'in'|'out'|'note'>(workspace?'note':'in');
 const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [error,fail]=useState('');
 const rows=data.people.map(p=>({p,t:threadFor(data,p.id)})).filter(({p,t})=>
 (filter==='All'||(filter==='Unread'&&t.unread)||(filter==='Closed'&&t.closed)||(filter==='Open'&&!t.closed&&t.messages.length))&&
 [p.name,p.handle,...t.messages.map(m=>m.text)].join(' ').toLowerCase().includes(search.toLowerCase())
 ).sort((a,b)=>(b.t.messages.at(-1)?.time||0)-(a.t.messages.at(-1)?.time||0));
 const current=rows.find(row=>row.p.id===id)||rows[0];
 const key=current?.p.id+'-'+mode;
 const text=drafts[key]||'';
 function act(action:Action,skip=false){
  if(!current)return;
  try{
   const due=current.t.pending?.due||0;
   const time=Math.max(new Date().getTime(),current.t.messages.at(-1)?.time||0,skip?due:0);
   const next=interact(data,current.p.id,action,text,time);
   fail('');select(current.p.id);
   void save(next,action==='resume'?'Flow advanced':'Conversation updated');
   if(['in','out','note'].includes(action))setDrafts({...drafts,[key]:''});
  }catch(e){fail((e as Error).message)}
 }
 const t=current?.t;
 const p=current?.p;
 const pending=t?.pending;
 return <article className="desk">
 <div className="rail"><input aria-label="Search inbox" placeholder="Find people or messages" value={search} onChange={e=>find(e.target.value)}/>
 <select aria-label="Conversation state" value={filter} onChange={e=>view(e.target.value)}>{['All','Open','Unread','Closed'].map(s=><option key={s}>{s}</option>)}</select>
 {rows.map(row=><button key={row.p.id} aria-pressed={row.p.id===p?.id} onClick={()=>{select(row.p.id);fail('');setMode(workspace?'note':'in')}}>
 <span className="avatar">{row.p.name[0]}</span><span><b>{row.t.unread?'● ':''}{row.p.name}</b><small>{row.t.messages.at(-1)?.text||'Start a conversation'}</small></span></button>)}</div>
 {p&&t?<section className="thread">
 <header><button onClick={()=>person(p)}>@{p.handle} <span className="badge">{p.stage}</span></button>
 <div className="actions"><button onClick={()=>act('read')}>{t.unread?'Mark read':'Mark unread'}</button>
 <button onClick={()=>act('close')}>{t.closed?'Reopen':pending?'Close & stop':'Close'}</button></div></header>
 <div className="history" ref={node=>{if(node)node.scrollTop=node.scrollHeight}}>
 {!t.messages.length&&<p>No comments or notes yet.</p>}
 {t.messages.map((m,i)=><div key={i} className={'bubble '+m.side}><small>{m.instagram?'Instagram comment · '+m.instagram.status:m.side==='in'?'Customer':m.side==='note'?'Internal note':'Business'} · {stamp(m.time)}</small>{m.text}</div>)}</div>
 {pending&&<div className="waiting"><b>{pending.due?'Delay until '+stamp(pending.due):'Awaiting '+pending.steps[pending.index].kind.toLowerCase()+' reply'}</b>
 {pending.due&&<button onClick={()=>act('resume',true)}>Advance test clock <ArrowRight/></button>}
 <button onClick={()=>act('stop')}>Stop flow</button></div>}
 {error&&<p role="alert">{error}</p>}
 {!t.closed&&<form onSubmit={e=>{e.preventDefault();act(mode)}}>
 {workspace?<small>Internal note · Only your team can see this</small>:<select aria-label="Message role" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>
 <option value="in">Simulate customer reply</option><option value="out">Reply as business{pending?' · stops flow':''}</option><option value="note">Internal note</option></select>}
 <textarea required maxLength={1000} aria-label="Message" placeholder={workspace?"Add a note for your team…":"Write a local message…"} value={text} onChange={e=>setDrafts({...drafts,[key]:e.target.value})}/>
 <button className="primary"><Send/>{workspace?"Save note":"Add to conversation"}</button></form>}
 </section>:<div className="choices"><Tray/><h2>No matching conversations</h2><p>Add a contact or wait for a matching comment.</p></div>}
 </article>
}
export function Library({data,save,edit}:{data:Data;save:Save;edit:(r:Rule)=>void}){
 const [q,find]=useState('');
 const items=[...templates.map(starter),...(data.library||[])].filter(r=>(r.name+' '+r.trigger).toLowerCase().includes(q.toLowerCase()));
 return <><input type="search" aria-label="Search templates" placeholder="Search by name or trigger" value={q} onChange={e=>find(e.target.value)}/>
 <div className="library">{items.map(r=><article key={r.id||r.name}><header><span className="badge">{r.id?'Saved':'Starter'}</span><small>{r.trigger}</small></header>
 <h2>{r.name}</h2><p>{r.message}</p><div className="chips">{r.steps?.map(s=><span className="badge" key={s.id}>{s.kind}</span>)}</div>
 <footer><button className="primary" onClick={()=>edit({...r,id:'',status:'Draft'})}>Use template <ArrowRight/></button>
 {r.id&&<button aria-label={'Remove '+r.name} onClick={()=>{if(confirm('Remove saved template?'))save({...data,library:data.library?.filter(x=>x.id!==r.id)},'Template removed')}}><Trash2/></button>}</footer></article>)}</div>
 {!items.length&&<p>No matching templates.</p>}</>
}
export function Pipeline({people,data,save,person,chat}:{people:Person[];data:Data;save:Save;person:(p:Person)=>void;chat:(id:string)=>void}){
 function move(id:string,stage:Person['stage']){
  save({...data,people:data.people.map(p=>p.id===id?{...p,stage,updated:Date.now()}:p)},'Stage updated');
 }
 return <><p>Drag a lead between stages or use its stage menu. Scores use contact details, stage and test clicks.</p>
 <div className="pipeline">{stages.map(stage=>{
 const group=people.filter(p=>p.stage===stage);
 return <section key={stage} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain');if(people.some(x=>x.id===id))move(id,stage)}}>
 <h3>{stage} · {group.length}</h3>
 {group.map(p=><div className="lead" key={p.id} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',p.id)}>
 <button onClick={()=>person(p)}>{p.name}</button><small>@{p.handle}</small>
 <div className="chips">{parts(p.tags).map(tag=><small key={tag}>{tag}</small>)}</div>
 <small>{p.due&&'Due '+p.due}</small>
 <select aria-label={'Stage for '+p.name} value={p.stage} onChange={e=>move(p.id,e.target.value as Person['stage'])}>{stages.map(s=><option key={s}>{s}</option>)}</select>
 <footer><span title="Lead score"><Star/>{score(p,data)}</span><button onClick={()=>chat(p.id)}>Inbox</button></footer></div>)}</section>
 })}</div></>
}
