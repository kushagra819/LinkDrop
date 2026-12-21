import {cookies} from 'next/headers';
import {requireUser} from '@/utils/supabase/server';
import {admin,callback,env,graph,canConnect} from '@/lib/pilot';
import {exchangeToken,renewalTime} from '@/lib/renew';
import {encrypt} from '@/lib/crypto';

export async function GET(req:Request){
 const {user}=await requireUser();
 const jar=await cookies();
 const q=new URL(req.url).searchParams;
 const state=jar.get('ig_connect')?.value;
 jar.delete('ig_connect');

 const back=(result:string)=>Response.redirect(env.NEXT_PUBLIC_SITE_URL+'/dashboard/instagram?result='+result,303);
 if(!canConnect(user)||!state||!q.get('state')||state!==user.id+'.'+q.get('state'))return back('restart');
 if(!q.get('code'))return back(q.get('error')==='access_denied'?'cancelled':'restart');
 try{
  const params=new URLSearchParams({client_id:env.META_APP_ID!,client_secret:env.META_APP_SECRET!,redirect_uri:callback(),code:q.get('code')!});
  const exchange=await fetch('https://graph.facebook.com/'+env.META_GRAPH_VERSION+'/oauth/access_token?'+params,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!exchange.ok)return back('failed');
  const original=await exchange.json();
  const extend=env.INSTAGRAM_TOKEN_EXCHANGE==='true';
  const upgraded=extend&&original.access_token?await exchangeToken(original.access_token).catch(()=>null):null;
  const {access_token,expires_in}=upgraded||original;
  const until=Date.now()+(Number.isFinite(expires_in)&&expires_in>0?expires_in:86400)*1000;
  if(!access_token)return back('failed');
  const assigned=await graph(access_token,'me/assigned_instagram_accounts?fields=id,username&limit=2');
  if(!Array.isArray(assigned.data))return back('failed');
  if(!assigned.data.length)return back('none');
  if(assigned.data.length!==1||assigned.paging?.next)return back('multiple');
  const profile=assigned.data[0];
  const id=String(profile.id);
  if(!/^\d+$/.test(id)||!profile.username)return back('failed');
  const db=admin();
  const saved=await db.from('instagram_connections').upsert({owner_id:user.id,instagram_id:id,username:profile.username,
   ...(extend||env.INSTAGRAM_MESSAGING==='true'?{renew_after:extend?renewalTime(until):null,messaging:{},wake_at:null}:{}),
   ciphertext:encrypt(access_token),expires_at:new Date(until).toISOString(),probe_id:null,probe_media:null,probe_time:null,armed_at:null,rule_id:null,media_id:null,tester_id:null,revision:null},{onConflict:'owner_id'});
  if(saved.error)return back(saved.error.code==='23505'?'linked':'failed');
  const subscription=await graph(access_token,id+'/subscribed_apps?subscribed_fields=comments'+(env.INSTAGRAM_MESSAGING==='true'?',messages':''),{}).catch(()=>null);
  return back(subscription?.success?'connected':'subscription');
 }catch{return back('failed')}
}
