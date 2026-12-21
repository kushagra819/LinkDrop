import InstagramPreview from './InstagramPreview';
import {useState} from 'react';
import {parts,urlOK,type Rule} from './model';

export function QuickReply({save,advanced}:{save:(rule:Rule)=>void;advanced:()=>void}){
 const [rule,set]=useState<Rule>({id:'',name:'',trigger:'Reel comment',mode:'Exact',keywords:'',exclude:'',reply:'',message:'',url:'',tag:'',gate:false,status:'Active'});
 const [error,fail]=useState('');
 const words=parts(rule.keywords);
 const message=[rule.message.trim(),rule.url.trim()].filter(Boolean).join('\n');
 return <form onChange={()=>fail('')} onSubmit={event=>{
  event.preventDefault();
  if(!words.length||!rule.message.trim())return fail('Enter a keyword and a message.');
  if(!urlOK(rule.url.trim()))return fail('Enter a link starting with https://');
  if(message.length>1000)return fail('Keep the message and link within 1,000 characters.');
  save({...rule,id:crypto.randomUUID(),keywords:words.join(', '),name:(words[0]+' · '+rule.trigger).slice(0,100),message:rule.message.trim(),url:rule.url.trim(),reply:rule.reply.trim()});
 }}>
 <label>When someone comments on<select value={rule.trigger} onChange={e=>set({...rule,trigger:e.target.value as Rule['trigger']})}><option value="Reel comment">A reel</option><option value="Post comment">A post</option></select></label>
 <label>Exact keywords<input required maxLength={180} placeholder="GUIDE, INFO" onChange={e=>set({...rule,keywords:e.target.value})}/></label>
 <small>Separate keywords with commas. The entire comment must match one keyword.</small>
 <label>Private message<textarea required maxLength={1000} placeholder="Here’s the guide you asked for!" onChange={e=>set({...rule,message:e.target.value})}/></label>
 <label>Link (optional)<input type="url" maxLength={180} placeholder="https://" onChange={e=>set({...rule,url:e.target.value})}/></label>
 <label>Public reply (optional)<input maxLength={180} placeholder="Check your DMs!" onChange={e=>set({...rule,reply:e.target.value})}/></label>
 {(words.length>0||message)&&<InstagramPreview rule={rule}/>}
 {error&&<p role="alert">{error}</p>}
 <small>Saving keeps replies off until the owner picks a post or reel and confirms.</small>
 <footer>{!rule.keywords&&!message&&!rule.reply&&<button type="button" onClick={advanced}>More templates</button>}<button className="primary">Save rule</button></footer>
 </form>
}
