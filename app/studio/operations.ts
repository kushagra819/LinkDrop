import {type Data,type Person,type Run,stages,normalize,blankPerson,threadFor,interact} from './model';

export function localDate(ms:number){
 const d=new Date(ms);
 return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
export function parseCSV(source:string,known:Person[],now:number){
 if(source.length>500000||source.includes('\0'))throw Error('Choose a UTF-8 CSV under 500 KB.');
 const rows:string[][]=[];
 let row:string[]=[],cell='',quoted=false,closed=false;
 const input=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
 for(let i=0;i<input.length;i++){
  const ch=input[i];
  if(quoted){
   if(ch!=='"')cell+=ch;
   else if(input[i+1]==='"'){cell+='"';i++}
   else {quoted=false;closed=true}
  }else if(ch===','||ch==='\n'){
   row.push(cell.trim().replace(/^'(?=[=+@-])/,''));
   if(row.length>40)throw Error('Too many columns.');
   cell='';closed=false;
   if(ch==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
  }else if(ch==='"'&&!cell&&!closed)quoted=true;
  else if(ch==='"'||closed)throw Error('Malformed quotes. Export the file as CSV and retry.');
  else cell+=ch;
 }
 if(quoted||rows.length<2||rows.length>1001)throw Error('Provide headers and 1–1,000 complete rows.');
 const headings=rows.shift()!.map(x=>x.toLowerCase().replace(/[-_ ]/g,'').replace(/^(instagram|username|instagramusername)$/,'handle'));
 if(!headings.includes('handle')||new Set(headings).size!==headings.length)throw Error('Include a Handle column and use unique headers.');
 const handles=new Set(known.map(p=>normalize(p.handle)));
 const people:Person[]=[],issues:string[]=[];
 rows.forEach((r,i)=>{
  const read=(name:string)=>r[headings.indexOf(name)]||'';
  const handle=normalize(read('handle')),name=read('name')||handle;
  const stage=stages.find(s=>s.toLowerCase()===(read('stage')||'New').toLowerCase());
  const email=read('email'),phone=read('phone'),tags=read('tags'),notes=read('notes'),due=read('followup');
  const reject=(reason:string)=>issues.push('Record '+(i+1)+' · '+reason);
  if(r.length!==headings.length)return reject('Column count differs');
  if(!/^[a-z0-9._]{1,30}$/.test(handle))return reject('Invalid handle');
  if(handles.has(handle))return reject('Duplicate handle');
  if(!stage)return reject('Unknown stage');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reject('Invalid email');
  if(due&&(!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due))return reject('Use YYYY-MM-DD');
  if(name.length>80||phone.length>32||email.length>254||tags.length>250||notes.length>2000)return reject('Field too long');
  handles.add(handle);
  people.push({...blankPerson(),id:crypto.randomUUID(),handle,name,stage,email,phone,tags,notes,due,updated:now});
 });
 return {people,issues};
}
export function processDue(data:Data,now:number){
 let next=data;
 for(const t of data.threads||[]){
  const run=t.pending;
  if(run?.due&&run.due<=now&&!t.closed&&data.rules.some(r=>r.id===run.rule&&r.status==='Active')){
   next=interact(next,t.id,'resume','',now);
  }
 }
 for(const job of data.jobs||[]){
  if(job.status!=='Scheduled'||job.at>now)continue;
  const p=next.people.find(x=>x.id===job.contact);
  if(!p)continue;
  const t=threadFor(next,p.id);
  const cancel=t.closed||p.stage==='Closed';
  const jobs=next.jobs!.map(j=>j.id===job.id?{...j,status:cancel?'Cancelled' as const:'Completed' as const,finished:now}:j);
  next={...next,jobs};
  if(cancel)continue;
  // A scheduled local reply must not cancel a pending multi-step flow.
  const messages=[...t.messages,{side:'out' as const,text:job.body.replaceAll('{{username}}',p.handle),time:now}];
  next={...next,threads:[{...t,messages},...(next.threads||[]).filter(x=>x.id!==p.id)],
   people:next.people.map(x=>x.id===p.id?{...x,updated:now}:x)};
 }
 return next;
}
export function notices(data:Data,now:number){
 const list:{id:string;title:string;contact:string;time:number;read:boolean}[]=[];
 const add=(id:string,title:string,contact:string,time:number)=>list.push({id,title,contact,time,read:!!data.seen?.includes(id)});
 for(const p of data.people){
  if(p.due&&p.due<=localDate(now)&&p.stage!=='Closed')add('due:'+p.id+p.due,'Follow-up due',p.id,new Date(p.due+'T00:00').getTime());
  const t=threadFor(data,p.id),m=t.messages.at(-1);
  if(t.unread&&!t.closed&&m)add('msg:'+p.id+m.time,m.side==='note'?'Needs your attention':'Unread conversation',p.id,m.time);
 }
 for(const j of data.jobs||[])if(j.finished)add('job:'+j.id,j.status==='Completed'?'Added to simulated inbox':'Follow-up cancelled',j.contact,j.finished);
 return list.sort((a,b)=>b.time-a.time);
}
export function totals(runs:Run[]){
 const sent=runs.filter(r=>r.outcome==='Sent');
 const clicks=sent.filter(r=>r.clicked).length;
 return {tests:runs.length,sent:sent.length,clicks,rate:sent.length?+(clicks*100/sent.length).toFixed(1):0,
  waiting:runs.filter(r=>r.outcome==='Waiting').length,skipped:runs.filter(r=>r.outcome==='Skipped').length,
  unique:new Set(sent.map(r=>r.person).filter(Boolean)).size};
}
export function report(data:Data,start:number,end:number,id:string){
 const period=data.runs.filter(r=>r.time>=start&&r.time<end&&(!id||r.rule===id));
 const ids=new Set(period.map(r=>r.rule));
 const campaigns=[...ids].map(key=>({id:key,name:data.rules.find(r=>r.id===key)?.name||'Removed rule',...totals(period.filter(r=>r.rule===key))})).sort((a,b)=>b.sent-a.sent);
 return {campaigns,...totals(period)};
}
