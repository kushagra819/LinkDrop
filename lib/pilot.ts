import 'server-only';
import {createClient} from '@supabase/supabase-js';
import check from '../preflight.cjs';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {type Data,evaluate,valid} from '../app/studio/model';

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
export async function graph(token:string,path:string,body?:object){
 const res=await fetch('https://graph.facebook.com/'+env.META_GRAPH_VERSION+'/'+path,{
 method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!res.ok)throw Error('Provider rejected request');
 return res.json();
}
export type Connection={instagram_id:string;tester_id:string;media_id:string;armed_at:string;expires_at:string;rule_id:string;revision:number};
export type Comment={id:string;text:string;from:{id:string;username:string};media:{id:string;media_product_type:string};parent_id?:string};
export function match(c:Connection,entry:string,event:Comment,studio:Data,revision:number,now:number){
 if(!c.armed_at||!(Date.parse(c.armed_at)<=now&&now-Date.parse(c.armed_at)<3600000)||
 !(Date.parse(c.expires_at)>now)||c.revision!==revision||c.instagram_id!==entry||
 !c.tester_id||event.from?.id!==c.tester_id||event.from.id===entry||event.parent_id||
 !c.media_id||event.media?.id!==c.media_id||!/^\d+$/.test(event.id)||typeof event.text!=='string'||
 !valid(studio)||studio.sample)return;
 const kind=event.media.media_product_type;
 const trigger=kind==='REELS'?'Reel comment':kind==='FEED'?'Post comment':null;
 const r=studio.rules.find(x=>x.id===c.rule_id);
 if(!r||r.steps?.length||r.trigger!==trigger||r.status!=='Active'||r.gate||evaluate(r,event.text,false)!=='Sent')return;
 const fill=(s:string)=>s.replaceAll('{{username}}',event.from.username||'there').trim();
 const message=[fill(r.message),r.url].filter(Boolean).join('\n');
 if(!message||message.length>1000)return;
 return {message,reply:fill(r.reply)};
}
