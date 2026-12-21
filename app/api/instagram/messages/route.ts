import {requireUser} from '@/utils/supabase/server';
import {admin,canConnect,env} from '@/lib/pilot';
import {changeState,schedule} from '@/lib/messaging';
import {eligible,stopFlow,windowMs} from '@/lib/dialogue';
import {threadFor} from '@/app/studio/model';

async function handle(req:Request,write:boolean){
 const {user}=await requireUser();
 if(!canConnect(user)||env.INSTAGRAM_MESSAGING!=='true'||env.INSTAGRAM_PILOT_SEND!=='true'||
 write&&(req.headers.get('origin')!==env.NEXT_PUBLIC_SITE_URL||req.headers.get('content-type')!=='application/json'))return new Response(null,{status:403});
 const key=new URL(req.url).searchParams.get('contact')||'';
 const match=/^ig-(\d+)-(\d+)$/.exec(key);
 if(!match)return new Response(null,{status:400});
 const [,account,sender]=match;
 try{
  if(write){
   const body=await req.json();
   if(body.action==='submit'&&typeof body.text==='string'&&typeof body.id==='string'&&/^[a-f0-9-]{36}$/.test(body.id)){
    await schedule(user.id,key,body.text,body.when,body.id);
   }else{
    const ok=await changeState(user.id,account,({state})=>{
     const s=state[sender];
     if(!s)return;
     if(body.action==='stop')stopFlow(s);
     else if(body.action==='cancel'&&s.jobs.some(j=>!j.source&&!j.claimed&&j.id===body.id))s.jobs=s.jobs.filter(j=>j.id!==body.id);
     else return;
     return true;
    });
    if(!ok)throw Error();
   }
   return Response.json({ok:true});
  }
  const before=new URL(req.url).searchParams.get('before');
  if(before!==null&&env.INSTAGRAM_OUTBOX==='true'){
   if(!/^\d{1,16}$/.test(before))throw Error();
   const query=admin().from('instagram_history').select('seq,message').eq('owner_id',user.id).eq('contact',key);
   if(before!=='0')query.lt('seq',before);
   const result=await query.order('seq',{ascending:false}).limit(26);
   if(result.error)throw Error();
   const items=result.data.slice(0,25);
   return Response.json({items,next:result.data.length>25?items.at(-1)?.seq:null},{headers:{'Cache-Control':'private, no-store'}});
  }
  let status={};
  await changeState(user.id,account,({state,data,row,now})=>{
   const s=state[sender];
   const person=data.people.find(p=>p.id===key);
   if(s&&person){
    const end=Math.min(Date.parse(row.expires_at),(s.last||0)+windowMs);
    status={archive:env.INSTAGRAM_OUTBOX==='true',until:!row.delivery_paused&&eligible(s,now)&&end>now&&!threadFor(data,key).closed&&person.stage!=='Closed'?end:0,
     flow:!!s.flow||s.jobs.some(j=>j.source&&!j.claimed),jobs:s.jobs.filter(j=>!j.source&&!j.claimed).map(({id,text,at})=>({id,text,at}))};
   }
  });
  return Response.json(status,{headers:{'Cache-Control':'private, no-store'}});
 }catch{return new Response(null,{status:409})}
}
export function GET(req:Request){return handle(req,false)}
export function POST(req:Request){return handle(req,true)}
