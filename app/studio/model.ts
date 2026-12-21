export const stages=['New','Interested','Qualified','Customer','Closed'] as const;
export const triggers=['Post comment','Reel comment','Direct message','Story reply'] as const;
export type Person={id:string;name:string;handle:string;email:string;phone:string;stage:typeof stages[number];tags:string;notes:string;due:string;updated:number};
export type Rule={steps?:Step[];id:string;name:string;trigger:typeof triggers[number];mode:'Contains'|'Exact'|'Any';keywords:string;exclude:string;reply:string;message:string;url:string;tag:string;gate:boolean;status:'Draft'|'Active'|'Paused'};
export type Run={time:number;rule:string;person:string;outcome:'Sent'|'Waiting'|'Skipped';clicked:boolean};
export type Profile={name:string;industry:string;goal:string;handle:string};
export type Job={id:string;contact:string;at:number;body:string;status:"Scheduled"|"Completed"|"Cancelled";finished?:number};
export type Data={control?:import("./access").Control;jobs?:Job[];seen?:string[];profile:Profile;people:Person[];rules:Rule[];runs:Run[];sample:boolean;threads?:Thread[];library?:Rule[]};
export const templates:Rule[]=[
 {id:'book',name:'Appointment requests',trigger:'Reel comment',mode:'Contains',keywords:'book, appointment',exclude:'cancel',reply:'Check your inbox for availability!',message:'Hi {{username}}, here’s our calendar. Pick a time that works for you.',url:'https://example.com/book',tag:'Booking',gate:false,status:'Active'},
 {id:'guide',name:'Free starter guide',trigger:'Post comment',mode:'Exact',keywords:'guide',exclude:'',reply:'Just sent you a message.',message:'Thanks for following, {{username}}! Here’s your guide.',url:'https://example.com/guide',tag:'Guide',gate:true,status:'Active'},
 {id:'price',name:'Service pricing',trigger:'Direct message',mode:'Contains',keywords:'price, rates, cost',exclude:'',reply:'',message:'Hey {{username}}, here are our packages. Let me know what you have in mind.',url:'https://example.com/pricing',tag:'Pricing',gate:false,status:'Active'},
 {id:'story',name:'Story enquiries',trigger:'Story reply',mode:'Any',keywords:'',exclude:'',reply:'',message:'Thanks for reaching out! What would you like to know?',url:'',tag:'Story',gate:false,status:'Paused'}
];
export function blankPerson():Person{return {id:'',name:'',handle:'',email:'',phone:'',tags:'',stage:'New',notes:'',updated:0,due:''}}
export function empty(profile:Profile):Data{return {profile,people:[],rules:[],runs:[],sample:false}}
export function sampleData(now:number):Data{
 const names=['Anya Rao','Leo Kim','Sara Khan','Ishaan Das','Mina Chen','Aarav Bose','Ella Ray','Viv Shah','Kai Lee','Tara Gill','Ava Cole','Sam Roy'];
 const people=names.map((name,i)=>({...blankPerson(),id:'p'+i,name,handle:name.toLowerCase().replace(' ','.'),tags:templates[i%3].tag,stage:stages[i%5],updated:now-(i+1)*720000}));
 const runs:Run[]=[];
 const counts=[8,14,10,18,15,21,12,17,25,16,20,27,22,32,17,22,14,26,19,30,23,18,27,22,34,27,39,32,44,31];
 counts.reverse().forEach((count,d)=>{
   const day=new Date(now); day.setDate(day.getDate()-d);
   const end=d?day.setHours(23,59,59,999):now;
   const start=day.setHours(0,0,0,0);
   for(let i=0;i<count;i++){
     const n=i+3*d;
     const outcome=n%11===6?'Skipped':n%9===1?'Waiting':'Sent';
     runs.push({time:Math.floor(end-(end-start)*(i+1)/(count+1)),person:people[n%12].id,rule:templates[n%3].id,outcome,clicked:outcome==='Sent'&&n%3!==2&&n%4!==1});
   }
 });
 return {profile:{name:'Studio Olive',industry:'Beauty & wellness',goal:'Book appointments',handle:'studio.olive'},people,rules:templates,runs,sample:true}
}
export function parts(s:string){return [...new Set(s.split(',').map(x=>x.trim()).filter(Boolean))]}
export function normalize(s:string){return s.trim().replace(/^@/,'').toLowerCase()}
export function evaluate(rule:Rule,input:string,following:boolean):Run['outcome']{
 const text=input.trim().toLowerCase();
 if(!text||parts(rule.exclude.toLowerCase()).some(x=>text.includes(x)))return 'Skipped';
 if(rule.mode!=='Any'&&!parts(rule.keywords.toLowerCase()).some(x=>rule.mode==='Exact'?text===x:text.includes(x)))return 'Skipped';
 return rule.gate&&!following?'Waiting':'Sent';
}
export function record(data:Data,rule:Rule,username:string,input:string,following:boolean,clicked:boolean,time:number,id:string):Data{
 if(rule.status!=='Active')throw Error('Activate the automation before recording a test.');
 const handle=normalize(username);
 if(!/^[a-z0-9._]{1,30}$/.test(handle)||!input.trim())throw Error('Enter a username and message.');
 const outcome=evaluate(rule,input,following);
 const old=data.people.find(p=>normalize(p.handle)===handle);
 const person={...(old||{...blankPerson(),id,handle,name:handle}),updated:time};
 if(outcome!=='Skipped')person.tags=parts(person.tags+','+rule.tag).join(', ');
 const people=outcome==='Skipped'?data.people:[person,...data.people.filter(p=>p.id!==person.id)];
 const run={rule:rule.id,person:outcome==='Skipped'?'':person.id,time,outcome,clicked:outcome==='Sent'&&!!rule.url&&clicked};
 const next={...data,people,runs:[run,...data.runs]};
 if(outcome==='Skipped')return next;
 const prev=threadFor(next,person.id);
 if(prev.pending)throw Error('Finish or stop the current flow in Inbox first.');
 const thread={...prev,closed:false,unread:true};
 const fill=(v:string)=>v.replaceAll('{{username}}',person.handle);
 thread.messages=[...prev.messages,{side:'in' as const,text:input,time}];
 if(rule.reply&&rule.trigger.endsWith('comment'))append(thread,'Public reply · '+fill(rule.reply),time);
 if(outcome==='Waiting')append(thread,'Follow requested · run another verified test to continue.',time);
 else {
  append(thread,[fill(rule.message),rule.url].filter(Boolean).join('\n'),time);
  thread.pending={rule:rule.id,index:0,steps:rule.steps||[],answer:''};
  advance(thread,person,time);
 }
 return put(next,thread,person);
}
export const csvCell=(v:string)=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
export function csv(people:Person[]){
 return [['Name','Handle','Email','Phone','Stage','Tags','Notes','Follow up'],...people.map(p=>[p.name,p.handle,p.email,p.phone,p.stage,p.tags,p.notes,p.due])].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
export function urlOK(s:string){
 if(!s)return true;
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}
}
export function valid(data:Data){
 try{
 const strings=(entry:object,keys:string[])=>keys.every(key=>typeof entry[key as keyof typeof entry]==='string');
 if(data.seen!==undefined&&(!Array.isArray(data.seen)||data.seen.some(id=>typeof id!=='string')))return false;
 if(data.jobs!==undefined&&(!Array.isArray(data.jobs)||new Set(data.jobs.map(j=>j.id)).size!==data.jobs.length||!data.jobs.every(j=>typeof j.id==='string'&&j.id&&data.people.some(p=>p.id===j.contact)&&Number.isSafeInteger(j.at)&&j.at>0&&j.at<8640000000000000&&typeof j.body==='string'&&j.body.trim()&&j.body.length<=1000&&['Scheduled','Completed','Cancelled'].includes(j.status)&&(j.finished===undefined||Number.isSafeInteger(j.finished)))))return false;
 return typeof data.sample==='boolean'&&strings(data.profile,['name','industry','goal','handle'])&&
 validThreads(data)&&Array.isArray(data.rules)&&Array.isArray(data.library??[])&&[...data.rules,...(data.library||[])].every(r=>!flowError(r.steps??[])&&strings(r,['id','name','keywords','exclude','reply','message','url','tag'])&&urlOK(r.url)&&triggers.includes(r.trigger)&&['Contains','Exact','Any'].includes(r.mode)&&['Draft','Active','Paused'].includes(r.status)&&typeof r.gate==='boolean')&&
 Array.isArray(data.people)&&data.people.every(p=>strings(p,['id','name','handle','phone','email','tags','notes','due'])&&stages.includes(p.stage)&&Number.isFinite(p.updated))&&
 Array.isArray(data.runs)&&data.runs.every(r=>strings(r,['person','rule'])&&Number.isFinite(r.time)&&['Sent','Waiting','Skipped'].includes(r.outcome)&&typeof r.clicked==='boolean');
 }catch{return false}
}

export const kinds=['Message','Ask','Email','Phone','Branch','Tag','Stage','Delay','Handoff'] as const;
export type Step={id:string;kind:typeof kinds[number];value:string;otherwise?:string};
type Pending={rule:string;steps:Step[];index:number;answer:string;due?:number};
export type Thread={id:string;unread:boolean;closed:boolean;pending?:Pending;messages:{side:'in'|'out'|'note';text:string;time:number;instagram?:{media?:string;comment:string;rule:string;status:string}}[]};

export function flowError(steps:Step[]){
 if(!Array.isArray(steps)||steps.length>30)return 'Use at most 30 steps.';
 const ids=new Set<string>();
 let asked=false;
 for(const [i,s] of steps.entries()){
  if(!s||typeof s.id!=='string'||!s.id||ids.has(s.id)||!kinds.includes(s.kind))return 'Invalid step.';
  ids.add(s.id);
  if(typeof s.value!=='string'||!s.value.trim()||s.value.length>1000)return 'Complete step '+(i+1)+'.';
  if(s.kind==='Handoff'&&i!==steps.length-1)return 'Move handoff to the final step.';
  if(s.kind==='Stage'&&!stages.includes(s.value as Person['stage']))return 'Select a lead stage.';
  if(s.kind==='Delay'&&(!Number.isInteger(+s.value)||+s.value<1||+s.value>10080))return 'Choose a delay between 1 and 10080 minutes.';
  if(s.kind==='Branch'){
   if(!asked)return 'Add a question before the branch.';
   if(s.otherwise&&!steps.slice(i+1).some(n=>n.id===s.otherwise))return 'Choose a later destination for the no branch.';
  }
  if(['Ask','Email','Phone'].includes(s.kind))asked=true;
 }
 return '';
}
function validThreads(d:Data){
 return Array.isArray(d.threads??[])&&(d.threads||[]).every(t=>d.people.some(p=>p.id===t.id)&&
 typeof t.closed==='boolean'&&typeof t.unread==='boolean'&&Array.isArray(t.messages)&&
 t.messages.every(m=>['in','out','note'].includes(m.side)&&typeof m.text==='string'&&Number.isFinite(m.time)&&
 (m.instagram===undefined||!!m.instagram&&m.side==='in'&&(m.instagram.media===undefined||typeof m.instagram.media==='string')&&typeof m.instagram.status==='string'&&typeof m.instagram.rule==='string'&&typeof m.instagram.comment==='string'))&&
 (!t.pending||(!flowError(t.pending.steps)&&Number.isInteger(t.pending.index)&&t.pending.index>=0&&t.pending.index<t.pending.steps.length&&
 typeof t.pending.rule==='string'&&typeof t.pending.answer==='string'&&(t.pending.due===undefined||Number.isFinite(t.pending.due)))));
}
export function threadFor(data:Data,id:string):Thread{
 return data.threads?.find(t=>t.id===id)||{id,unread:false,closed:false,messages:[]};
}
function append(t:Thread,text:string,time:number,side:'in'|'out'|'note'='out'){
 t.messages.push({text,time,side});
}
function put(data:Data,t:Thread,p:Person):Data{
 return {...data,people:data.people.map(x=>x.id===p.id?p:x),threads:[t,...(data.threads||[]).filter(x=>x.id!==p.id)]};
}
function advance(t:Thread,p:Person,time:number){
 const run=t.pending;
 if(!run)return;
 const steps=run.steps;
 if(flowError(steps))throw Error('Invalid flow.');
 while(run.index<steps.length){
  const node=steps[run.index];
  const text=node.value.replaceAll('{{username}}',p.handle).replaceAll('{{answer}}',()=>run.answer);
  switch(node.kind){
   case 'Message':append(t,text,time);break;
   case 'Ask':case 'Phone':case 'Email':append(t,text,time);return;
   case 'Delay':run.due=time+Number(node.value)*60000;return;
   case 'Stage':p.stage=node.value as Person['stage'];break;
   case 'Tag':p.tags=parts(p.tags+','+node.value).join(', ');break;
   case 'Handoff':append(t,text,time,'note');t.unread=true;delete t.pending;return;
   case 'Branch':
    if(!run.answer.toLowerCase().includes(node.value.trim().toLowerCase())){
     run.index=node.otherwise?steps.findIndex(s=>s.id===node.otherwise):steps.length;continue;
    }
  }
  run.index++;
 }
 delete t.pending;
}
export type Action='in'|'out'|'note'|'read'|'close'|'stop'|'resume';
export function interact(data:Data,id:string,action:Action,text:string,time:number):Data{
 const t=structuredClone(threadFor(data,id));
 const person=data.people.find(x=>x.id===id);
 if(!person)throw Error('Contact unavailable.');
 const p={...person};
 const run=t.pending;
 if(action==='read'||action==='close'||action==='stop'){
  if(action==='read')t.unread=!t.unread;
  if(action==='close')t.closed=!t.closed;
  if(action!=='read')delete t.pending;
  return {...data,threads:[...(data.threads||[]).filter(x=>x.id!==id),t]};
 }
 const node=run?.steps[run.index];
 if(action==='resume'){
  if(!run?.due||time<run.due)throw Error('Delay has not elapsed.');
 }else{
  if(!text.trim()||text.length>1000)throw Error('Enter up to 1,000 characters.');
  append(t,text.trim(),time,action);
  t.closed=false;
  t.unread=action==='in';
  if(action==='out')delete t.pending;
 }
 p.updated=time;
 if(run&&(action==='resume'||(action==='in'&&!run.due))){
  if(!data.rules.some(r=>r.id===run.rule&&r.status==='Active'))throw Error('Reactivate this rule or stop the flow first.');
  if(action==='in'){
   run.answer=text.trim();
   if(node?.kind==='Email'){
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(run.answer))throw Error('Enter a valid email address.');
    p.email=run.answer;
   }
   if(node?.kind==='Phone'){
    if(!/^\+?[0-9 ()-]{7,24}$/.test(run.answer)||run.answer.replace(/\D/g,'').length<7)throw Error('Enter a valid phone number.');
    p.phone=run.answer;
   }
  }
  delete run.due;
  run.index++;
  advance(t,p,time);
 }
 return put(data,t,p);
}
export function score(p:Person,data:Data){
 if(p.stage==='Closed')return 0;
 if(p.stage==='Customer')return 100;
 return (p.email?15:0)+(p.phone?15:0)+(p.stage==='Qualified'?40:p.stage==='Interested'?20:0)+
 Math.min(30,data.runs.filter(r=>r.person===p.id&&r.clicked).length*10);
}
export function starter(r:Rule):Rule{
 const step=(kind:Step['kind'],value:string,otherwise?:string):Step=>({kind,value,id:kind,otherwise});
 const steps:Step[]=r.id==='book'?[step('Ask','Would you like a callback? Reply yes or no.'),step('Branch','yes'),step('Phone','What number should we call?'),step('Stage','Qualified'),step('Handoff','Call this lead to confirm a time.')]:
 r.id==='guide'?[step('Email','Which email should we use for updates?'),step('Tag','Newsletter'),step('Message','Thank you, {{username}}. Your details are saved.')]:
 r.id==='price'?[step('Delay','30'),step('Ask','Which package interests you?'),step('Stage','Interested'),step('Handoff','Discuss {{answer}} with this lead.')]:
 [step('Ask','What are you looking for?'),step('Tag','Enquiry'),step('Handoff','Customer asked about {{answer}}')];
 return {...r,id:'',steps,status:'Draft'};
}
