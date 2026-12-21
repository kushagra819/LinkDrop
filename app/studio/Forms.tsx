'use client';
import {Flow} from './Flow';
import {DeliveryOptions} from './DeliveryOptions';
import {flowError,ruleError} from './model';
import {useState, useRef, useEffect, type ReactNode} from 'react';
import {ArrowRight,Check,X,Send,MessageCircle,Link2,LockKeyhole} from 'lucide-react';
import {type Profile,type Person,type Rule,stages,triggers,normalize,parts,evaluate,urlOK} from './model';

export function Dialog({title,close,children,wide=false}:{title:string;close:()=>void;children:ReactNode;wide?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=ref.current!;node.showModal();return ()=>node.close()},[]);
 return <dialog aria-label={title} ref={ref} className={wide?'wide':''} onCancel={close}>
  <header><h2>{title}</h2><button aria-label="Close" onClick={close}><X/></button></header>
  {children}
 </dialog>;
}
export function Setup({profile,finish,first,quick}:{quick?:boolean;profile:Profile;finish:(p:Profile)=>void;first:boolean}){
 const [step,setStep]=useState(1);
 const [p,set]=useState({...profile,name:first?'':profile.name,handle:first?'':profile.handle});
 return <form onSubmit={e=>{e.preventDefault();if(!p.name.trim())return; if(step===1&&!quick)setStep(2);else finish({...p,name:p.name.trim(),handle:normalize(p.handle)})}}>
 {!quick&&<small>STEP {step} OF 2</small>}
 {step===1?<><h2>Tell us about your business</h2>
 <label>Business name<input required pattern={".*\\S.*"} maxLength={80} placeholder="Studio Olive" value={p.name} onChange={e=>set({...p,name:e.target.value})}/></label>
 {!quick&&<><label>Instagram username · Optional<input value={p.handle} pattern="@?[a-zA-Z0-9._]{1,30}" placeholder="@studio.olive" onChange={e=>set({...p,handle:e.target.value})}/></label>
 <label>Industry<select value={p.industry} onChange={e=>set({...p,industry:e.target.value})}>{['Beauty & wellness','Retail','Education','Creator','Professional services','Other'].map(s=><option key={s}>{s}</option>)}</select></label>
 <p>Manage your Instagram connection separately.</p></>}</>:<>
 <h2>What’s your main goal?</h2>
 {['Book appointments','Collect leads','Share prices','Answer story replies'].map(goal=><button type="button" key={goal} className={'choice '+(p.goal===goal?'chosen':'')} onClick={()=>set({...p,goal})}>{goal}{p.goal===goal&&<Check/>}</button>)}
 {first&&<p>Start with a matching draft and an empty CRM. Any sample records and edits will be cleared.</p>}</>}
 <footer>{step===2&&<button type="button" onClick={()=>setStep(1)}>Back</button>}<button className="primary">{quick?'Create workspace':step===1?'Continue':first?'Create workspace':'Save changes'}<ArrowRight/></button></footer>
 </form>
}
export function Contact({person,people,save,remove,history}:{person:Person;people:Person[];save:(p:Person)=>void;remove:()=>void;history:ReactNode}){
 const [error,setError]=useState('');
 return <form onSubmit={e=>{
  e.preventDefault();
  const fields=new FormData(e.currentTarget);
  const next={...person,...Object.fromEntries(fields),updated:Date.now(),id:person.id||crypto.randomUUID()};
  next.name=next.name.trim();next.handle=normalize(next.handle);
  if(!next.name)return setError('Enter a name.');
  if(people.some(p=>p.id!==next.id&&normalize(p.handle)===next.handle))return setError('This username is already in your contacts.');
  next.tags=parts(next.tags).join(', ');save(next);
 }}>
 <div className="pair">
 <label>Name<input name="name" maxLength={80} required defaultValue={person.name}/></label>
 <label>Instagram username<input name="handle" required pattern="@?[a-zA-Z0-9._]{1,30}" defaultValue={person.handle}/></label>
 <label>Email<input name="email" type="email" maxLength={254} defaultValue={person.email}/></label>
 <label>Phone<input name="phone" type="tel" maxLength={32} defaultValue={person.phone}/></label>
 <label>Stage<select name="stage" defaultValue={person.stage}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Next follow-up<input type="date" name="due" defaultValue={person.due}/></label>
 </div>
 <label>Tags<input name="tags" maxLength={250} placeholder="Consultation, VIP" defaultValue={person.tags}/></label>
 <label>Notes<textarea name="notes" maxLength={2000} defaultValue={person.notes}/></label>
 {history}
 {error&&<p role="alert">{error}</p>}
 <footer>{person.id&&<button type="button" className="danger" onClick={remove}>Delete contact</button>}<button className="primary">Save contact</button></footer>
 </form>
}
export function Builder({rule,save,test}:{rule:Rule;save:(r:Rule)=>void;test?:(username:string,text:string,follows:boolean,click:boolean)=>void}){
 const [r,set]=useState(rule);
 const [text,input]=useState(parts(rule.keywords)[0]||'Hi there');
 const [user,who]=useState('maya.rao');
 const [follows,follow]=useState(false);
 const [click,clicked]=useState(false);
 const [err,error]=useState('');
 const result=evaluate(r,text,follows);
 const replace=(s:string)=>s.replaceAll('{{username}}',normalize(user));
 const comment=r.trigger.endsWith('comment');
 const change=(key:keyof Rule,value:string|boolean)=>set({...r,[key]:value});
 const field=(key:keyof Rule,label:string,area=false)=>{
  const attrs={value:String(r[key]),maxLength:area?1000:180,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>change(key,e.target.value)};
  return <label>{label}{area?<textarea {...attrs}/>:<input {...attrs}/>}</label>
 };
 return <form onSubmit={e=>{
  e.preventDefault();
  if(test)return test(user,text,follows,click);
  if(ruleError(r))return error(ruleError(r));
  if(flowError(r.steps||[]))return error(flowError(r.steps||[]));
  if(!r.name.trim()||!r.message.trim()||(r.mode!=='Any'&&!parts(r.keywords).length))return error('Enter a name, trigger keywords and private message.');
  if(!urlOK(r.url))return error('Use a valid HTTPS destination without embedded credentials.');
  save({...r,id:r.id||crypto.randomUUID(),name:r.name.trim()});
 }}>
 <div className={test?'':'editor'}>
 {!test&&<div>
 <button type="button" className="choice" onClick={e=>e.currentTarget.form?.querySelector('.flow')?.scrollIntoView({block:'center'})}>Edit conversation flow · {r.steps?.length||0} steps <ArrowRight/></button>
 {field('name','Automation name')}
 <h3><MessageCircle/> 01 &nbsp; Trigger</h3>
 <div className="pair">
 <label>Event<select value={r.trigger} onChange={e=>change('trigger',e.target.value)}>{triggers.map(t=><option key={t}>{t}</option>)}</select></label>
 <label>Match<select value={r.mode} onChange={e=>set({...r,mode:e.target.value as Rule['mode'],broad:false})}>{['Contains','Exact','Any'].map(t=><option key={t}>{t}</option>)}</select></label>
 </div>
 {r.mode!=='Any'&&field('keywords','Keywords · Separate with commas')}
 {field('exclude','Exclude words · Optional')}
 <h3><Send/> 02 &nbsp; Response</h3>
 {comment&&field('reply','Public reply · Optional')}
 {comment&&<DeliveryOptions rule={r} set={set}/>}
 <label className="check"><input type="checkbox" checked={r.gate} onChange={e=>change('gate',e.target.checked)}/>Require a follow before delivery</label>
 {field('message','Private message · Use {{username}} for the handle',true)}
 {field('url','Destination URL · Optional')}
 {field('tag','CRM tags on match')}
 <label>Status<select value={r.status} onChange={e=>change('status',e.target.value)}>{['Draft','Active','Paused'].map(s=><option key={s}>{s}</option>)}</select></label>
 </div>}
 <div className="preview">
 <small>{test?r.trigger:'LIVE PREVIEW'}</small>
 <label>Test username<input required={!!test} pattern={test?'@?[a-zA-Z0-9._]{1,30}':undefined} value={user} onChange={e=>who(e.target.value)}/></label>
 <label>Incoming {comment?'comment':'message'}<input required={!!test} maxLength={500} value={text} onChange={e=>input(e.target.value)}/></label>
 {r.gate&&<label className="check"><input type="checkbox" checked={follows} onChange={e=>follow(e.target.checked)}/>Simulate verified follow</label>}
 <section aria-live="polite">
 <div className="incoming">{text||'…'}</div>
 {comment&&r.variants?.map((v,i)=><p key={i}>Alternative {i+1} · {replace(v)}</p>)}
 {result==='Skipped'?<p>No keyword match or an excluded word. No reply or contact will be created.</p>:<>
 {comment&&r.reply&&<><small>Public reply</small><div className="outgoing">{replace(r.reply)}</div></>}
 <small>Private message</small>
 {result==='Waiting'?<div className="outgoing"><LockKeyhole/> Follow us to receive the link.</div>:<><div className="outgoing">{replace(r.message)||'…'}{r.url&&<div><Link2/> {r.url}</div>}</div>
 {test&&r.url&&<label className="check"><input type="checkbox" checked={click} onChange={e=>clicked(e.target.checked)}/>Simulate link click</label>}</>}
 </>}
 </section>
 <p>{test?'Recording a test adds the username to your contacts.':'Preview only. Enable eligible comment rules in Instagram settings.'} No Instagram messages are sent.</p>
 </div>
 </div>
 {!test&&<Flow steps={r.steps||[]} change={steps=>set({...r,steps})}/>}
 {test&&!!r.steps?.length&&<p>Continue the {r.steps.length}-step flow in Inbox after recording a match.</p>}
 {err&&<p role="alert">{err}</p>}
 <footer><button className="primary">{test?'Record test':'Save automation'}<Check/></button></footer>
 </form>
}
