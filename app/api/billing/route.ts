import {configured,requireUser} from '@/utils/supabase/server';

export async function POST(req:Request){
 const reject=(status:number)=>new Response(null,{status});
 const origin=process.env.PILOT_SITE_ORIGIN||process.env.NEXT_PUBLIC_SITE_URL;
 if(!configured()||!origin||req.headers.get('origin')!==origin||req.headers.get('content-type')!=='application/json')return reject(403);
 const length=Number(req.headers.get('content-length'));
 if(!Number.isSafeInteger(length)||length<1||length>2048)return reject(413);
 const body=await req.json().catch(()=>null);
 if(!body||!['read','trial','quote','submit','review','inbox','promo'].includes(body.op))return reject(400);
 const {client}=await requireUser();
 const {op,...args}=body;
 try{
  const {data,error}=await client.rpc('commercial',{op,args});
  if(error)return reject(error.code==='42501'?403:/^(22|23)/.test(error.code)?409:503);
  return Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
 }catch{return reject(503)}
}
