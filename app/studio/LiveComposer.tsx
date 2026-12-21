'use client';
import {useEffect,useState,useRef} from 'react';
import {useRouter} from 'next/navigation';

type Status={archive?:boolean;until?:number;flow?:boolean;jobs?:{at:number;text:string;id:string}[]};
export function LiveComposer({contact,version,snippets=[],handle=''}:{contact:string;version:number;snippets?:{id:string;name:string;text:string}[];handle?:string}){
 const url='/api/instagram/messages?contact='+encodeURIComponent(contact);
 const router=useRouter();
 const [status,set]=useState<Status>();
 const [text,edit]=useState('');
 const [time,pick]=useState('');
 const [notice,tell]=useState('');
 const [busy,wait]=useState(false);
 const id=useRef('');
 const [history,show]=useState<{seq:number;message:{text:string;side:string;time:number}}[]>([]);
 const [cursor,move]=useState<number|null>(0);
 async function older(){
  if(busy||cursor===null)return;
  wait(true);
  try{
   const res=await fetch(url+'&before='+cursor,{cache:'no-store'});
   if(!res.ok)throw Error();
   const page=await res.json();
   show([...history,...page.items]);move(page.next);
   if(!page.items.length)tell('No older messages.');
  }catch{tell('Could not load earlier messages.')}
  finally{wait(false)}
 }
 useEffect(()=>{
  const controller=new AbortController();
  async function read(){
   try{
    const res=await fetch(url,{cache:'no-store',signal:controller.signal});
    if(!res.ok)throw Error();
    const data=await res.json();
    if(!controller.signal.aborted)set(data);
   }catch{if(!controller.signal.aborted)set({})}
  }
  if(!busy)void read();
  return ()=>controller.abort();
 },[url,busy,version]);
 async function submit(action:string,job?:string){
  if(busy)return;
  const when=time?new Date(time).getTime():0;
  if(action==='submit'&&time&&(!when||when<=Date.now()||when>=(status?.until||0)))return tell('Choose a future time inside the reply window.');
  wait(true);
  try{
   if(!id.current)id.current=crypto.randomUUID();
   const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:job||id.current,text,when})});
   if(!res.ok||!(await res.json()).ok)throw Error();
   tell(action==='submit'?(time?'Follow-up scheduled.':'Request processed. Check the conversation for delivery status.'):'Updated.');
   if(action==='submit'){edit('');pick('');id.current=''}
   router.refresh();
  }catch{tell('Unable to confirm. Check Instagram and refresh before retrying.')}
  finally{wait(false)}
 }
 return <fieldset disabled={busy} style={{minWidth:0,padding:12}}>
 <legend>Instagram DM</legend>
 {status?.archive&&<details><summary>Earlier DMs and notes</summary>
 <div style={{maxHeight:220,overflow:'auto'}}>{history.map(({seq,message:m})=><p key={seq}><small>{m.side==='note'?'Internal note':m.side==='in'?'Customer':'Business'} · {new Date(m.time).toLocaleString()}</small> {m.text}</p>)}</div>
 {cursor!==null&&<button type="button" onClick={older}>Load older messages</button>}</details>}
 {status?.flow&&<button type="button" onClick={()=>submit('stop')}>Stop automated replies</button>}
 {status?.jobs?.map(j=><p key={j.id}>{new Date(j.at).toLocaleString()} · {j.text} <button type="button" onClick={()=>submit('cancel',j.id)}>Cancel</button></p>)}
 {status?.until?<form onSubmit={e=>{e.preventDefault();void submit('submit')}}>
 <small>Reply before {new Date(status.until).toLocaleString()}. Sending now stops the current flow.</small>
 {snippets.length>0&&<select aria-label="Insert saved reply" value="" onChange={e=>{
  const s=snippets.find(item=>item.id===e.target.value);
  if(!s)return;
  const next=s.text.replaceAll('{{username}}',()=>handle);
  if(next.length>1000)return tell('Personalized reply is too long.');
  if(text&&!confirm('Replace your draft with this reply?'))return;
  edit(next);id.current='';
 }}><option value="">Insert saved reply</option>{snippets.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
 <textarea required aria-label="Instagram reply"  placeholder="Write an Instagram DM" maxLength={1000} value={text} onChange={e=>{edit(e.target.value);id.current=''}}/>
 <label>Schedule (optional, local time)<input type="datetime-local" value={time} onChange={e=>{pick(e.target.value);id.current=''}}/></label>
 <button className="primary" disabled={!text.trim()}>{time?'Schedule DM':'Send DM now'}</button></form>:<small>{status?'Replies unavailable. Check the connection and whether this person sent a DM in the last 24 hours.':'Checking reply window…'}</small>}
 <div role="status">{notice}</div></fieldset>
}
