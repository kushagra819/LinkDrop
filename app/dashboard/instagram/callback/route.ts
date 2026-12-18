import {cookies} from 'next/headers';
import {requireUser} from '@/utils/supabase/server';
import {admin,callback,env,graph,ready} from '@/lib/pilot';
import {encrypt} from '@/lib/crypto';

export async function GET(req:Request){
 const {user}=await requireUser();
 const jar=await cookies();
 const q=new URL(req.url).searchParams;
 const state=jar.get('ig_connect')?.value;
 jar.delete('ig_connect');
 if(!ready()||!state||state!==user.id+'.'+q.get('state')||!q.get('code'))return new Response('Restart Instagram connection',{status:400});
 const back=(result:string)=>Response.redirect(env.NEXT_PUBLIC_SITE_URL+'/dashboard/instagram?result='+result,303);
 try{
  const form=new FormData();
  for(const [k,v] of Object.entries({client_id:env.META_APP_ID!,client_secret:env.META_APP_SECRET!,grant_type:'authorization_code',redirect_uri:callback(),code:q.get('code')!}))form.set(k,v);
  const short=await fetch('https://api.instagram.com/oauth/access_token',{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!short.ok)return back('failed');
  const token=(await short.json()).access_token;
  if(!token)return back('failed');
  const params=new URLSearchParams({grant_type:'ig_exchange_token',client_secret:env.META_APP_SECRET!,access_token:token});
  const long=await fetch('https://graph.instagram.com/access_token?'+params,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!long.ok)return back('failed');
  const {access_token,expires_in}=await long.json();
  if(!access_token||!(expires_in>0))return back('failed');
  const profile=await graph(access_token,'me?fields=user_id,username');
  const id=String(profile.user_id);
  if(!/^\d+$/.test(id)||!profile.username)return back('failed');
  const db=admin();
  const saved=await db.from('instagram_connections').upsert({owner_id:user.id,instagram_id:id,username:profile.username,
   ciphertext:encrypt(access_token),expires_at:new Date(Date.now()+expires_in*1000).toISOString(),probe_id:null,probe_media:null,probe_time:null,armed_at:null,rule_id:null,media_id:null,tester_id:null,revision:null},{onConflict:'owner_id'});
  if(saved.error)return back('failed');
  const subscription=await graph(access_token,id+'/subscribed_apps?subscribed_fields=comments',{});
  return back(subscription.success?'connected':'failed');
 }catch{return back('failed')}
}
