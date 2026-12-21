import {GraphFailure,admin,audience,grants,audienceRule,env,ready,signed,graph,match} from '@/lib/pilot';
import {inbound,beginFlow} from '@/lib/messaging';
import {decrypt} from '@/lib/crypto';
import {captureComment} from '@/app/studio/instagramEvents';
import {type Data,valid,WORKSPACE_BYTES} from '@/app/studio/model';

export function GET(req:Request){
 const q=new URL(req.url).searchParams;
 if(!ready()||q.get('hub.mode')!=='subscribe'||q.get('hub.verify_token')!==env.META_VERIFY_TOKEN)return new Response(null,{status:403});
 return new Response(q.get('hub.challenge'),{headers:{'Content-Type':'text/plain'}});
}
export async function POST(req:Request){
 if(!ready())return new Response(null,{status:503});
 if(Number(req.headers.get('content-length'))>1048576)return new Response(null,{status:413});
 const reader=req.body?.getReader();
 const chunks:Uint8Array[]=[];
 let size=0;
 while(reader){
  const part=await reader.read();
  if(part.done)break;
  size+=part.value.length;
  if(size>1048576){await reader.cancel();return new Response(null,{status:413})}
  chunks.push(part.value);
 }
 const bytes=Buffer.concat(chunks);
 if(!signed(bytes,req.headers.get('x-hub-signature-256')||'',env.META_APP_SECRET!))return new Response(null,{status:403});

 let payload;
 try{payload=JSON.parse(bytes.toString())}catch{return new Response(null,{status:400})}
 if(payload?.object!=='instagram'||!Array.isArray(payload.entry))return new Response(null,{status:400});
 const db=admin();
 for(const entry of payload.entry){
  if(!/^\d+$/.test(entry?.id))continue;
  const {data:row,error}=await db.from('instagram_connections').select('*').eq('instagram_id',entry.id).maybeSingle();
  if(error)return new Response(null,{status:503});
  if(!row)continue;
  if(env.INSTAGRAM_MESSAGING==='true'&&Array.isArray(entry.messaging)){
   try{for(const event of entry.messaging)if(event)await inbound(row.owner_id,row.instagram_id,event)}
   catch{return new Response(null,{status:503})}
  }
  if(!Array.isArray(entry.changes))continue;
  if(row.delivery_paused)continue;
  const uploads=grants(row);
  if(!row.armed_at||!uploads.length&&Date.parse(row.armed_at)+3600000<=Date.now()){
   for(const change of entry.changes){
    const v=change?.value;
    if(change?.field==='comments'&&v?.text==='LINKDROP TEST'&&/^\d+$/.test(v.from?.id)&&/^\d+$/.test(v.media?.id)&&v.from.id!==entry.id){
     await db.from('instagram_connections').update({probe_id:v.from.id,probe_media:v.media.id,probe_time:new Date().toISOString()}).eq('instagram_id',entry.id);
    }
   }
   continue;
  }
  const open=uploads.length>0||audience(row.rule_id);
  const send=env.INSTAGRAM_PILOT_SEND==='true'&&(open||row.rule_id?.startsWith('send:'));
  if(!send&&!row.rule_id?.startsWith('capture:'))continue;
  const load=()=>db.from('workspaces').select('studio,revision').eq('owner_id',row.owner_id).maybeSingle();
  for(const change of entry.changes){
   if(change?.field!=='comments'||!change.value)continue;
   const grant=uploads.find(g=>g.media_id===change.value.media?.id);
   if(uploads.length&&!grant)continue;
   const c=grant?{...row,...grant}:row;
   const id=change.value.id;
   let plan:ReturnType<typeof match>;
   const durable=!!grant&&send&&env.INSTAGRAM_OUTBOX==='true';
   let claimed=false;
   let captured=false;
   const receipt=db.from('instagram_receipts');
   // Each incoming comment can advance the revision. Re-evaluate on conflicts.
   for(let retry=0;retry<4;retry++){
    const workspace=await load();
    if(workspace.error)return new Response(null,{status:503});
    if(!workspace.data)break;
    const {studio,revision}=workspace.data;
    const rule=open?audienceRule(studio,c.rule_id)?.id:c.rule_id.slice(send?5:8);
    if(!rule)break;
    plan=match({...c,rule_id:open?c.rule_id:rule},entry.id,change.value,studio,revision,Date.now());
    if(!plan)break;
    const next=captureComment(studio,c.instagram_id,change.value,rule,Date.now(),durable?'Queued':send?'Delivery unconfirmed':'Capture only');
    if(next===studio)break;
    if(!valid(next)||Buffer.byteLength(JSON.stringify(next))>WORKSPACE_BYTES){
     if(durable)return new Response(null,{status:503});
     break;
    }
    if(durable&&grant){
     const saved=await db.rpc('queue_instagram_comment',{
      p_owner:c.owner_id,p_account:c.instagram_id,p_version:row.message_version,p_stamp:row.armed_at,
      p_revision:revision,p_studio:next,p_id:id,p_sender:change.value.from.id,p_media:grant.media_id,
      p_start:grant.armed_at,p_rule:grant.rule_id,p_dm:plan.message,p_reply:plan.reply,p_cooldown:studio.rules.find((r:{id:string})=>r.id===rule)?.cooldown??null
     });
     if(saved.error?.code==='LD001'||(saved.error?.code==='23514'&&saved.error.message==='Workspace plan limit reached'))break;
     if(saved.error||!['queued','duplicate','stopped','conflict'].includes(saved.data)||saved.data==='conflict'&&retry===3)return new Response(null,{status:503});
     if(saved.data==='conflict')continue;
     break;
    }
    if(!claimed){
     const claim=await receipt.insert({comment_id:id,owner_id:c.owner_id,status:send?'Processing':'Capture only'});
     if(claim.error?.code==='23505'||claim.error?.code==='LD001')break;
     if(claim.error)return new Response(null,{status:503});
     claimed=true;
    }
    const saved=await db.from('workspaces').update({studio:next}).eq('owner_id',c.owner_id).eq('revision',revision).select('revision').maybeSingle();
    if(saved.error||!open||saved.data){captured=!!saved.data&&!saved.error;break}
   }
   const log=(status:string)=>db.from('instagram_receipts').update({status}).eq('owner_id',c.owner_id).eq('comment_id',id);
   if(!captured||!plan){
    if(claimed)await log('Capture blocked · check limits, pause or revision');
    continue;
   }
   const connection=db.from('instagram_connections');
   const armed=await (open?connection.select(env.INSTAGRAM_MESSAGING==='true'?'owner_id,messaging':'owner_id'):connection.update({armed_at:null}).select('owner_id'))
    .eq('owner_id',c.owner_id).eq('instagram_id',entry.id).eq('armed_at',row.armed_at)
    .gt('expires_at',new Date().toISOString()).gt('armed_at',new Date(uploads.length?0:Date.now()-3600000).toISOString()).maybeSingle();
   if(!send||!armed.data||('messaging' in armed.data&&(armed.data.messaging as import('@/lib/dialogue').Sessions)?.[change.value.from.id]?.blocked)){
    await log(send?'Stopped before sending':'Capture only');
    if(open)continue;
    break;
   }
   let flowFailed=false;
   let status='Delivery unconfirmed';
   try{
    const token=decrypt(c.ciphertext);
    const result=await graph(token,c.instagram_id+'/messages',{recipient:{comment_id:id},message:{text:plan.message}});
    if(!result.message_id)throw Error('Unconfirmed');
    status='Private reply accepted';
    if(grant&&env.INSTAGRAM_MESSAGING==='true'){
     try{await beginFlow(c.owner_id,c.instagram_id,change.value.from.id,grant)}
     catch{flowFailed=true}
    }
    if(plan.reply){
     status+=' · public reply unconfirmed';
     const reply=await graph(token,id+'/replies',{message:plan.reply});
     if(reply.id)status='Both replies accepted';
    }
   }catch(error){
    // Store only the classified status, approved vocabulary and Meta trace ID.
    if(error instanceof GraphFailure){
     if(error.denied)status=status==='Delivery unconfirmed'?'Private reply denied':'Private reply accepted · public reply denied';
     status+=' · '+[error.message,error.diagnostic].filter(Boolean).join(' · ');
    }
    else if(error instanceof Error&&error.name==='TimeoutError')status+=' · timeout';
   }
   if(flowFailed)status+=' · flow could not start';
   await log(status);
   // Merge the result into the latest inbox without overwriting concurrent comments.
   if(status!=='Delivery unconfirmed')for(let retry=0;retry<4;retry++){
    const {data}=await load();
    if(!data||!valid(data.studio))break;
    const studio:Data=data.studio;
    const record=studio.threads?.flatMap(t=>t.messages).find(m=>m.instagram?.comment===id)?.instagram;
    if(!record)break;
    record.status=status;
    const updated=await db.from('workspaces').update({studio}).eq('owner_id',c.owner_id).eq('revision',data.revision).select('revision').maybeSingle();
    if(updated.error||updated.data)break;
   }
   if(!open)break;
  }
 }
 return new Response('OK');
}
