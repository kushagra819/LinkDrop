import 'server-only';
import {admin,env,graph,GraphFailure,grants,audienceRule,type Grant} from './pilot';
import {decrypt} from './crypto';
import {WORKSPACE_BYTES,valid,threadFor,inSchedule,type Data} from '../app/studio/model';
import {incoming,receive,progress,eligible,enqueue,stopFlow,type Sessions,type Incoming,type Job} from './dialogue';

type Row=Grant&{delivery_paused?:boolean;instagram_id:string;owner_id:string;messaging:Sessions;message_version:number;expires_at:string;ciphertext:string};
type Context={row:Row;data:Data;state:Sessions;now:number};
export function compactHistory(data:Data){
 const archive:{contact:string;message:ReturnType<typeof threadFor>['messages'][number]}[]=[];
 for(const thread of data.threads||[]){
  if(!/^ig-\d+-\d+$/.test(thread.id)||thread.messages.length<=40)continue;
  let remaining=thread.messages.filter(m=>!m.instagram).length;
  if(remaining<=40)continue;
  thread.messages=thread.messages.filter(message=>{
   if(message.instagram||remaining<=20)return true;
   archive.push({contact:thread.id,message});
   remaining--;return false;
  });
 }
 return archive;
}
export async function changeState<T>(owner:string,account:string,fn:(ctx:Context)=>T){
 const db=admin();
 for(let i=0;i<4;i++){
  const [link,w]=await Promise.all([
   db.from('instagram_connections').select('*').eq('owner_id',owner).eq('instagram_id',account).maybeSingle(),
   db.from('workspaces').select('studio,revision').eq('owner_id',owner).maybeSingle()
  ]);
  const row:Row=link.data,data=w.data?.studio;
  if(!w.data||!row||!row.messaging||!valid(data)||data.sample)throw Error('Workspace unavailable');
  const result=fn({row,data,state:row.messaging,now:Date.now()});
  if(result===undefined)return;
  const archive=env.INSTAGRAM_OUTBOX==='true'?compactHistory(data):[];
  if(!valid(data)||Buffer.byteLength(JSON.stringify(data))>WORKSPACE_BYTES)throw Error('Invalid workspace');
  const times=Object.values(row.messaging).flatMap(s=>[s.jobs[0]?.claimed?s.jobs[0].claimed+120000:s.jobs[0]?.at??Infinity,s.jobs.some(j=>j.source)?Infinity:s.flow?.due||Infinity]);
  const due=times.reduce((a,b)=>Math.min(a,b),Infinity);
  const saved=await db.rpc(archive.length?'commit_instagram_history':'commit_instagram_state',{...(archive.length?{p_archive:archive}:{}),p_owner:owner,p_account:account,p_version:row.message_version,p_revision:w.data.revision,p_state:row.messaging,p_studio:data,p_wake:Number.isFinite(due)?new Date(due).toISOString():null,p_activation:row.armed_at});
  if(saved.error)throw Error('Save failed');
  if(saved.data)return result;
 }
 throw Error('Workspace busy');
}
function ruleFor(ctx:Context,source:NonNullable<Job['source']>){
 if(grants(ctx.row).some(g=>g.rule_id===source.key&&g.media_id===source.media&&g.armed_at===source.start)){
  const rule=audienceRule(ctx.data,source.key);
  if(rule&&inSchedule(rule,ctx.now))return rule;
 }
}
export async function beginFlow(owner:string,account:string,sender:string,grant:Grant){
 await changeState(owner,account,ctx=>{
  const flow={media:grant.media_id,key:grant.rule_id,start:grant.armed_at,after:ctx.now};
  if(!ruleFor(ctx,flow)?.steps?.length||threadFor(ctx.data,'ig-'+account+'-'+sender).manual)return;
  const session=ctx.state[sender]??={seen:[],jobs:[]};
  if(session.blocked)return;
  stopFlow(session);session.flow=flow;return true;
 });
}
export async function inbound(owner:string,account:string,event:Incoming){
 const msg=incoming(event,account,Date.now());
 if(!msg)return;
 const changed=await changeState(owner,account,ctx=>{
  const session=ctx.state[msg.id]??={seen:[],jobs:[]};
  if(session.seen.includes(msg.mid))return;
  const key='ig-'+account+'-'+msg.id;
  const thread=threadFor(ctx.data,key);
  if(thread.manual||session.flow&&thread.handoffAt&&session.flow.after<=thread.handoffAt)stopFlow(session);
  if(receive(ctx.data,key,session,msg)&&!ctx.row.delivery_paused&&env.INSTAGRAM_PILOT_SEND==='true'&&session.flow&&msg.at>session.flow.after){
   const rule=ruleFor(ctx,session.flow);
   if(rule&&!session.jobs.some(j=>j.source))progress(ctx.data,key,session,rule,ctx.now,msg.text);
   else if(!rule)stopFlow(session);
  }
  return true;
 });
 if(changed)await dispatch(owner,account);
}
export async function schedule(owner:string,key:string,text:string,when:number,id:string){
 const [,account,sender]=key.split('-');
 if(!/^ig-\d+-\d+$/.test(key)||!text.trim()||text.length>1000||!Number.isSafeInteger(when))throw Error('Invalid input');
 await changeState(owner,account,({state,data,row,now})=>{
  const session=state[sender];
  const person=data.people.find(p=>p.id===key);
  if(row.delivery_paused||!session||!person||!data.threads?.some(t=>t.id===key)||person.stage==='Closed'||threadFor(data,key).closed||when&&when<=now||!(Date.parse(row.expires_at)>(when||now)))throw Error('Unavailable');
  if(session.seen.includes('job:'+id))return;
  if(!when)stopFlow(session);
  enqueue(session,{at:when||now,text:text.trim(),id});
  session.seen=['job:'+id,...session.seen].slice(0,100);
  return true;
 });
 if(!when)await dispatch(owner,account);
}
export async function dispatch(owner:string,account:string){
 if(env.INSTAGRAM_PILOT_SEND!=='true'||env.INSTAGRAM_MESSAGING!=='true')return;
 for(let i=0;i<5;i++){
  const task=await changeState(owner,account,ctx=>{
   const {state,data,row,now}=ctx;
   for(const [sender,s] of Object.entries(state)){
    const key='ig-'+account+'-'+sender;
    const person=data.people.find(p=>p.id===key),t=threadFor(data,key);
    if(row.delivery_paused)return;
    if((t.manual||t.handoffAt&&s.flow&&s.flow.after<=t.handoffAt)&&s.flow){stopFlow(s);return {skip:true} as const}
    const allowed=person&&data.threads?.includes(t)&&person.stage!=='Closed'&&!t.closed&&eligible(s,now)&&Date.parse(row.expires_at)>now;
    if(s.flow?.due&&s.flow.due<=now&&!s.jobs.some(j=>j.source)){
     const rule=ruleFor(ctx,s.flow);
     if(rule&&allowed)progress(data,key,s,rule,now);
     else stopFlow(s);
     return {skip:true} as const;
    }
    const job=s.jobs[0];
    if(!job||job.at>now||job.claimed&&job.claimed+120000>now)continue;
    if(!allowed||job.claimed||job.source&&(t.manual||t.handoffAt&&job.source.after<=t.handoffAt||!ruleFor(ctx,job.source))){
     s.jobs.shift();if(job.source)stopFlow(s);
     if(person)t.messages.push({side:'note',time:now,text:job.claimed?'DM unconfirmed. Check Instagram before resending.':'DM skipped. Check authorization, conversation and rule.'});
     return {skip:true} as const;
    }
    job.claimed=now;
    return {skip:false,job,sender,key,token:row.ciphertext,stamp:row.armed_at,version:Number(row.message_version)+1} as const;
   }
  });
  if(!task)return;
  if(task.skip)continue;
  let accepted=false,rejected=false,delay=0,throttled=false;
  const db=admin();
  if(env.INSTAGRAM_OUTBOX==='true'){
   const permit=await db.rpc('reserve_instagram_send',{p_owner:owner,p_account:account,p_sender:task.sender,p_version:task.version,p_stamp:task.stamp,p_automated:!!task.job.source});
   if(permit.error||!Number.isInteger(permit.data))delay=60;
   else if(permit.data<0)rejected=true;
   else delay=permit.data;
  }
  if(!delay&&!rejected)try{
   const result=await graph(decrypt(task.token),account+'/messages',{recipient:{id:task.sender},message:{text:task.job.text}});
   accepted=!!result.message_id;
  }catch(error){
   if(error instanceof GraphFailure){
    rejected=error.rejected;
    if(error.throttled){
     throttled=true;
     const count=task.job.attempts||0;
     const seconds=Math.min(error.retrySeconds,86400);
     if(count<4)delay=Math.max(seconds,60*2**count);
     if(env.INSTAGRAM_OUTBOX==='true'){
      const until=new Date(Date.now()+seconds*1000).toISOString();
      await db.from('instagram_connections').update({rate_until:until}).eq('owner_id',owner).eq('instagram_id',account).or('rate_until.is.null,rate_until.lt.'+until);
     }
    }
   }
  }
  await changeState(owner,account,({state,data,now})=>{
   const s=state[task.sender];
   const current=s?.jobs.find(j=>j.id===task.job.id&&j.claimed===task.job.claimed);
   if(!current)return;
   if(delay&&eligible(s,now+delay*1000)){
    delete current.claimed;
    current.at=now+delay*1000;
    if(throttled)current.attempts=(current.attempts||0)+1;
    return true;
   }
   s.jobs=s.jobs.filter(j=>j.id!==task.job.id);
   if(!accepted&&task.job.source)stopFlow(s);
   threadFor(data,task.key).messages.push({side:accepted?'out':'note',time:now,text:accepted?task.job.text:rejected||delay?'DM stopped. Check sending limits, access and the reply window.':'DM unconfirmed. Check Instagram before resending.'});
   return true;
  });
 }
}
