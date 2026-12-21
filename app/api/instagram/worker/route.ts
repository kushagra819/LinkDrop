import {timingSafeEqual} from 'node:crypto';
import {admin,env,ready} from '@/lib/pilot';
import {dispatch} from '@/lib/messaging';
import {drain} from '@/lib/outbox';
import {renew} from '@/lib/renew';

export async function POST(req:Request){
 const secret=env.INSTAGRAM_WORKER_SECRET;
 if(!ready()||!secret||secret.length<32||[env.META_VERIFY_TOKEN,env.META_APP_SECRET,env.ENCRYPTION_KEY,env.INSTAGRAM_SUPABASE_SECRET_KEY].includes(secret))return new Response(null,{status:503});
 const auth=Buffer.from(req.headers.get('authorization')||''),expected=Buffer.from('Bearer '+secret);
 if(auth.length!==expected.length||!timingSafeEqual(auth,expected))return new Response(null,{status:403});
 const db=admin(),now=new Date().toISOString();
 const stats={processed:0,renewed:0,failed:0};
 if(env.INSTAGRAM_OUTBOX==='true'&&env.INSTAGRAM_PILOT_SEND==='true'){
  try{const result=await drain();stats.processed+=result.processed;stats.failed+=result.failed}
  catch{stats.failed++}
 }
 for(const field of ['wake_at','renew_after']){
  if(field==='wake_at'&&(env.INSTAGRAM_MESSAGING!=='true'||env.INSTAGRAM_PILOT_SEND!=='true')||field==='renew_after'&&env.INSTAGRAM_TOKEN_EXCHANGE!=='true')continue;
  const claims=await db.rpc('claim_due_work',{p_kind:field,p_paused_filter:env.INSTAGRAM_OUTBOX==='true'});
  if(claims.error){stats.failed++;continue}
  if(!claims.data?.length)continue;
  const owners=claims.data.map((row:{owner_id:string})=>row.owner_id);
  const query=db.from('instagram_connections').select('owner_id,instagram_id,ciphertext,expires_at,renew_after').in('owner_id',owners).lte(field,now);
  if(field==='wake_at'&&env.INSTAGRAM_OUTBOX==='true')query.eq('delivery_paused',false);
  const {data,error}=await query.order(field).limit(10);
  if(error){stats.failed++;continue}
  await Promise.all((data||[]).map(async row=>{
   try{
    if(field==='wake_at'){await dispatch(row.owner_id,row.instagram_id);stats.processed++}
    else if(await renew(row))stats.renewed++;else stats.failed++;
   }catch{stats.failed++}
  }));
 }
 return Response.json(stats,{status:stats.failed?503:200});
}
