import 'server-only';
import {createClient} from '@supabase/supabase-js';
import check from '../preflight.cjs';
import {createHash,createHmac,randomInt,timingSafeEqual} from 'node:crypto';
import {type Data,type Rule,evaluate,valid,commentReady,inSchedule} from '../app/studio/model';

export const env=process.env;
export function ready(){
 return env.INSTAGRAM_PILOT_ENABLED==='true' && !check(env).length;
}
export function pilotOwner(email?:string){
 return ready() && !!email && email.toLowerCase()===env.INSTAGRAM_PILOT_OWNER_EMAIL?.toLowerCase();
}
export function canConnect(user:{email?:string;email_confirmed_at?:string;is_anonymous?:boolean}){
 return ready() && !user.is_anonymous && !!user.email && !!user.email_confirmed_at &&
  (pilotOwner(user.email)||env.INSTAGRAM_CLIENT_ONBOARDING==='true');
}
export function continuous(key?:string|null){return !!key?.startsWith('continuous:')}
export function audience(key?:string|null){return continuous(key)||!!key?.startsWith('audience:')}
export function admin(){
 if(!ready())throw Error('Pilot not configured');
 return createClient(env.PILOT_SUPABASE_URL!,env.INSTAGRAM_SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
export function signed(body:Buffer,header:string,secret:string){
 const expected='sha256='+createHmac('sha256',secret).update(body).digest('hex');
 return /^sha256=[a-f0-9]{64}$/.test(header)&&timingSafeEqual(Buffer.from(expected),Buffer.from(header));
}
export const callback=()=>env.NEXT_PUBLIC_SITE_URL+'/dashboard/instagram/callback';
// Only approved vocabulary from permission errors, never arbitrary provider
// strings, URLs, usernames, IDs, message bodies or access tokens.
const permissionWords=new Set((
 'a access account accounts action actions active admin administrator advanced administrator ads allow allowed an and any api app application apps approved asset assets assigned at authenticated authentication authorization authorized available be been blocked business by call calls can cannot capability capabilities connected connection content conversations current currently data denied developer development do does enabled endpoint error facebook feature features field fields for from full get grant granted has have having in instagram integration invalid is it link linked live manage management message messages messaging messenger must need needed needs no not of on only or page pages permission permissions platform please professional public read recipient request requested require required requires restricted review role roles scope scopes selected send sending service setting settings should standard subscribed supported system task tasks test tester testing that the this to token type unavailable unsupported use user users valid verified via was when with without you your instagram_manage_messages instagram_manage_comments instagram_basic instagram_business_manage_messages pages_messaging pages_manage_metadata pages_read_engagement pages_show_list business_management'
).split(' '));
function permissionSummary(value:unknown){
 if(typeof value!=='string')return '';
 const words=value.slice(0,500).toLowerCase().match(/[a-z0-9_]+/g)||[];
 return words.map(w=>permissionWords.has(w)?w:'…').join(' ').replace(/…( …)+/g,'…').slice(0,250);
}
export class GraphFailure extends Error {
 readonly denied:boolean;
 readonly throttled:boolean;
 readonly rejected:boolean;
 readonly retrySeconds:number;
 readonly diagnostic:string;
 constructor(status:number,error?:{code?:unknown;error_subcode?:unknown;message?:unknown;error_user_msg?:unknown;error_user_title?:unknown;fbtrace_id?:unknown},retryAfter?:string|null){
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
  this.rejected=status>=400&&status<500&&status!==408;
  this.throttled=status===429||(this.rejected&&[4,17,32,613,80004].includes(Number(error?.code)));
  const seconds=Number(retryAfter);
  this.retrySeconds=Number.isFinite(seconds)&&seconds>0?Math.ceil(seconds):60;
  const trace=typeof error?.fbtrace_id==='string'&&/^[A-Za-z0-9_-]{10,32}$/.test(error.fbtrace_id)?'Trace '+error.fbtrace_id:'';
  this.diagnostic=denied?[...new Set([text,error?.error_user_title,error?.error_user_msg].map(permissionSummary)),trace].filter(Boolean).join(' · '):'';
 }
}
export async function graph(token:string,path:string,body?:object){
 const res=await fetch('https://graph.facebook.com/'+env.META_GRAPH_VERSION+'/'+path,{
 method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 const payload=await res.json().catch(()=>null);
 if(!res.ok||payload?.error)throw new GraphFailure(res.status,payload?.error,res.headers.get("retry-after"));
 if(!payload)throw Error('Invalid Meta response');
 return payload;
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
   return error instanceof GraphFailure?[error.message,error.diagnostic].filter(Boolean).join(' · '):'Check unavailable';
  }
 }
 const scopes=['instagram_basic','instagram_manage_comments','instagram_manage_messages'];
 return Promise.all([
  inspect('me/permissions',rows=>scopes.map(scope=>{
   const row=rows.find(r=>r&&typeof r==='object'&&'permission' in r&&r.permission===scope);
   const status=row&&typeof row==='object'&&'status' in row?row.status:null;
   return scope+' '+(status==='granted'?'granted':status==='declined'?'declined':'unconfirmed');
  }).join(' · ')),
  inspect(id+'/conversations?platform=instagram&fields=id&limit=1',()=> 'Available'),
  inspect('me/assigned_instagram_accounts?fields=id&limit=2',rows=>rows.some(r=>r&&typeof r==='object'&&'id' in r&&String(r.id)===id)?'Matched':'Not matched'),
  inspect(id+'/subscribed_apps?fields=id&limit=100',rows=>rows.some(r=>r&&typeof r==='object'&&'id' in r&&String(r.id)===env.META_APP_ID)?'Matched':'Not confirmed'),
  inspect(id+'/conversations?fields=id&limit=1',()=> 'Available')
 ]);
}
export type Connection={instagram_id:string;tester_id:string;media_id:string;armed_at:string;expires_at:string;rule_id:string;revision:number};
// The server-only rule_id text column also accepts a versioned set of
// per-upload grants. Legacy single grants retain their original start time.
export type Grant=Pick<Connection,'media_id'|'armed_at'|'rule_id'>;
export function grants(row:Grant|null):Grant[]{
 if(!row?.armed_at||!row.rule_id)return [];
 if(continuous(row.rule_id))return [{media_id:row.media_id,rule_id:row.rule_id,armed_at:row.armed_at}];
 if(!row.rule_id.startsWith('uploads:v1:'))return [];
 try{
  const list=JSON.parse(row.rule_id.slice('uploads:v1:'.length));
  if(Array.isArray(list)&&list.every(g=>/^\d+$/.test(g?.media_id)&&continuous(g.rule_id)&&Number.isFinite(Date.parse(g.armed_at)))&&
     new Set(list.map(g=>g.media_id)).size===list.length)return list;
 }catch{}
 return [];
}
export function grantUpdate(list:Grant[],previous:string|null){
 // armed_at doubles as an optimistic concurrency token for the whole set.
 const stamp=new Date(Math.max(Date.now(),previous?Date.parse(previous)+1:0)).toISOString();
 return {armed_at:list.length?stamp:null,rule_id:list.length?'uploads:v1:'+JSON.stringify(list):null,media_id:null,tester_id:null,revision:null};
}
export type Comment={id:string;text:string;from:{id:string;username:string};media:{id:string;media_product_type:string};parent_id?:string};
// Bind ongoing consent to the exact saved rule, independent of inbox revision changes.
export function audienceKey(rule:Rule,persistent=false){
 return (persistent?'continuous:':'audience:')+createHash('sha256').update(JSON.stringify(rule)).digest('hex')+':'+rule.id;
}
export function audienceRule(data:Data,key:string){
 if(!valid(data)||data.sample)return;
 return data.rules.find(r=>commentReady(r,env.INSTAGRAM_MESSAGING==='true')&&(continuous(key)||r.mode==='Exact')&&audienceKey(r,continuous(key))===key);
}
export function match(c:Connection,entry:string,event:Comment,studio:Data,revision:number,now:number){
 const open=audience(c.rule_id);
 if(!c.armed_at||!(Date.parse(c.armed_at)<=now&&(continuous(c.rule_id)||now-Date.parse(c.armed_at)<3600000))||
 !(Date.parse(c.expires_at)>now)||(!open&&c.revision!==revision)||c.instagram_id!==entry||
 !/^\d+$/.test(event.from?.id)||(!open&&(!c.tester_id||event.from.id!==c.tester_id))||event.from.id===entry||event.parent_id||
 !c.media_id||event.media?.id!==c.media_id||!/^\d+$/.test(event.id)||typeof event.text!=='string'||
 !valid(studio)||studio.sample)return;
 const kind=event.media.media_product_type;
 const trigger=kind==='REELS'?'Reel comment':kind==='FEED'?'Post comment':null;
 const r=open?audienceRule(studio,c.rule_id):studio.rules.find(x=>x.id===c.rule_id);
 if(!r||!inSchedule(r,now)||(!open&&r.steps?.length)||r.trigger!==trigger||r.status!=='Active'||r.gate||evaluate(r,event.text,false)!=='Sent')return;
 const thread=studio.threads?.find(t=>t.id==='ig-'+entry+'-'+event.from.id);
 if(thread?.manual||thread?.closed)return;
 if(open&&thread?.messages.some(m=>m.instagram?.rule===r.id&&(!m.instagram.media||m.instagram.media===event.media.id)&&
  m.time>=Date.parse(c.armed_at)&&(!r.cooldown||now-m.time<r.cooldown*60000)))return;
 const fill=(s:string)=>s.replaceAll('{{username}}',event.from.username||'there').trim();
 const message=[fill(r.message),r.url].filter(Boolean).join('\n');
 if(!message||message.length>1000)return;
 const options=[...new Set([r.reply,...(r.variants||[])].map(fill).filter(Boolean))];
 return {message,reply:options.length?options[randomInt(options.length)]:''};
}
