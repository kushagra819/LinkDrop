'use client';
import {LiveComposer} from './LiveComposer';
import {useState} from 'react';
import {ArrowRight,Send,Star,Trash2,Inbox as Tray} from 'lucide-react';
import {type Data,type Person,type Rule,type Action,interact,routeThread,score,templates,starter,threadFor,stages,parts} from './model';
import {stamp} from './Overview';

type Save=(next:Data,message:string,destination?:string,afterSave?:()=>void)=>Promise<void>;
export function Inbox({data,save,person,focus,workspace,messaging,writable=true}:{writable?:boolean;messaging?:boolean;workspace?:boolean;data:Data;save:Save;person:(p:Person)=>void;focus:string}){
 const [id,select]=useState(focus);
 const [filter,view]=useState('All');
 const [agent,chooseAgent]=useState('all');
 const [snippet,write]=useState({id:'',name:'',text:''});
 const snippets=data.snippets||[];
 const members=[{id:'owner',name:'Workspace owner'},...(data.control?.members||[]).filter(m=>m.role!=='Viewer')];
 const assigned=(id?:string)=>members.some(m=>m.id===id)?id||'':'';
 const [search,find]=useState('');
 const [mode,setMode]=useState<'in'|'out'|'note'>(workspace?'note':'in');
 const [drafts,setDrafts]=useState<Record<string,string>>({});
 const [error,fail]=useState('');
 const rows=data.people.map(p=>({p,t:threadFor(data,p.id)})).filter(({p,t})=>
 (agent==='all'||assigned(t.assignee)===agent)&&
 (filter==='All'||(filter==='Human takeover'&&t.manual)||(filter==='Unread'&&t.unread)||(filter==='Closed'&&t.closed)||(filter==='Open'&&!t.closed&&t.messages.length))&&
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
 <select aria-label="Conversation state" value={filter} onChange={e=>view(e.target.value)}>{['All','Open','Unread','Human takeover','Closed'].map(s=><option key={s}>{s}</option>)}</select>
 <select aria-label="Filter by assignee" value={agent} onChange={e=>chooseAgent(e.target.value)}><option value="all">All teammates</option><option value="">Unassigned</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>
 <small>{rows.filter(row=>row.t.unread).length} unread · {rows.length} contacts</small>
 {rows.map(row=><button key={row.p.id} aria-pressed={row.p.id===p?.id} onClick={()=>{select(row.p.id);fail('');setMode(workspace?'note':'in')}}>
 <span className="avatar">{row.p.name[0]}</span><span><b>{row.t.unread?'● ':''}{row.p.name}</b><small>{row.t.messages.at(-1)?.text||'Start a conversation'}</small></span></button>)}</div>
 {p&&t?<section className="thread">
 <header><button onClick={()=>person(p)}>@{p.handle} <span className="badge">{p.stage}</span></button>
 <div className="actions" inert={!writable}><button onClick={()=>act('read')}>{t.unread?'Mark read':'Mark unread'}</button>
 <button onClick={()=>act('close')}>{t.closed?'Reopen':pending?'Close & stop':'Close'}</button></div></header>
 <div className="routing">
 <label>Assigned to<select disabled={!writable} value={assigned(t.assignee)} onChange={e=>{select(p.id);void save(routeThread(data,p.id,{assign:e.target.value},Date.now()),'Assignment updated')}}>
 <option value="">Unassigned</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
 <button disabled={!writable} aria-pressed={!!t.manual} onClick={()=>{select(p.id);void save(routeThread(data,p.id,{manual:!t.manual},Date.now()),t.manual?'Automation resumed':'Human takeover enabled')}}>{t.manual?'Resume automation':'Take over'}</button>
 {t.manual&&<small>Automated replies are off for this contact. Review any follow-ups you scheduled separately.</small>}
 </div>
 <div className="history"  ref={node=>{if(node)node.scrollTop=node.scrollHeight}}>
 {!t.messages.length&&<p>No comments or notes yet.</p>}
 {t.messages.map((m,i)=><div key={i} className={'bubble '+m.side}><small>{m.instagram?'Instagram comment · '+m.instagram.status:m.side==='in'?'Customer':m.side==='note'?'Internal note':'Business'} · {stamp(m.time)}</small>{m.text}</div>)}</div>
 {pending&&<div className="waiting"><b>{pending.due?'Delay until '+stamp(pending.due):'Awaiting '+pending.steps[pending.index].kind.toLowerCase()+' reply'}</b>
 {pending.due&&<button onClick={()=>act('resume',true)}>Advance test clock <ArrowRight/></button>}
 <button onClick={()=>act('stop')}>Stop flow</button></div>}
 {error&&<p role="alert">{error}</p>}
 {writable&&<details className="replyLibrary"><summary>Saved replies · {snippets.length}</summary>
 <small>Shared with your workspace. Inserting a reply never sends it.</small>
 {snippets.map(s=><div key={s.id} className="actions"><button onClick={()=>write(s)}>{s.name} · Edit</button>
 <button onClick={()=>{if(confirm('Remove this saved reply?')){void save({...data,snippets:snippets.filter(x=>x.id!==s.id)},'Reply removed',undefined,()=>write({id:'',name:'',text:''}))}}}>Remove</button></div>)}
 <form onSubmit={e=>{e.preventDefault();if(!snippet.name.trim()||!snippet.text.trim())return;
 const item={id:snippet.id||crypto.randomUUID(),name:snippet.name.trim(),text:snippet.text.trim()};
 void save({...data,snippets:[item,...snippets.filter(x=>x.id!==item.id)]},'Saved replies updated',undefined,()=>write({id:'',name:'',text:''}))}}>
 <input required placeholder="Reply name" aria-label="Reply name" maxLength={60} value={snippet.name} onChange={e=>write({...snippet,name:e.target.value})}/>
 <textarea required placeholder="Use {{username}} for the Instagram handle" aria-label="Saved reply text" maxLength={1000} value={snippet.text} onChange={e=>write({...snippet,text:e.target.value})}/>
 {snippet.id&&<button type="button" onClick={()=>write({id:'',name:'',text:''})}>Cancel edit</button>}
 <button className="primary" disabled={!snippet.id&&snippets.length>=50}>{snippet.id?'Update reply':'Save reply'}</button></form>
 </details>}
 {messaging&&!t.closed&&/^ig-\d+-\d+$/.test(p.id)&&<LiveComposer key={p.id} contact={p.id} snippets={snippets} handle={p.handle} version={t.messages.length}/>}
 {!workspace&&mode==='out'&&snippets.length>0&&<select aria-label="Insert saved reply" value="" onChange={e=>{const s=snippets.find(x=>x.id===e.target.value);if(s)setDrafts({...drafts,[key]:s.text.replaceAll('{{username}}',()=>p.handle)})}}><option value="">Insert saved reply</option>{snippets.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
 {!t.closed&&writable&&<form onSubmit={e=>{e.preventDefault();act(mode)}}>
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
