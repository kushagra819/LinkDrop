'use client';
import {useState} from 'react';
import {ArrowDown,ArrowUp,GripVertical,Plus,Trash2,Undo2,Redo2,CornerDownRight} from 'lucide-react';
import {type Step,flowError,kinds,stages} from './model';

const defaults:Record<Step['kind'],string>={
 Message:'Thanks, {{username}}!',Ask:'How can we help?',Email:'What is your email address?',Phone:'What number can we reach you on?',
 Delay:'15',Stage:'Qualified',Tag:'Interested',Branch:'yes',Handoff:'Review this conversation.'
};
export function Flow({steps,change}:{steps:Step[];change:(s:Step[])=>void}){
 const [active,select]=useState(steps[0]?.id||'');
 const [past,back]=useState<Step[][]>([]);
 const [future,forward]=useState<Step[][]>([]);
 const [kind,pick]=useState<Step['kind']>('Message');
 const current=steps.find(n=>n.id===active)||steps[0];
 const index=steps.indexOf(current);
 function update(next:Step[]){
  back([...past.slice(-39),steps]);forward([]);change(next);
 }
 function add(k:Step['kind']){
  const id=crypto.randomUUID();
  update([...steps,{id,kind:k,value:defaults[k]}]);select(id);
 }
 function move(from:number,to:number){
  if(from<0||from>=steps.length||to<0||to>=steps.length||from===to)return;
  const next=steps.slice();
  const [item]=next.splice(from,1);next.splice(to,0,item);select(item.id);update(next);
 }
 const patch=(fields:Partial<Step>)=>update(steps.map(s=>s===current?{...s,...fields}:s));
 return <section className="flow">
 <div className="flowbar"><h2>Conversation flow</h2>
 <button type="button" aria-label="Undo" disabled={!past.length} onClick={()=>{forward([steps,...future]);change(past[past.length-1]);back(past.slice(0,-1))}}><Undo2/></button>
 <button type="button" aria-label="Redo" disabled={!future.length} onClick={()=>{back([...past,steps]);change(future[0]);forward(future.slice(1))}}><Redo2/></button></div>
 <div className="flowgrid"><div className="canvas">
 <b>Trigger → Opening reply</b>
 {steps.map((s,i)=><div key={s.id} className="nodeWrap" onDragOver={e=>e.preventDefault()} onDrop={e=>{
 e.preventDefault();const id=e.dataTransfer.getData('text/plain');
 if(kinds.includes(id as Step['kind']))add(id as Step['kind']);else move(steps.findIndex(x=>x.id===id),i)
 }}>
 <small>{steps[i-1]?.kind==='Branch'?'↓ Yes':'↓'}</small>
 <button type="button" className="node" aria-pressed={current===s} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',s.id)} onClick={()=>select(s.id)}>
 <GripVertical/><span><b>{i+1} · {s.kind}</b><small>{s.value}{s.kind==='Delay'?' min':''}</small>
 {s.kind==='Branch'&&<small>No → {s.otherwise?'Step '+(steps.findIndex(n=>n.id===s.otherwise)+1):'End'}</small>}</span></button></div>)}
 <small>↓ End</small></div>
 <div className="inspector">
 <p>Drag steps to reorder or use the arrows. Changes apply to new conversations.</p>
 <div className="flowbar"><select aria-label="Step type" value={kind} onChange={e=>pick(e.target.value as Step['kind'])}>{kinds.map(k=><option key={k}>{k}</option>)}</select>
 <button type="button" className="primary" disabled={steps.length>=30} onClick={()=>add(kind)}><Plus/>Add</button></div>
 {current&&<>
 <div className="flowbar"><b>{index+1} · {current.kind}</b>
 <button type="button" aria-label="Move up" disabled={!index} onClick={()=>move(index,index-1)}><ArrowUp/></button>
 <button type="button" aria-label="Move down" disabled={index===steps.length-1} onClick={()=>move(index,index+1)}><ArrowDown/></button>
 <button type="button" aria-label="Remove step" onClick={()=>update(steps.filter(s=>s!==current))}><Trash2/></button></div>
 {current.kind==='Stage'?<label>Set lead stage<select value={current.value} onChange={e=>patch({value:e.target.value})}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>:
 current.kind==='Delay'?<label>Minutes<input type="number" min="1" max="10080" value={current.value} onChange={e=>patch({value:e.target.value})}/></label>:
 <label>{current.kind==='Branch'?'Last answer contains':current.kind==='Tag'?'Tags to add':current.kind==='Handoff'?'Private note for operator':current.kind==='Message'?'Reply text':'Question to ask'}
 <textarea maxLength={1000} value={current.value} onChange={e=>patch({value:e.target.value})}/></label>}
 {current.kind==='Branch'&&<label>On no match<select value={current.otherwise||''} onChange={e=>patch({otherwise:e.target.value})}><option value="">End conversation</option>{steps.slice(index+1).map((n,i)=><option key={n.id} value={n.id}>Step {index+i+2} · {n.kind}</option>)}</select></label>}
 <p>{current.kind==='Delay'?'Resumes when due. Fast-forward in the local inbox to test.':current.kind==='Handoff'?'Stops automation and flags the thread for review.':'Use {{username}} or {{answer}} in messages.'}</p></>}
 {flowError(steps)&&<p role="alert">{flowError(steps)}</p>}
 <h3><CornerDownRight/>Testing</h3><p>For enabled Instagram messaging, steps start after the customer replies to your opening DM. Delays must fit within the reply window.</p>
 </div></div></section>
}
