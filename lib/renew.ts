import 'server-only';
import {admin,env,graph} from './pilot';
import {decrypt,encrypt} from './crypto';

export async function exchangeToken(token:string,request=fetch){
 const params=new URLSearchParams({grant_type:'fb_exchange_token',client_id:env.META_APP_ID!,client_secret:env.META_APP_SECRET!,fb_exchange_token:token});
 const res=await request('https://graph.facebook.com/'+env.META_GRAPH_VERSION+'/oauth/access_token?'+params,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!res.ok)return;
 const value=await res.json();
 if(typeof value.access_token==='string'&&value.access_token&&Number.isSafeInteger(value.expires_in)&&value.expires_in>0)return value;
}
export function renewalTime(expires:number,now=Date.now()){
 return new Date(Math.max(now+60000,expires-Math.min(7*86400000,(expires-now)/4))).toISOString();
}
export async function renew(row:{owner_id:string;instagram_id:string;expires_at:string;ciphertext:string;renew_after:string}){
 const db=admin(),now=Date.now(),expires=Date.parse(row.expires_at);
 const filter=()=>db.from('instagram_connections');
 const retry=new Date(Math.min(expires,now+6*3600000)).toISOString();
 const locked=await filter().update({renew_after:expires<=now?null:retry}).eq('owner_id',row.owner_id).eq('instagram_id',row.instagram_id).eq('renew_after',row.renew_after).select('owner_id').maybeSingle();
 if(!locked.data||expires<=now)return false;
 const next=await exchangeToken(decrypt(row.ciphertext));
 if(!next||now+next.expires_in*1000<=expires+60000)return false;
 const assigned=await graph(next.access_token,'me/assigned_instagram_accounts?fields=id&limit=2');
 if(assigned.data?.length!==1||assigned.paging?.next||String(assigned.data[0].id)!==row.instagram_id)return false;
 const until=now+next.expires_in*1000;
 const saved=await filter().update({ciphertext:encrypt(next.access_token),expires_at:new Date(until).toISOString(),renew_after:renewalTime(until)})
  .eq('owner_id',row.owner_id).eq('instagram_id',row.instagram_id).eq('expires_at',row.expires_at).eq('renew_after',retry).select('owner_id').maybeSingle();
 return !!saved.data;
}
