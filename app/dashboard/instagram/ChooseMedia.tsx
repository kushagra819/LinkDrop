'use client';
import {useState} from 'react';
import InstagramPreview from '../../studio/InstagramPreview';
import type {Rule} from '../../studio/model';

export default function ChooseMedia({rules,posts,selected,handle}:{handle:string;rules:Rule[];posts:{id:string;caption?:string;permalink?:string;timestamp?:string;media_product_type:string}[];selected?:string}){
 const [id,select]=useState(selected||rules[0]?.id);
 const rule=rules.find(r=>r.id===id)??rules[0];
 const [media,pick]=useState('');
 const reel=rule.trigger==='Reel comment';
 const options=posts.filter(p=>p.media_product_type===(reel?'REELS':'FEED'));
 const chosen=options.find(p=>p.id===media);
 return <>
 <label>Automation<select className="apple-input" name="rule" value={rule.id} onChange={e=>{select(e.target.value);pick("")}}>{rules.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 <label>Choose a {reel?'reel':'post'}<select key={rule.id} className="apple-input" name="media" value={media} onChange={e=>pick(e.target.value)} required><option disabled value="">Select from recent {reel?'reels':'posts'}</option>{options.map(p=><option key={p.id} value={p.id}>{p.timestamp?.slice(0,10)} · {p.caption?.slice(0,70)||p.id}</option>)}</select></label>
 {!options.length&&<p>No matching media in your last 20 uploads. Check the rule type or reconnect Instagram.</p>}
 {chosen?<div className="rounded-xl border p-4 break-words"><b>Only this {reel?'reel':'post'}</b><p>{chosen.caption?.slice(0,150)||chosen.id}</p>
 {chosen.permalink?.match(/^https:\/\/(www\.)?instagram\.com\//)&&<a className="underline" href={chosen.permalink} target="_blank" rel="noreferrer">View on Instagram ↗</a>}</div>:<p>Choose one upload. Other posts and reels will not trigger this rule.</p>}
 <p><b>Exact keywords</b> · {rule.keywords}</p>
 <InstagramPreview rule={rule} handle={handle}/>
 <label><input key={rule.id+":"+media} disabled={!chosen} required type="checkbox" name="publicConfirm"/> Reply once per matching account on this upload. Enabling replaces any current activation.</label>
 <button disabled={!chosen} className="btn-primary disabled:opacity-50" name="action" value="audience">Enable replies</button>
 </>
}
