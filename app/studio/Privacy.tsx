import {useState} from 'react';
import type {Data} from './model';

export function Privacy({data,local,busy,erase}:{data:Data;local:boolean;busy:boolean;erase:()=>void}){
 const [open,toggle]=useState(false),[confirmation,type]=useState(''),[error,fail]=useState('');
 function download(){
  try{
   const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),workspace:data})],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download='linkdrop-workspace.json';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch{fail('Export unavailable. Check browser download permissions.')}
 }
 return <><h3>Privacy and data</h3>
 <p>The JSON export includes contacts, conversations, automation history and team details. Store this unencrypted file privately.</p>
 <button onClick={download} disabled={busy}>Export workspace</button>
 <button className="danger" disabled={busy} onClick={()=>{toggle(!open);type('')}}>{open?'Cancel':'Erase workspace data'}</button>
 {open&&<div><p>{local?'Removes saved Studio data from this browser. The sample workspace will appear again.':'Clears the business profile, contacts, messages, automations and history and removes team access. Your login, workspace ID, plan, audit records, billing drafts and prior backups remain.'} Downloaded files are unaffected. This cannot be undone.</p>
 <label>Type ERASE to confirm<input autoComplete="off" value={confirmation} onChange={e=>type(e.target.value)}/></label>
 <button className="danger" disabled={busy||confirmation!=='ERASE'} onClick={()=>{type('');toggle(false);erase()}}>Confirm erasure</button></div>}
 {error&&<p role="alert">{error}</p>}</>
}
