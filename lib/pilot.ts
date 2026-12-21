import 'server-only';
import {createClient} from '@supabase/supabase-js';
import check from '../preflight.cjs';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {type Data,type Rule,evaluate,valid} from '../app/studio/model';

export const env=process.env;
export function ready(){
 return env.INSTAGRAM_PILOT_ENABLED==='true' && !check(env).length;
}
export function pilotOwner(email?:string){
 return ready() && !!email && email.toLowerCase()===env.INSTAGRAM_PILOT_OWNER_EMAIL?.toLowerCase();
}
export function admin(){
 if(!ready())throw Error('Pilot not configured');
 return createClient(env.PILOT_SUPABASE_URL!,env.INSTAGRAM_SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
export function signed(body:Buffer,header:string,secret:string){
 const expected='sha256='+createHmac('sha256',secret).update(body).digest('hex');
 return /^sha256=[a-f0-9]{64}$/.test(header)&&timingSafeEqual(Buffer.from(expected),Buffer.from(header));
}
export const callback=()=>env.NEXT_PUBLIC_SITE_URL+'/dashboard/instagram/callback';
export class GraphFailure extends Error {
 readonly denied:boolean;
 constructor(status:number,error?:{code?:unknown;error_subcode?:unknown;message?:unknown}){
  const denied=status===403&&error?.code===200;
  const text=typeof error?.message==='string'?error.message:'';
  // Map provider wording to fixed labels. Never store original error text.
  const reason=!denied?'':/advanced access/i.test(text)&&/role on (the )?app/i.test(text)?'Recipient needs an app role or the app needs Advanced Access':
   /development mode|app role|role on (the )?app/i.test(text)?'Check app mode and recipient role':
   /advanced access/i.test(text)?'Advanced Access required':
   /allow access to messages|connected tools|message access/i.test(text)?'Check Instagram connected tools message access':
   /instagram(_business)?_manage_messages/i.test(text)?'Check Instagram messaging permission':
   /instagram(_business)?_manage_comments/i.test(text)?'Check Instagram comment permission':
   /unauthori[sz]ed.*(message|action)|does not have permission to send/i.test(text)?'Messaging action not authorized':
   /messenger platform|messenger api/i.test(text)?'Check Messenger platform access':
   /recipient|outside.*window/i.test(text)?'Check recipient eligibility':
   /page access token|system user token/i.test(text)?'Check access token type':
   /app.*(approved|review|live mode)/i.test(text)?'Check app approval and mode':'Permission denied';
  const codes=[error?.code,error?.error_subcode].filter(n=>Number.isSafeInteger(n)).join('/');
  super('Meta HTTP '+status+(codes?' · code '+codes:'')+(reason?' · '+reason:''));
  this.denied=denied;
 }
}
export async function graph(token:string,path:string,body?:object){
 const res=await fetch('https://graph.facebook.com/'+env.META_GRAPH_VERSION+'/'+path,{
 method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!res.ok){
  const payload=await res.json().catch(()=>null);
  throw new GraphFailure(res.status,payload?.error);
 }
 return res.json();
}
export const probeWindow=600_000;
export function freshProbe(c:{probe_id?:string|null;probe_media?:string|null;probe_time?:string|null},now:number){
 const age=now-Date.parse(c.probe_time||'');
 return !!c.probe_id&&!!c.probe_media&&age>=0&&age<probeWindow;
}

// Return fixed labels only. No token, conversation IDs, or provider response text
// should cross the server component boundary.
export async function checkAccess(token:string,id:string,request=graph){
 if(!/^\d+$/.test(id))return ['Invalid account'];
 async function inspect(path:string,describe:(data:unknown[])=>string){
  try{
   const result=await request(token,path);
   return Array.isArray(result?.data)?describe(result.data):'Unknown response';
  }catch(error){
   return error instanceof GraphFailure?error.message:'Check unavailable';
  }
 }
 const scopes=['instagram_basic','instagram_manage_comments','instagram_manage_messages'];
 return Promise.all([
  inspect('me/permissions',rows=>scopes.map(scope=>{
   const row=rows.find(r=>r&&typeof r==='object'&&'permission' in r&&r.permission===scope);
   const status=row&&typeof row==='object'&&'status' in row?row.status:null;
   return scope+' '+(status==='granted'?'granted':status==='declined'?'declined':'unconfirmed');
  }).join(' · ')),
  inspect(id+'/conversations?platform=instagram&fields=id&limit=1',()=> 'Available')
 ]);
}
export type Connection={instagram_id:string;tester_id:string;media_id:string;armed_at:string;expires_at:string;rule_id:string;revision:number};
export type Comment={id:string;text:string;from:{id:string;username:string};media:{id:string;media_product_type:string};parent_id?:string};
// Bind ongoing consent to the exact saved rule, independent of inbox revision changes.
export function audienceKey(rule:Rule){
 return 'audience:'+createHash('sha256').update(JSON.stringify(rule)).digest('hex')+':'+rule.id;
}
export function audienceRule(data:Data,key:string){
 if(!valid(data)||data.sample)return;
 return data.rules.find(r=>r.mode==='Exact'&&r.keywords.trim()&&r.status==='Active'&&!r.gate&&!r.steps?.length&&
  (r.trigger==='Reel comment'||r.trigger==='Post comment')&&audienceKey(r)===key);
}
export function match(c:Connection,entry:string,event:Comment,studio:Data,revision:number,now:number){
 const open=c.rule_id?.startsWith('audience:');
 if(!c.armed_at||!(Date.parse(c.armed_at)<=now&&now-Date.parse(c.armed_at)<3600000)||
 !(Date.parse(c.expires_at)>now)||(!open&&c.revision!==revision)||c.instagram_id!==entry||
 !/^\d+$/.test(event.from?.id)||(!open&&(!c.tester_id||event.from.id!==c.tester_id))||event.from.id===entry||event.parent_id||
 !c.media_id||event.media?.id!==c.media_id||!/^\d+$/.test(event.id)||typeof event.text!=='string'||
 !valid(studio)||studio.sample)return;
 const kind=event.media.media_product_type;
 const trigger=kind==='REELS'?'Reel comment':kind==='FEED'?'Post comment':null;
 const r=open?audienceRule(studio,c.rule_id):studio.rules.find(x=>x.id===c.rule_id);
 if(!r||r.steps?.length||r.trigger!==trigger||r.status!=='Active'||r.gate||evaluate(r,event.text,false)!=='Sent')return;
 if(open&&studio.threads?.some(t=>t.id==='ig-'+entry+'-'+event.from.id&&
  t.messages.some(m=>m.instagram?.rule===r.id&&m.time>=Date.parse(c.armed_at))))return;
 const fill=(s:string)=>s.replaceAll('{{username}}',event.from.username||'there').trim();
 const message=[fill(r.message),r.url].filter(Boolean).join('\n');
 if(!message||message.length>1000)return;
 return {message,reply:fill(r.reply)};
}
