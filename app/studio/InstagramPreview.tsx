import {Heart,ChevronLeft,Phone,Video} from 'lucide-react';
import type {Rule} from './model';
import './instagram-preview.css';

export default function InstagramPreview({rule,handle='your_account'}:{rule:Rule;handle?:string}){
 const personalize=(text:string)=>text.trim().replaceAll('{{username}}','maya');
 const keyword=rule.mode==='Any'?'Love this!':rule.keywords.split(',').find(word=>word.trim())?.trim();
 return <section className="igMock" aria-label="Instagram preview">
  <div className="igTitle">Comments <span>Preview</span></div>
  <div className="igRow"><i>M</i><div><strong>maya</strong> <small>now</small><div>{keyword||'Your keyword'}</div></div><Heart size={15}/></div>
  {rule.reply.trim()&&<div className="igRow igNested"><i>{handle[0]}</i><div><strong>{handle}</strong> <small>Author</small><div>{personalize(rule.reply)}</div></div><Heart size={15}/></div>}
  {!!rule.variants?.length&&<details><summary>Other public replies</summary>{rule.variants.map((v,i)=><p key={i}>{personalize(v)}</p>)}</details>}
  <div className="igRow igHeader"><ChevronLeft size={18}/><i>{handle[0]}</i><strong>{handle}</strong><Phone size={16}/><Video size={19}/></div>
  <div className="igTime">Direct message · Recipient view</div>
  <div className="igRow igDM"><i>{handle[0]}</i><div>{personalize(rule.message)||'Your message'}{rule.url.trim()&&<div className="igUrl">{rule.url.trim()}</div>}</div></div>
 </section>
}
