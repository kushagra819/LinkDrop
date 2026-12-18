import {configured,requireUser} from '@/utils/supabase/server';
const reject=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:Request){
 const origin=process.env.PILOT_SITE_ORIGIN||process.env.NEXT_PUBLIC_SITE_URL||new URL(req.url).origin;
 if(!configured()||req.headers.get('origin')!==origin||req.headers.get('content-type')!=='application/json')return reject(403);
 const length=Number(req.headers.get('content-length'));
 if(!Number.isSafeInteger(length)||length<1||length>2048)return reject(413);
 const input=await req.json().catch(()=>null);
 if(!input||!['read','Pause','Resume','Draft'].includes(input.op))return reject(400);
 const {op,target=null,reason=null,expected=null}=input;
 if(op!=='read'&&(typeof target!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(target)
 ||typeof reason!=='string'||reason.trim().length<3||reason.length>160||!Number.isSafeInteger(expected)||expected<0))return reject(400);
 const {client}=await requireUser();
 try{
  const {data,error}=await client.rpc('platform_console',op==='read'?{op,target:null,reason:null,expected:null}:{op,target,reason,expected});
  if(error)return reject(error.code==='42501'?403:['23505','23514'].includes(error.code)?409:503);
  return Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
 }catch{return reject(503)}
}
