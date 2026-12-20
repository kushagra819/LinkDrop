import {admin,env,ready,signed,graph,match} from '@/lib/pilot';
import {decrypt} from '@/lib/crypto';
import {captureComment} from '@/app/studio/instagramEvents';
import {valid} from '@/app/studio/model';

export function GET(req:Request){
 const q=new URL(req.url).searchParams;
 if(!ready()||q.get('hub.mode')!=='subscribe'||q.get('hub.verify_token')!==env.META_VERIFY_TOKEN)return new Response(null,{status:403});
 return new Response(q.get('hub.challenge'),{headers:{'Content-Type':'text/plain'}});
}
export async function POST(req:Request){
 if(!ready())return new Response(null,{status:503});
 const bytes=Buffer.from(await req.arrayBuffer());
 if(!signed(bytes,req.headers.get('x-hub-signature-256')||'',env.META_APP_SECRET!))return new Response(null,{status:403});

 let payload;
 try{payload=JSON.parse(bytes.toString())}catch{return new Response(null,{status:400})}
 if(payload?.object!=='instagram'||!Array.isArray(payload.entry))return new Response(null,{status:400});
 const db=admin();
 for(const entry of payload.entry){
  if(!/^\d+$/.test(entry?.id)||!Array.isArray(entry.changes))continue;
  const {data:c,error}=await db.from('instagram_connections').select('*').eq('instagram_id',entry.id).maybeSingle();
  if(error)return new Response(null,{status:503});
  if(!c)continue;
  if(!c.armed_at||Date.parse(c.armed_at)+3600000<=Date.now()){
   for(const change of entry.changes){
    const v=change?.value;
    if(change?.field==='comments'&&v?.text==='LINKDROP TEST'&&/^\d+$/.test(v.from?.id)&&/^\d+$/.test(v.media?.id)&&v.from.id!==entry.id){
     await db.from('instagram_connections').update({probe_id:v.from.id,probe_media:v.media.id,probe_time:new Date().toISOString()}).eq('instagram_id',entry.id);
    }
   }
   continue;
  }
  const workspace=await db.from('workspaces').select('studio,revision').eq('owner_id',c.owner_id).maybeSingle();
  if(workspace.error)return new Response(null,{status:503});
  if(!workspace.data)continue;
  for(const change of entry.changes){
   if(change?.field!=='comments'||!change.value)continue;
   const send=env.INSTAGRAM_PILOT_SEND==='true'&&c.rule_id?.startsWith('send:');
   if(!send&&!c.rule_id?.startsWith('capture:'))continue;
   const rule=c.rule_id.slice(send?5:8);
   const plan=match({...c,rule_id:rule},entry.id,change.value,workspace.data.studio,workspace.data.revision,Date.now());
   if(!plan)continue;
   const id=change.value.id;
   const next=captureComment(workspace.data.studio,c.instagram_id,change.value,rule,Date.now(),send?'Delivery unconfirmed':'Capture only');
   if(next===workspace.data.studio||!valid(next)||Buffer.byteLength(JSON.stringify(next))>700000)continue;
   const claim=await db.from('instagram_receipts').insert({comment_id:id,owner_id:c.owner_id});
   if(claim.error?.code==='23505')continue;
   if(claim.error)return new Response(null,{status:503});
   const receipt=db.from('instagram_receipts');
   const saved=await db.from('workspaces').update({studio:next}).eq('owner_id',c.owner_id).eq('revision',c.revision).select('revision').maybeSingle();
   if(saved.error||!saved.data){
    await receipt.update({status:'Capture blocked · check limits, pause or revision'}).eq('comment_id',id);
    continue;
   }
   const armed=await db.from('instagram_connections').update({armed_at:null}).eq('owner_id',c.owner_id).eq('instagram_id',entry.id).eq('armed_at',c.armed_at).select('owner_id').maybeSingle();
   if(!send||!armed.data){
    await receipt.update({status:send?'Stopped before sending':'Capture only'}).eq('comment_id',id);
    break;
   }
   let status='Delivery unconfirmed';
   try{
    const token=decrypt(c.ciphertext);
    const result=await graph(token,c.instagram_id+'/messages',{recipient:{comment_id:id},message:{text:plan.message}});
    if(!result.message_id)throw Error('Unconfirmed');
    status='Private reply accepted';
    if(plan.reply){
     status+=' · public reply unconfirmed';
     const reply=await graph(token,id+'/replies',{message:plan.reply});
     if(reply.id)status='Both replies accepted';
    }
   }catch{/* Never retry uncertain sends or expose credentials. */}
   await db.from('instagram_receipts').update({status}).eq('owner_id',c.owner_id).eq('comment_id',id);
   const record=next.threads?.[0].messages.at(-1)?.instagram;
   if(record&&status!=='Delivery unconfirmed'){
    record.status=status;
    await db.from('workspaces').update({studio:next}).eq('owner_id',c.owner_id).eq('revision',saved.data.revision);
   }
   break;
  }
 }
 return new Response('OK');
}
