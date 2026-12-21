import 'server-only';
import {admin,env,canConnect,grants,audienceRule,type Grant} from './pilot';
import type {ConnectionGuide} from '../app/studio/onboarding';
import {inSchedule,type Data} from '../app/studio/model';

export async function connectionGuide(user:Parameters<typeof canConnect>[0]&{id:string},data:Data):Promise<ConnectionGuide>{
 const base={enabled:env.INSTAGRAM_PILOT_SEND==='true',live:0};
 if(!canConnect(user))return {...base,state:'unavailable'};
 try{
  const fields='username,expires_at,armed_at,media_id,rule_id'+(env.INSTAGRAM_OUTBOX==='true'?',delivery_paused':'');
  const result=await admin().from('instagram_connections').select(fields).eq('owner_id',user.id).maybeSingle();
  if(result.error)return {...base,state:'unknown'};
  const row=result.data as unknown as (Grant&{username:string;expires_at:string;delivery_paused?:boolean})|null;
  if(!row)return {...base,state:'disconnected'};
  const state=!(Date.parse(row.expires_at)>Date.now())?'expired':row.delivery_paused?'paused':'connected';
  const live=state==='connected'&&base.enabled?grants(row).filter(g=>{const rule=audienceRule(data,g.rule_id);return rule&&inSchedule(rule,Date.now())}).length:0;
  const scheduled=state==='connected'&&base.enabled?grants(row).filter(g=>{const rule=audienceRule(data,g.rule_id);return rule?.starts&&rule.starts>Date.now()}).length:0;
  return {...base,state,username:row.username,live,...(scheduled?{scheduled}:{})};
 }catch{return {...base,state:'unknown'}}
}
