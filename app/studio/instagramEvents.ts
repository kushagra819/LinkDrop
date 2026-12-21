import {blankPerson,parts,threadFor,type Data,type Thread} from './model';

export function captureComment(data:Data,account:string,event:{id:string;media?:{id:string};text:string;from:{id:string;username?:string}},rule:string,time:number,status:string):Data{
 const id='ig-'+account+'-'+event.from.id;
 if(data.threads?.some(t=>t.messages.some(m=>m.instagram?.comment===event.id)))return data;
 const old=data.people.find(p=>p.id===id);
 const handle=event.from.username||old?.handle||'instagram_'+event.from.id;
 const tag=data.rules.find(r=>r.id===rule)?.tag||'';
 const person={...(old||{...blankPerson(),id,name:handle}),handle,updated:time,tags:parts([old?.tags,'Instagram',tag].filter(Boolean).join(',')).join(', ')};
 const prior=threadFor(data,id);
 const thread:Thread={...prior,closed:false,unread:true,messages:[...prior.messages,
  {side:'in',text:event.text,time,instagram:{comment:event.id,rule,status,...(event.media?{media:event.media.id}:{})}}]};
 return {...data,people:[person,...data.people.filter(p=>p.id!==id)],threads:[thread,...(data.threads||[]).filter(t=>t.id!==id)]};
}

export function instagramReport(data:Data,start:number,end:number,rule:string){
 const leads=new Set<string>(),seen=new Set<string>();
 let accepted=0,captured=0;
 for(const thread of data.threads||[])for(const message of thread.messages){
  const ig=message.instagram;
  if(!ig||message.time<start||message.time>=end||(rule&&ig.rule!==rule)||seen.has(ig.comment))continue;
  seen.add(ig.comment);leads.add(thread.id);
  if(ig.status.startsWith('Private reply accepted')||ig.status==='Both replies accepted')accepted++;
  if(ig.status==='Capture only')captured++;
 }
 return {comments:seen.size,contacts:leads.size,accepted,captured};
}
