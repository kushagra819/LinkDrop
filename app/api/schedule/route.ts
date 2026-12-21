import {timingSafeEqual} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {valid,WORKSPACE_BYTES} from '@/app/studio/model';
import {processDue} from '@/app/studio/operations';

export async function POST(req:Request){
 const {SCHEDULER_SECRET:secret,PILOT_SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:key}=process.env;
 if(!secret||secret.length<32||!url||!key)return new Response(null,{status:503});
 const actual=Buffer.from(req.headers.get('authorization')||'');
 const expected=Buffer.from('Bearer '+secret);
 if(actual.length!==expected.length||!timingSafeEqual(expected,actual))return new Response(null,{status:401});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const now=Date.now();
 const {data,error}=await db.rpc('claim_due_work',{p_kind:'reminders'});
 if(error)return new Response(null,{status:503});
 let processed=0,failed=0;
 for(const claim of data){
  try{
   const {data:row,error:readError}=await db.from('workspaces').select('owner_id,revision,studio')
    .eq('owner_id',claim.owner_id).lte('next_due_ms',now).maybeSingle();
   if(readError){failed++;continue}
   if(!row)continue;
   if(!valid(row.studio)){failed++;continue}
   const studio=processDue(row.studio,now);
   if(studio===row.studio||!valid(studio)||Buffer.byteLength(JSON.stringify(studio))>WORKSPACE_BYTES){failed++;continue}
   const saved=await db.from('workspaces').update({studio,revision:row.revision+1}).eq('owner_id',row.owner_id).eq('revision',row.revision).select('revision').maybeSingle();
   if(saved.error||!saved.data)failed++;else processed++;
  }catch{failed++}
 }
 return Response.json({processed,failed},{status:failed?503:200,headers:{'Cache-Control':'no-store'}});
}
