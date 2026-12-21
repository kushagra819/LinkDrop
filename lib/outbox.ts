import 'server-only';
import {admin,env,grants,audienceRule,graph,GraphFailure,type Grant} from './pilot';
import {decrypt} from './crypto';
import {beginFlow} from './messaging';
import {threadFor,valid,inSchedule,type Data} from '../app/studio/model';

type Job={
 comment_id:string;owner_id:string;account:string;sender:string;media:string;activation:string;rule_key:string;
 private_text:string;public_text:string|null;stage:'private'|'public';state:string;attempts:number;
 due:string;created_at:string;status:string;
};
type Changes=Partial<Job>;
const after=(seconds:number)=>new Date(Date.now()+seconds*1000).toISOString();
const prefix=(job:Job)=>job.stage==='public'?'Private reply accepted · public reply ':'Private reply ';
export function outcome(job:Job,error:unknown):Changes{
 if(error instanceof GraphFailure&&error.throttled&&job.attempts<5){
  const seconds=Math.max(60*2**(job.attempts-1),error.retrySeconds);
  if(seconds<86400)return {state:'waiting',due:after(seconds),status:prefix(job)+'rate limited · retry '+job.attempts};
 }
 if(error instanceof GraphFailure&&error.rejected)return {state:'failed',status:prefix(job)+'rejected · '+error.message};
 return {state:'uncertain',status:prefix(job)+'unconfirmed · check Instagram before resending'};
}
async function update(j:Job,changes:Changes){
 const result=await admin().from('instagram_outbox').update(changes)
 .eq('owner_id',j.owner_id).eq('comment_id',j.comment_id).eq('account',j.account)
 .eq('state',j.state).eq('stage',j.stage).eq('attempts',j.attempts).eq('due',j.due)
 .select('*').maybeSingle();
 if(result.error)throw Error('Delivery update unavailable');
 return result.data as Job|null;
}
async function attempt(j:Job){
 // A lease that expired after the network boundary is never a safe retry.
 if(j.state==='sending'){await update(j,outcome(j,null));return}
 const db=admin();
 const [link,workspace]=await Promise.all([
  db.from('instagram_connections').select('instagram_id,rule_id,media_id,armed_at,message_version,ciphertext,delivery_paused,expires_at').eq('owner_id',j.owner_id).eq('instagram_id',j.account).maybeSingle(),
  db.rpc('delivery_context',{p_owner:j.owner_id,p_contact:'ig-'+j.account+'-'+j.sender,p_comment:j.comment_id})
 ]);
 if(link.error||workspace.error)throw Error('Delivery check unavailable');
 const row=link.data,data:Data=workspace.data;
 const grant=grants(row).find((g:Grant)=>g.media_id===j.media&&g.rule_id===j.rule_key&&Date.parse(g.armed_at)===Date.parse(j.activation));
 const key='ig-'+j.account+'-'+j.sender;
 const rule=grant&&data&&valid(data)&&audienceRule(data,j.rule_key);
 const thread=rule&&threadFor(data,key);
 const cancel=()=>update(j,{state:'cancelled',status:prefix(j)+'stopped · check rule, account or contact'});
 if(!row||!grant||!rule||!thread||thread.closed||thread.manual||thread.handoffAt&&Date.parse(j.created_at)<=thread.handoffAt||!inSchedule(rule,Date.now())||!data.people.some(p=>p.id===key&&p.stage!=='Closed')||
 !thread.messages.some(m=>m.instagram?.comment===j.comment_id)||Date.parse(j.created_at)+86400000<=Date.now()){
  await cancel();return;
 }
 const token=decrypt(row.ciphertext);
 const permit=await db.rpc('reserve_instagram_send',{p_owner:j.owner_id,p_account:j.account,p_sender:j.sender,p_version:row.message_version,p_stamp:row.armed_at,p_automated:true});
 if(permit.error||!Number.isInteger(permit.data))throw Error('Delivery reservation failed');
 if(permit.data<0){await cancel();return}
 if(permit.data>0){await update(j,{due:after(permit.data)});return}
 const job=await update(j,{state:'sending',attempts:j.attempts+1,due:after(120)});
 if(!job)return;
 const privateStep=job.stage==='private';
 try{
  const result=privateStep?
   await graph(token,j.account+'/messages',{recipient:{comment_id:j.comment_id},message:{text:job.private_text}}):
   await graph(token,j.comment_id+'/replies',{message:job.public_text});
  if(!(privateStep?result.message_id:result.id))throw Error('Unconfirmed');
 }catch(error){
  await update(job,outcome(job,error));
  if(error instanceof GraphFailure&&error.throttled){
   const until=after(Math.min(error.retrySeconds,86400));
   await db.from('instagram_connections').update({rate_until:until}).eq('owner_id',j.owner_id).eq('instagram_id',j.account).or('rate_until.is.null,rate_until.lt.'+until);
  }
  return;
 }
 const follow=privateStep&&!!job.public_text;
 const saved=await update(job,follow?
  {state:'waiting',stage:'public',attempts:0,due:after(0),status:'Private reply accepted · public reply queued'}:
  {state:'accepted',status:privateStep?'Private reply accepted':'Both replies accepted'});
 if(!saved)return;
 if(privateStep&&rule.steps?.length&&env.INSTAGRAM_MESSAGING==='true'){
  try{await beginFlow(job.owner_id,job.account,job.sender,grant)}
  catch{await update(saved,{status:saved.status+' · flow could not start'});throw Error('Flow unavailable')}
 }
 if(follow)await attempt(saved);
}
async function sync(jobs:Job[]){
 const db=admin();
 const {data,error}=await db.from('workspaces').select('studio,revision').eq('owner_id',jobs[0].owner_id).maybeSingle();
 if(error||!data||!valid(data.studio))throw Error('Workspace unavailable');
 let changed=false;
 for(const job of jobs){
 const thread=threadFor(data.studio,'ig-'+job.account+'-'+job.sender);
 const record=thread.messages.find(m=>m.instagram?.comment===job.comment_id)?.instagram;
 if(record&&record.status!==job.status){
  record.status=job.status;changed=true;
 }
 }
 if(changed){
  const saved=await db.from('workspaces').update({studio:data.studio}).eq('owner_id',jobs[0].owner_id).eq('revision',data.revision).select('revision').maybeSingle();
  if(!saved.data||saved.error)throw Error('Workspace busy');
 }
 for(const job of jobs){
 // A slower worker may have applied an older status after the newer sync.
 const result=await db.from('instagram_outbox').update({synced:true}).eq('owner_id',job.owner_id).eq('comment_id',job.comment_id).eq('status',job.status).select('comment_id').maybeSingle();
 if(!result.error&&!result.data){
  const reset=await db.from('instagram_outbox').update({synced:false}).eq('owner_id',job.owner_id).eq('comment_id',job.comment_id);
  if(reset.error)throw Error('Sync unavailable');
 }
 if(result.error)throw Error('Sync unavailable');
 }
}
export async function drain(){
 const db=admin();
 const stats={processed:0,failed:0};
 const due=await db.rpc('due_instagram_deliveries');
 if(due.error)throw Error('Outbox unavailable');
 await Promise.all((due.data as Job[]).map(async job=>{
  try{await attempt(job);stats.processed++}catch{stats.failed++}
 }));
 const dirty=await db.from('instagram_outbox').select('*').eq('synced',false).order('due').limit(20);
 if(dirty.error)throw Error('Sync unavailable');
 const groups=new Map<string,Job[]>();
 for(const job of dirty.data as Job[]){
  const batch=groups.get(job.owner_id)??[];
  batch.push(job);groups.set(job.owner_id,batch);
 }
 for(const batch of groups.values())try{await sync(batch)}catch{stats.failed++}
 return stats;
}
