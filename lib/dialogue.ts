import {advance,blankPerson,threadFor,type Data,type Thread,type Rule} from '../app/studio/model';

export const windowMs=86400000;
type Flow={key:string;media:string;start:string;after:number;pending?:Thread['pending'];due?:number};
export type Job={id:string;at:number;text:string;source?:Flow;attempts?:number;claimed?:number};
export type Session={last?:number;seen:string[];jobs:Job[];flow?:Flow;blocked?:boolean};
export type Sessions=Record<string,Session>;
export type Incoming={sender?:{id:string};recipient?:{id:string};timestamp:number;message?:{mid:string;text?:string;is_echo?:boolean;is_deleted?:boolean;is_self?:boolean}};
export function incoming(event:Incoming,account:string,now:number){
 const {message:m,timestamp:at}=event;
 const id=event.sender?.id;
 if(!id||!/^\d+$/.test(id)||id===account||event.recipient?.id!==account||!m||m.is_echo||m.is_deleted||m.is_self||
 typeof m.mid!=='string'||!m.mid||m.mid.length>512||typeof m.text!=='string'||!m.text.trim()||!Number.isSafeInteger(at)||at>now+60000)return;
 return {id,mid:m.mid,text:m.text.trim().slice(0,1000),at:Math.min(now,at)};
}
export function eligible(session:Session,at:number){
 return !session.blocked&&!!session.last&&at>=session.last&&at<session.last+windowMs;
}
export function enqueue(session:Session,job:Job){
 if(!eligible(session,job.at)||!Number.isSafeInteger(job.at)||!job.text.trim()||job.text.length>1000||session.jobs.length>=50)throw Error('Unavailable time or message');
 if(!session.jobs.some(j=>j.id===job.id))session.jobs.push(job);
 session.jobs.sort((a,b)=>a.at-b.at);
}
export function stopFlow(session:Session){
 delete session.flow;
 session.jobs=session.jobs.filter(j=>!j.source||j.claimed);
}
export function receive(data:Data,key:string,session:Session,event:NonNullable<ReturnType<typeof incoming>>){
 if(session.seen.includes(event.mid))return false;
 session.seen=[event.mid,...session.seen].slice(0,100);
 const person=data.people.find(p=>p.id===key);
 if(!person)data.people.unshift({...blankPerson(),name:'instagram_'+event.id,handle:'instagram_'+event.id,id:key,updated:event.at,tags:'Instagram'});
 const thread=threadFor(data,key);
 if(!data.threads?.includes(thread))(data.threads??=[]).unshift(thread);
 thread.messages.push({side:'in',text:event.text,time:event.at});
 thread.unread=true;
 if(event.at<(session.last||0)&&!/^(stop|unsubscribe|cancel)$/i.test(event.text))return false;
 session.last=Math.max(session.last||0,event.at);
 if(/^(stop|unsubscribe|cancel)$/i.test(event.text)){
  session.blocked=true;session.jobs=[];delete session.flow;return false;
 }
 if(/^start$/i.test(event.text))session.blocked=false;
 return !session.blocked&&!thread.closed&&person?.stage!=='Closed';
}
export function progress(data:Data,key:string,session:Session,rule:Rule,now:number,answer?:string){
 const f=session.flow;
 if(!f||!eligible(session,now)||!rule.steps?.length)return;
 const p=data.people.find(x=>x.id===key);
 const t=threadFor(data,key);
 if(!p||t.closed||p.stage==='Closed'){stopFlow(session);return}
 const run=f.pending||{index:0,rule:rule.id,answer:answer||'',steps:rule.steps};
 if(f.pending){
  const node=run.steps[run.index];
  if(run.due){if(answer!==undefined||now<run.due)return;delete run.due}
  else{
   if(!answer)return;
   if(node.kind==='Email'){if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answer))return;p.email=answer}
   if(node.kind==='Phone'){if(!/^\+?[0-9 ()-]{7,24}$/.test(answer)||answer.replace(/\D/g,'').length<7)return;p.phone=answer}
   run.answer=answer;
  }
  run.index++;
 }
 const work:Thread={id:key,messages:[],unread:false,closed:false,pending:run};
 advance(work,p,now);
 const outgoing=work.messages.filter(m=>m.side!=='note');
 if(outgoing.some(m=>m.text.length>1000||!m.text.trim())||session.jobs.length+outgoing.length>50){
  stopFlow(session);
  t.messages.push({side:'note',time:now,text:'Flow stopped. Check expanded message length and queue capacity.'});
  t.unread=true;
  return;
 }
 const source={key:f.key,media:f.media,start:f.start,after:f.after};
 for(const [i,m] of work.messages.entries()){
  if(m.side==='note'){t.messages.push(m);t.unread=true}
  else enqueue(session,{id:[key,f.after,run.index,i].join(':'),at:now,text:m.text,source});
 }
 if(work.pending){f.pending=work.pending;f.due=work.pending.due}
 else delete session.flow;
}
