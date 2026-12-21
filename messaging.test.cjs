const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(file,mocks={}){
 const out={};
 const code=ts.transpileModule(fs.readFileSync(file+'.ts','utf8'),{compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','require','fetch',code)(out,p=>mocks[p]||({'server-only':{},'../preflight.cjs':()=>[]})[p]||require(p),mocks.fetch||(()=>{throw Error('Offline')}));
 return out;
}
const model=load('app/studio/model'),common={'../app/studio/model':model};
const dialogue=load('lib/dialogue',common);
process.env.INSTAGRAM_MESSAGING="true";
const pilot=load('lib/pilot',common);
function setup(){
 const env={INSTAGRAM_MESSAGING:'true',INSTAGRAM_PILOT_SEND:'true'};
 const now=Date.now(),sent=[];
 const studio={...model.sampleData(now),sample:false};
 const row={owner_id:'owner',instagram_id:'123',expires_at:new Date(now+172800000).toISOString(),ciphertext:'fake',messaging:{},message_version:0,armed_at:new Date(now).toISOString(),rule_id:'continuous:test',media_id:'789'};
 const workspace={owner_id:'owner',studio,revision:0};
 const db={from(name){
  const record=name==='workspaces'?workspace:row;
  const filters={};
  let updates={};
  return {select(){return this},eq(k,v){filters[k]=v;return this},update(v){updates=v;return this},async maybeSingle(){
   if(Object.keys(filters).some(k=>record[k]!==filters[k]))return {data:null};
   Object.assign(record,updates);
   return {data:structuredClone(record)};
  }};
 },async rpc(name,p){
  assert.equal(name,'commit_instagram_state');
  if(p.p_owner!==row.owner_id||p.p_account!==row.instagram_id||p.p_version!==row.message_version||p.p_revision!==workspace.revision)return {data:false};
  row.messaging=structuredClone(p.p_state);row.message_version++;row.wake_at=p.p_wake;workspace.studio=p.p_studio;workspace.revision++;
  return {data:true};
 }};
 const api={...pilot,admin:()=>db,env,graph:async(token,path,body)=>{assert.equal(path,'123/messages');sent.push(body);return {message_id:'ok'}}};
 const mocks={...common,'./dialogue':dialogue,'./crypto':{decrypt:x=>x,encrypt:x=>'encrypted-'+x},'./pilot':api};
 const service=load('lib/messaging',mocks);
 const event=(text,mid,at=now)=>({sender:{id:'456'},recipient:{id:'123'},timestamp:at,message:{text,mid}});
 const receive=(...args)=>service.inbound('owner','123',event(...args));
 return {row,workspace,service,api,mocks,sent,now,event,receive};
}
const key='ig-123-456';
test('DM eligibility requires recipient match, verified inbound text and a current window',async()=>{
 const {service,row,now,event,receive}=setup();
 const e=event('hello','1');
 for(const value of [{...e,recipient:{id:'987'}},{...e,timestamp:now+999999},{...e,message:{...e.message,is_echo:true}}])assert.equal(dialogue.incoming(value,'123',now),undefined);
 await assert.rejects(service.schedule('owner',key,'hello',0,'0'));
 await receive('hello','1',now-86400000);
 await assert.rejects(service.schedule('owner',key,'hello',0,'1'));
 await receive('yes','2');
 await assert.rejects(service.schedule('other',key,'hello',0,'2'));
 await assert.rejects(service.schedule('owner','ig-321-456','hello',0,'3'));
 await assert.rejects(service.schedule('owner',key,'hello',now+86400000,'4'));
 await service.schedule('owner',key,'later',now+60000,'5');
 assert.ok(row.wake_at);
 await receive('STOP','3');
 assert.equal(row.wake_at,null);
 await assert.rejects(service.schedule('owner',key,'blocked',0,'6'));
});
test('concurrent duplicates, scheduled worker race and ambiguous delivery',async()=>{
 const {service,row,api,now,receive,sent,workspace}=setup();
 await Promise.all([receive('hello','1'),receive('hello','1')]);
 assert.equal(model.threadFor(workspace.studio,key).messages.length,1);
 const schedule=()=>service.schedule('owner',key,'follow up',now+60000,'job');
 await Promise.all([schedule(),schedule()]);
 const jobs=row.messaging['456'].jobs;
 assert.equal(jobs.length,1);assert.equal(sent.length,0);
 jobs[0].at=now;
 const run=()=>service.dispatch('owner','123');
 await Promise.all([run(),run()]);
 assert.deepEqual(sent,[{recipient:{id:'456'},message:{text:'follow up'}}]);
 let attempts=0;
 api.graph=async()=>{attempts++;throw Error('timeout')};
 await service.schedule('owner',key,'check',0,'second');
 await run();
 assert.equal(attempts,1);
 assert.equal(model.threadFor(workspace.studio,key).messages.at(-1).side,'note');
});
test('flow waits for a real answer, captures email, delays and hands off',async()=>{
 const {service,row,workspace,receive,sent}=setup();
 const rule=workspace.studio.rules[0];
 rule.steps=[['Email','Your email?'],['Delay','1'],['Message','Thanks {{answer}}'],['Handoff','Call back']].map(([kind,value],i)=>({kind,value,id:String(i)}));
 rule.mode='Exact';
 row.rule_id=pilot.audienceKey(rule,true);
 await service.beginFlow('owner','123','456',row);
 assert.equal(sent.length,0);
 row.messaging['456'].flow.after-=5000;
 await receive('yes','1',Date.now());
 assert.equal(sent[0].message.text,'Your email?');
 await receive('invalid','2',Date.now());
 assert.equal(sent.length,1);
 await receive('test@example.com','3',Date.now());
 assert.equal(workspace.studio.people.find(p=>p.id===key).email,'test@example.com');
 const flow=row.messaging['456'].flow;
 assert.ok(flow.due>Date.now());
 flow.due=flow.pending.due=Date.now()-1;
 await service.dispatch('owner','123');
 assert.equal(sent[1].message.text,'Thanks test@example.com');
 assert.equal(row.messaging['456'].flow,undefined);
 assert.ok(model.threadFor(workspace.studio,key).messages.some(m=>m.side==='note'&&m.text==='Call back'));
});
test('inbox endpoint binds to owner, rejects other origins and cancels scheduled work',async()=>{
 const {api,service,receive,now}=setup();
 await receive('hi','1');
 api.env.NEXT_PUBLIC_SITE_URL='https://example.test';
 api.canConnect=()=>true;
 const user={id:'owner'};
 const route=load('app/api/instagram/messages/route',{'@/lib/pilot':api,'@/lib/messaging':service,'@/lib/dialogue':dialogue,'@/app/studio/model':model,'@/utils/supabase/server':{requireUser:async()=>({user})}});
 const url='https://example.test/api/instagram/messages?contact='+key;
 const id=crypto.randomUUID();
 const send=(action,origin=api.env.NEXT_PUBLIC_SITE_URL)=>route.POST(new Request(url,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({action,id,text:'hello',when:now+60000})}));
 const read=async()=>await (await route.GET(new Request(url))).json();
 assert.equal((await send('submit','https://other.test')).status,403);
 assert.equal((await send('submit')).status,200);
 assert.equal((await read()).jobs.length,1);
 user.id='other';
 assert.equal((await send('cancel')).status,409);
 user.id='owner';
 assert.equal((await send('cancel')).status,200);
 assert.equal((await read()).jobs.length,0);
});
test('renewal verifies asset and expiry before saving, never exchanges expired credentials',async()=>{
 for(const mode of ['ok','wrong','expired','short']){
  const {row,api,mocks,now}=setup();
  let calls=0;
  row.renew_after=new Date(now-1).toISOString();
  if(mode==='expired')row.expires_at=row.renew_after;
  api.graph=async()=>({data:[{id:mode==='wrong'?'999':'123'}]});
  mocks.fetch=async()=>{calls++;return Response.json({access_token:'new',expires_in:mode==='short'?10:5184000})};
  const {renew}=load('lib/renew',mocks);
  assert.equal(await renew({...row}),mode==='ok');
  assert.equal(row.ciphertext,mode==='ok'?'encrypted-new':'fake');
  assert.equal(calls,mode==='expired'?0:1);
 }
});
test('worker requires dedicated secret and rejects malformed authorization',async()=>{
 const {api,service}=setup();
 api.ready=()=>true;
 const {POST}=load('app/api/instagram/worker/route',{'@/lib/pilot':api,'@/lib/messaging':service,'@/lib/outbox':{},'@/lib/renew':{}});
 const req=new Request('http://localhost/');
 assert.equal((await POST(req)).status,503);
 api.env.INSTAGRAM_WORKER_SECRET='x'.repeat(40);
 assert.equal((await POST(req)).status,403);
});

test('authorized worker ticks dispatch due accounts and report renewals without returning credentials',async()=>{
 const {api}=setup();
 const secret='a'.repeat(40);
 Object.assign(api.env,{INSTAGRAM_WORKER_SECRET:secret,INSTAGRAM_TOKEN_EXCHANGE:'true'});
 api.ready=()=>true;
 const calls=[];
 api.admin=()=>({rpc:async()=>({data:[{owner_id:'a'}]}),from(){return {select(){return this},in(){return this},lte(field){calls.push(field);return this},order(){return this},limit(){return {data:[{owner_id:'a',instagram_id:'b',ciphertext:'private'}]}}}}});
 const {POST}=load('app/api/instagram/worker/route',{'@/lib/pilot':api,'@/lib/messaging':{dispatch:async(...args)=>calls.push(args)},'@/lib/outbox':{},'@/lib/renew':{renew:async()=>true}});
 const res=await POST(new Request('http://localhost/',{headers:{authorization:'Bearer '+secret}}));
 assert.deepEqual(await res.json(),{processed:1,renewed:1,failed:0});
 assert.deepEqual(calls,['wake_at',['a','b'],'renew_after']);
});
test('pausing a rule during a delay prevents its queued message',async()=>{
 const {service,row,workspace,receive,sent}=setup();
 const rule=workspace.studio.rules[0];
 rule.mode='Exact';
 rule.steps=[{id:'a',kind:'Delay',value:'1'},{id:'b',kind:'Message',value:'hello'}];
 row.rule_id=pilot.audienceKey(rule,true);
 await service.beginFlow('owner','123','456',row);
 row.messaging['456'].flow.after-=2000;
 await receive('yes','1',Date.now());
 workspace.studio.rules[0].status='Paused';
 const flow=row.messaging['456'].flow;
 flow.due=flow.pending.due=Date.now()-1;
 await service.dispatch('owner','123');
 assert.equal(sent.length,0);
 assert.equal(row.wake_at,null);
 assert.equal(row.messaging['456'].flow,undefined);
});

function delivery(){
 const {workspace,row,api,mocks}=setup();
 const rule=workspace.studio.rules[0];
 rule.mode='Exact';rule.steps=[];
 row.rule_id=pilot.audienceKey(rule,true);
 const person={...model.blankPerson(),id:key,name:'test',handle:'test'};
 workspace.studio.people.push(person);
 const meta={comment:'22',media:'789',rule:rule.id,status:'Queued'};
 workspace.studio.threads=[{id:key,messages:[{side:'in',text:'book',time:Date.now(),instagram:meta}],unread:true,closed:false}];
 const job={comment_id:'22',account:'123',owner_id:'owner',sender:'456',media:'789',activation:row.armed_at,rule_key:row.rule_id,
  private_text:'hello',public_text:'check your DM',stage:'private',state:'waiting',attempts:0,due:new Date().toISOString(),created_at:new Date().toISOString(),status:'Queued',synced:true};
 const db=api.admin();
 let pause=0;
 const fake={rpc:async name=>({data:name==='delivery_context'?workspace.studio:name==='due_instagram_deliveries'?(['waiting','sending'].includes(job.state)&&Date.parse(job.due)<=Date.now()?[structuredClone(job)]:[]):pause}),
 from(name){
  if(name!=='instagram_outbox'){
   const q=db.from(name);
   q.or=()=>q;
   return q;
  }
  let update;
  const filters={};
  const query={select(){return this},update(v){update=v;return this},eq(k,v){filters[k]=v;return this},order(){return this},
   limit(){return {data:job.synced?[]:[structuredClone(job)]}},
   maybeSingle(){
    if(Object.entries(filters).some(([k,v])=>job[k]!==v))return {data:null};
    if(update.status&&update.status!==job.status)job.synced=false;
    Object.assign(job,update);return {data:structuredClone(job)};
   },then(resolve){resolve(query.maybeSingle())}};
  return query;
 }};
 api.admin=()=>fake;
 const out=load('lib/outbox', {...mocks,'./messaging':{}});
 return {...out,api,job,workspace,hold:n=>pause=n};
}
test('two competing workers only send once, retry only the throttled public stage',async()=>{
 const {api,drain,job,workspace}=delivery();
 const calls=[];
 api.graph=async(_,path)=>{
  calls.push(path);
  if(calls.length===2)throw new pilot.GraphFailure(429,{code:4},'180');
  return {message_id:'accepted',id:'ok'};
 };
 await Promise.all([drain(),drain()]);
 assert.deepEqual(calls,['123/messages','22/replies']);
 assert.equal(job.stage,'public');assert.equal(job.state,'waiting');
 assert.ok(Date.parse(job.due)-Date.now()>170000);
 job.due=new Date().toISOString();
 await drain();await drain();
 assert.deepEqual(calls,['123/messages','22/replies','22/replies']);
 assert.equal(job.state,'accepted');
 assert.equal(model.threadFor(workspace.studio,key).messages[0].instagram.status,'Both replies accepted');
});
test('unknown outcomes, permanent rejections and expired leases never repeat a private reply',async()=>{
 for(const mode of ['timeout','crash','denied','paused','edited','exhausted']){
  const {job,drain,api,hold,workspace}=delivery();
  if(mode==='crash')job.state='sending';
  if(mode==='paused')hold(300);
  if(mode==='edited')workspace.studio.rules[0].message='modified';
  if(mode==='exhausted')job.attempts=4;
  let count=0;
  api.graph=async()=>{
   count++;
   if(mode==='denied')throw new pilot.GraphFailure(403,{code:200});
   if(mode==='exhausted')throw new pilot.GraphFailure(429);
   throw Error('sensitive message');
  };
  await drain();await drain();
  assert.equal(count,['timeout','denied','exhausted'].includes(mode)?1:0);
  assert.equal(job.state,({crash:'uncertain',timeout:'uncertain',denied:'failed',paused:'waiting',edited:'cancelled',exhausted:'failed'})[mode]);
  assert.doesNotMatch(job.status,/sensitive/);
 }
});
test('inbox retries an explicit throttle once due, never a timeout',async()=>{
 const {api,service,receive,row}=setup();
 await receive('hi','1');
 let calls=0;
 api.graph=async()=>{if(++calls===1)throw new pilot.GraphFailure(429);return {message_id:'ok'}};
 await service.schedule('owner',key,'test',0,'abc');
 const job=row.messaging['456'].jobs[0];
 assert.equal(job.attempts,1);
 assert.ok(job.at>Date.now());
 job.at=Date.now();
 await service.dispatch('owner','123');
 assert.equal(calls,2);assert.equal(row.wake_at,null);
});

test('compact long inbox histories without dropping CRM or analytics records',()=>{
 const {service,workspace}=setup();
 const messages=Array.from({length:2000},(_,time)=>({time,side:'in',text:'test'}));
 const comment={side:'in',time:0,text:'test',instagram:{rule:'r',status:'Queued',comment:'42'}};
 workspace.studio.threads=[{id:key,messages:[comment,...messages]}];
 const archive=service.compactHistory(workspace.studio);
 assert.equal(archive.length,1980);
 assert.equal(archive.at(-1).message.time,1979);
 assert.equal(workspace.studio.threads[0].messages.length,21);
 assert.equal(workspace.studio.threads[0].messages[0],comment);
 assert.equal(service.compactHistory(workspace.studio).length,0);
});

test('onboarding recommends only eligible rules and handles paused, expired and disabled states',()=>{
 const {nextStep,accessAdvice}=load('app/studio/onboarding',{'./model':model});
 const info={state:'connected',enabled:true,live:0,username:'owner'};
 const rule={...model.templates[0],id:'abc&x',mode:'Exact',steps:[]};
 assert.equal(nextStep(info,[]).href,null);
 assert.equal(nextStep({...info,scheduled:1},[rule]).label,'Review schedule');
 assert.equal(nextStep({...info,state:'unavailable'},[rule]).label,'View saved replies');
 assert.equal(nextStep({...info,state:'disconnected'},[rule]).label,'Connect Instagram');
 assert.equal(nextStep(info,[rule]).href,'/dashboard/instagram?rule=abc%26x#activate');
 for(const patch of [{gate:true},{mode:'Contains'},{status:'Draft'},{trigger:'Direct message'},{keywords:''},{steps:[{}]}])
  assert.equal(nextStep(info,[{...rule,...patch}]).href,null);
 assert.equal(nextStep({...info,live:1},[rule]).done.every(Boolean),true);
 for(const state of ['expired','paused','disconnected','unknown','unavailable'])
  assert.equal(nextStep({...info,state,live:1},[rule]).done[3],false);
 assert.equal(nextStep({...info,enabled:false,live:1},[rule]).done[3],false);
 assert.match(accessAdvice(['instagram_manage_comments declined']),/allow access to comments/);
 assert.match(accessAdvice(['','Available','Matched','Not confirmed']),/subscription/);
 assert.match(accessAdvice(['','Available','Matched','Matched']),/unconfirmed/);
});
test('connection guide checks owner and exposes no server credentials',async()=>{
 const {api,workspace,row}=setup();
 const user={id:'owner'};
 api.canConnect=()=>true;
 const {connectionGuide}=load('lib/connectionGuide',{...common,'./pilot':api});
 assert.equal((await connectionGuide({id:'other'},workspace.studio)).state,'disconnected');
 row.username='example';
 const info=await connectionGuide(user,workspace.studio);
 assert.deepEqual(info,{username:'example',state:'connected',enabled:true,live:0});
 row.delivery_paused=true;
 assert.equal((await connectionGuide(user,workspace.studio)).state,'paused');
 row.expires_at=new Date(0).toISOString();
 assert.equal((await connectionGuide(user,workspace.studio)).state,'expired');
 api.canConnect=()=>false;
 assert.equal((await connectionGuide(user,workspace.studio)).state,'unavailable');
});
test('callback handles cancelled login, invalid state, profile selection and subscription failure',async()=>{
 for(const expected of ['cancelled','restart','none','multiple','subscription','connected']){
  const {api}=setup();
  api.canConnect=()=>true;api.callback=()=>'';api.env.NEXT_PUBLIC_SITE_URL='https://example.test';
  let saves=0;
  api.admin=()=>({from:()=>({upsert:async()=>{saves++;return {}}})});
  api.graph=async(t,path)=>{
   if(path.startsWith('me/'))return {data:expected==='none'?[]:expected==='multiple'?[{},{}]:[{id:'123',username:'test'}]};
   if(expected==='subscription')throw Error('offline');
   return {success:true};
  };
  const mocks={'next/headers':{cookies:async()=>({get:()=>({value:'owner.state'}),delete(){}})},'@/utils/supabase/server':{requireUser:async()=>({user:{id:'owner'}})},'@/lib/pilot':api,'@/lib/crypto':{encrypt:()=>''},'@/lib/renew':{},fetch:async()=>Response.json({access_token:'fake'})};
  const {GET}=load('app/dashboard/instagram/callback/route',mocks);
  const qs=expected==='cancelled'?'state=state&error=access_denied':expected==='restart'?'state=bad&code=test':'state=state&code=test';
  const result=await GET(new Request('https://example.test/?'+qs));
  assert.equal(new URL(result.headers.get('location')).searchParams.get('result'),expected);
  assert.equal(saves,['subscription','connected'].includes(expected)?1:0);
 }
});

test('live matching requires broad consent, checks exclusions, schedule and per-upload cooldown',()=>{
 const {workspace,row,now}=setup();
 const data=workspace.studio,rule=data.rules[0];
 Object.assign(rule,{mode:'Contains',keywords:'BOOK, price',exclude:'cancel, spam',cooldown:5,starts:now,ends:now+600000,reply:'Hi {{username}}',variants:['Sent','Done']});
 row.armed_at=new Date(now-10000).toISOString();
 const run=(text,at=now)=>pilot.match({...row,rule_id:pilot.audienceKey(rule,true)},'123',{id:'222',text,from:{id:'456',username:'alex'},media:{id:'789',media_product_type:'REELS'}},data,1,at);
 assert.equal(run('book'),undefined);
 rule.broad=true;
 assert.equal(run('book',now-1),undefined);
 assert.equal(run('price',now+600000),undefined);
 assert.equal(run('cancel book'),undefined);
 assert.equal(run('no match'),undefined);
 for(let i=0;i<20;i++)assert.ok(['Hi alex','Sent','Done'].includes(run('Tell me the PRICE please').reply));
 rule.mode='Any';rule.keywords='';
 assert.ok(run('Great!'));
 assert.equal(run('spam'),undefined);
 assert.equal(run('  '),undefined);
 data.people.push({...model.blankPerson(),id:key});
 data.threads=[{id:key,unread:false,closed:false,messages:[{side:'in',time:now,text:'Great!',instagram:{media:'789',rule:rule.id,comment:'1',status:'Queued'}}]}];
 assert.equal(run('new',now+299999),undefined);
 assert.ok(run('new',now+300000));
 delete rule.cooldown;
 assert.equal(run('new',now+300000),undefined);
});
test('invalid schedules, variations, cooldowns and snippets fail validation',()=>{
 const {workspace}=setup();
 const data=workspace.studio;
 for(const patch of [{starts:200,ends:199},{cooldown:-1},{cooldown:0},{cooldown:43201},{variants:Array(5).fill('test')},{variants:['']},{broad:1}])
  assert.equal(model.valid({...data,rules:[{...data.rules[0],...patch}]}),false);
 const snippet={id:'1',name:'Welcome',text:'Hi {{username}}'};
 assert.equal(model.valid({...data,snippets:[snippet]}),true);
 assert.equal(model.valid({...data,snippets:[snippet,snippet]}),false);
 assert.equal(model.valid({...data,snippets:[{...snippet,text:' '}]}),false);
});
test('team routing validates members and takeover suppresses queued comments even after resume',async()=>{
 const {job,drain,api,workspace}=delivery();
 let calls=0;
 api.graph=async()=>{calls++;return {message_id:'unexpected'}};
 const data=workspace.studio;
 data.control={plan:'Studio',members:[{id:'agent',name:'Agent',role:'Editor'},{id:'reader',name:'Reader',role:'Viewer'}]};
 assert.throws(()=>model.routeThread(data,key,{assign:'reader'},1));
 assert.throws(()=>model.routeThread(data,key,{assign:'missing'},1));
 const assigned=model.routeThread(data,key,{assign:'agent'},1);
 assert.equal(model.threadFor(assigned,key).assignee,'agent');
 assert.equal(model.threadFor(data,key).assignee,undefined);
 const manual=model.routeThread(assigned,key,{manual:true},Date.now());
 workspace.studio=model.routeThread(manual,key,{manual:false},Date.now());
 await drain();
 assert.equal(job.state,'cancelled');
 assert.equal(calls,0);
});
test('takeover stops automated steps and keeps manual DM replies available',async()=>{
 const {service,receive,row,workspace,sent}=setup();
 await receive('hello','1');
 workspace.studio=model.routeThread(workspace.studio,key,{manual:true},Date.now());
 row.messaging['456'].jobs=[{id:'old',text:'automation',at:Date.now(),source:{key:'old',after:1}}];
 await service.dispatch('owner','123');
 assert.equal(sent.length,0);
 await service.schedule('owner',key,'manual reply',0,'manual');
 assert.equal(sent.length,1);
 assert.equal(sent[0].message.text,'manual reply');
});

test('worker runs independent queues, backs off, recovers and stops',async()=>{
 const start=require('./instagram-worker.cjs');
 const env={SCHEDULER_SECRET:'a'.repeat(33),INSTAGRAM_WORKER_SECRET:'b'.repeat(33)};
 assert.throws(()=>start({...env,SCHEDULER_SECRET:env.INSTAGRAM_WORKER_SECRET}));
 const calls=[],timers=[];
 const stop=start(env,async(url,options)=>{
  calls.push({url,options});
  return {ok:calls.length>1,json:async()=>({processed:1,failed:0})};
 },(fn,delay)=>{timers.push({fn,delay});return {}});
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 await flush();
 assert.equal(calls.length,2);
 assert.equal(calls[0].options.redirect,'error');
 assert.equal(calls[1].options.headers.Authorization,'Bearer '+env.SCHEDULER_SECRET);
 assert.ok(timers.some(x=>x.delay===60000));
 timers.find(x=>x.delay===30000).fn();await flush();
 assert.equal(timers.at(-1).delay,15000);
 stop();timers.at(-1).fn();await flush();
 assert.equal(calls.length,3);
});
