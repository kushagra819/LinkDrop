'use client';
import {useState} from 'react';
import InstagramPreview from '../../studio/InstagramPreview';
import type {Rule} from '../../studio/model';

export default function ChooseMedia({rules,posts,selected,handle,linked}:{linked:string[];handle:string;rules:Rule[];posts:{id:string;caption?:string;permalink?:string;timestamp?:string;media_product_type:string}[];selected?:string}){
 const [id,select]=useState(selected||rules[0]?.id);
 const rule=rules.find(r=>r.id===id)??rules[0];
 const [media,pick]=useState('');
 const reel=rule.trigger==='Reel comment';
 const options=posts.filter(p=>p.media_product_type===(reel?'REELS':'FEED'));
 const chosen=options.find(p=>p.id===media&&!linked.includes(p.id));
 return <>
 <label>Automation<select className="apple-input" name="rule" value={rule.id} onChange={e=>{select(e.target.value);pick("")}}>{rules.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 <label>Choose a {reel?'reel':'post'}<select key={rule.id} className="apple-input" name="media" value={media} onChange={e=>pick(e.target.value)} required><option disabled value="">Select from recent {reel?'reels':'posts'}</option>{options.map(p=><option key={p.id} value={p.id} disabled={linked.includes(p.id)}>{linked.includes(p.id)?"Already linked · ":""}{p.timestamp?.slice(0,10)} · {p.caption?.slice(0,70)||p.id}</option>)}</select></label>
 {options.length>0&&options.every(p=>linked.includes(p.id))&&<p>All recent uploads of this type are linked. Stop one above to change its rule.</p>}
 {!options.length&&<p>No matching media in your last 20 uploads. Check the rule type or reconnect Instagram.</p>}
 {chosen?<div className="rounded-xl border p-4 break-words"><b>Only this {reel?'reel':'post'}</b><p>{chosen.caption?.slice(0,150)||chosen.id}</p>
 {chosen.permalink?.match(/^https:\/\/(www\.)?instagram\.com\//)&&<a className="underline" href={chosen.permalink} target="_blank" rel="noreferrer">View on Instagram ↗</a>}</div>:<p>Choose one upload. Other uploads keep their own automations.</p>}
 <p><b>{rule.mode==='Any'?'Any comment':rule.mode+' keywords'}</b> {rule.mode!=='Any'&&rule.keywords}</p>
 {rule.exclude&&<p>Excluded · {rule.exclude}</p>}
 {(rule.starts||rule.ends)?<p>Delivery · {rule.starts?new Date(rule.starts).toISOString():'Immediately'} to {rule.ends?new Date(rule.ends).toISOString():'No end date'}</p>:null}
 {!!rule.steps?.length&&<details open><summary>After the customer replies · {rule.steps.length} steps</summary><ol>{rule.steps.map((step,i)=><li key={step.id}>{i+1}. {step.kind} · {step.value}</li>)}</ol></details>}
 <InstagramPreview rule={rule} handle={handle}/>
 <label><input key={rule.id+":"+media} disabled={!chosen} required type="checkbox" name="publicConfirm"/> Reply {rule.cooldown?'at most once every '+rule.cooldown+' minutes':'once'} per matching account on this upload. Other automations stay running.</label>
 <button disabled={!chosen} className="btn-primary disabled:opacity-50" name="action" value="audience">Enable replies</button>
 </>
}
