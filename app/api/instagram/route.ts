import {admin,env,ready,signed,graph,match} from '@/lib/pilot';
import {decrypt} from '@/lib/crypto';

export function GET(req:Request){
 const q=new URL(req.url).searchParams;
 if(!ready()||q.get('hub.mode')!=='subscribe'||q.get('hub.verify_token')!==env.META_VERIFY_TOKEN)return new Response(null,{status:403});
 return new Response(q.get('hub.challenge'),{headers:{'Content-Type':'text/plain'}});
}
export async function POST(req:Request){
 if(!ready())return new Response(null,{status:503});
 const bytes=Buffer.from(await req.arrayBuffer());
 if(!signed(bytes,req.headers.get('x-hub-signature-256')||'',env.META_APP_SECRET!))return new Response(null,{status:403});

 const payload=JSON.parse(bytes.toString());
 if(payload.object!=='instagram'||!Array.isArray(payload.entry))return new Response(null,{status:400});
 const db=admin();
 for(const entry of payload.entry){
  if(!/^\d+$/.test(entry.id)||!Array.isArray(entry.changes))continue;
  const {data:c,error}=await db.from('instagram_connections').select('*').eq('instagram_id',entry.id).maybeSingle();
  if(error)return new Response(null,{status:503});
  if(!c)continue;
  if(!c.armed_at||env.INSTAGRAM_PILOT_SEND!=='true'){
   for(const change of entry.changes){
    const v=change.value;
    if(change.field==='comments'&&v?.text==='LINKDROP TEST'&&/^\d+$/.test(v.from?.id)&&/^\d+$/.test(v.media?.id)&&v.from.id!==entry.id){
     await db.from('instagram_connections').update({probe_id:v.from.id,probe_media:v.media.id,probe_time:new Date().toISOString()}).eq('instagram_id',entry.id);
    }
   }
   continue;
  }
  const workspace=await db.from('workspaces').select('studio,revision').eq('owner_id',c.owner_id).maybeSingle();
  if(workspace.error)return new Response(null,{status:503});
  if(!workspace.data)continue;
  for(const change of entry.changes){
   if(change.field!=='comments'||!change.value)continue;
   const plan=match(c,entry.id,change.value,workspace.data.studio,workspace.data.revision,Date.now());
   if(!plan)continue;
   const id=change.value.id;
   const claim=await db.from('instagram_receipts').insert({comment_id:id,owner_id:c.owner_id});
   if(claim.error?.code==='23505')continue;
   if(claim.error)return new Response(null,{status:503});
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
  }
 }
 return new Response('OK');
}
