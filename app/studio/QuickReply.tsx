import InstagramPreview from './InstagramPreview';
import {useState} from 'react';
import {DeliveryOptions} from './DeliveryOptions';
import {commentReady,ruleError,parts,urlOK,type Rule} from './model';

export function QuickReply({save,advanced,proceed}:{proceed?:boolean;save:(rule:Rule)=>void;advanced:()=>void}){
 const [rule,set]=useState<Rule>({id:'',name:'',trigger:'Reel comment',mode:'Exact',keywords:'',exclude:'',reply:'',message:'',url:'',tag:'',gate:false,status:'Active'});
 const [error,fail]=useState('');
 const words=parts(rule.keywords);
 const message=[rule.message.trim(),rule.url.trim()].filter(Boolean).join('\n');
 return <form onChange={()=>fail('')} onSubmit={event=>{
  event.preventDefault();
  if(ruleError(rule))return fail(ruleError(rule));
  if(rule.mode!=='Exact'&&!rule.broad)return fail('Confirm the broader comment match before saving.');
  if(!commentReady(rule)||!rule.message.trim())return fail('Enter a keyword and a message.');
  if(!urlOK(rule.url.trim()))return fail('Enter a link starting with https://');
  if(message.length>1000)return fail('Keep the message and link within 1,000 characters.');
  save({...rule,id:crypto.randomUUID(),keywords:words.join(', '),name:((rule.mode==='Any'?'Any comment':words[0])+' · '+rule.trigger).slice(0,100),message:rule.message.trim(),url:rule.url.trim(),reply:rule.reply.trim()});
 }}>
 <label>When someone comments on<select value={rule.trigger} onChange={e=>set({...rule,trigger:e.target.value as Rule['trigger']})}><option value="Reel comment">A reel</option><option value="Post comment">A post</option></select></label>
 <label>Match<select value={rule.mode} onChange={e=>set({...rule,mode:e.target.value as Rule['mode'],broad:false})}><option value="Exact">Exact keyword</option><option value="Contains">Contains a keyword</option><option value="Any">Any comment</option></select></label>
 {rule.mode!=='Any'&&<label>Keywords<input value={rule.keywords} required maxLength={180} placeholder="GUIDE, INFO" onChange={e=>set({...rule,keywords:e.target.value})}/></label>}
 {rule.mode!=='Any'&&<small>Separate keywords with commas. {rule.mode==='Exact'?'The entire comment must match.':'Matches anywhere, including inside words.'}</small>}
 <label>Exclude words or phrases (optional)<input maxLength={180} placeholder="cancel, no thanks" onChange={e=>set({...rule,exclude:e.target.value})}/></label>
 <label>Private message<textarea required maxLength={1000} placeholder="Here’s the guide you asked for!" onChange={e=>set({...rule,message:e.target.value})}/></label>
 <label>Link (optional)<input type="url" maxLength={180} placeholder="https://" onChange={e=>set({...rule,url:e.target.value})}/></label>
 <label>Public reply (optional)<input maxLength={180} placeholder="Check your DMs!" onChange={e=>set({...rule,reply:e.target.value})}/></label>
 <DeliveryOptions rule={rule} set={set}/>
 {(words.length>0||message)&&<InstagramPreview rule={rule}/>}
 {error&&<p role="alert">{error}</p>}
 <small>Saving keeps replies off until the owner picks a post or reel and confirms.</small>
 <footer>{!rule.keywords&&!message&&!rule.reply&&<button type="button" onClick={advanced}>More templates</button>}<button className="primary">{proceed?'Save & choose upload':'Save rule'}</button></footer>
 </form>
}
