const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const ts=require('typescript');
function load(file){
 const out={};
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('exports','require',js)(out,p=>p==='server-only'?{}:p==='../preflight.cjs'?require('./preflight.cjs'):p==='../app/studio/model'||p==='./model'?model:require(p));
 return out;
}
const model=load('app/studio/model.ts');
const {match,signed}=load('lib/pilot.ts');
test('diagnostics match the connected asset and filter provider errors',async()=>{
 const {checkAccess,GraphFailure}=load('lib/pilot.ts');
 const results=await checkAccess('neverprint','123',async(token,path,body)=>{
  assert.equal(body,undefined);
  if(path.startsWith('me/assigned_'))return {data:[{id:'123'}]};
  if(path.includes('conversations?platform'))throw new GraphFailure(403,{code:200,message:'Requires pages_messaging permission for neverprint 123456',error_user_msg:'Account blocked alice@example.org',fbtrace_id:'A1234567890'});
  return {data:[]};
 });
 assert.equal(results[2],'Matched');
 assert.equal(results[4],'Available');
 assert.match(results[1],/requires pages_messaging permission/);
 assert.match(results[1],/Trace A1234567890/);
 assert.doesNotMatch(results.join(' '),/neverprint|alice|example|123456 /);
});
test('reconnect and expired probes require a new tester comment',()=>{
 const {freshProbe}=load('lib/pilot.ts');
 const probe={probe_id:'123',probe_media:'456',probe_time:new Date(0).toISOString()};
 assert.equal(freshProbe(probe,599999),true);
 assert.equal(freshProbe(probe,600000),false);
 assert.equal(freshProbe({...probe,probe_id:null},1),false);
 assert.equal(freshProbe({...probe,probe_time:null},1),false);
});
test('access checks never send messages or expose provider details',async()=>{
 const {checkAccess,GraphFailure}=load('lib/pilot.ts');
 const result=await checkAccess('private','123',async(token,path,body)=>{
  assert.equal(body,undefined);
  if(path==='me/permissions')return {data:[{permission:'instagram_basic',status:'granted'},{permission:'instagram_manage_comments',status:'private'}]};
  throw new GraphFailure(403,{code:200,message:'private'});
 });
 assert.match(result[0],/instagram_basic granted/);
 assert.match(result[1],/403/);
 assert.doesNotMatch(result.join(' '),/private/i);
});
test('Instagram events preserve CRM edits, deduplicate comments and keep simulation totals separate',()=>{
 const {captureComment,instagramReport}=load('app/studio/instagramEvents.ts');
 const data={...model.sampleData(1000000000000),sample:false};
 const event={id:'101',text:'book',from:{id:'456',username:'pilot'}};
 const first=captureComment(data,'123',event,'book',10,'Capture only');
 assert.ok(model.valid(first));
 assert.equal(first.people.length,data.people.length+1);
 first.people[0].notes='Keep';
 assert.equal(captureComment(first,'123',event,'book',11,'Capture only'),first);
 const second=captureComment(first,'123',{...event,id:'102'},'book',15,'Private reply accepted');
 assert.equal(second.people[0].notes,'Keep');
 assert.equal(second.runs,data.runs);
 assert.equal(second.threads[0].messages.length,2);
 assert.deepEqual(instagramReport(second,0,20,'book'),{comments:2,contacts:1,accepted:1,captured:1});
 assert.equal(instagramReport(second,0,15,'').accepted,0);
 assert.equal(instagramReport(second,0,20,'other').comments,0);
});
test('signed event body must match exactly',()=>{
 const bytes=Buffer.from('sample');
 const header='sha256='+crypto.createHmac('sha256','example').update(bytes).digest('hex');
 assert.ok(signed(bytes,header,'example'));
 assert.ok(!signed(Buffer.from('changed'),header,'example'));
 assert.ok(!signed(bytes,'','example'));
});
test('only the selected owner, tester, media, time and workspace revision match',()=>{
 const now=Date.now();
 const account={instagram_id:'123',tester_id:'456',media_id:'789',rule_id:'book',revision:4,armed_at:new Date(now-1).toISOString(),expires_at:new Date(now+7200000).toISOString()};
 const event={id:'42',text:'book',from:{id:'456',username:'tester'},media:{id:'789',media_product_type:'REELS'}};
 const data={...model.sampleData(now),sample:false};
 const run=(changes={},input={},time=now)=>match({...account,...changes},'123',{...event,...input},data,4,time);
 assert.match(run().message,/tester/);
 for(const change of [{instagram_id:'222'},{tester_id:'555'},{media_id:'111'},{revision:3},{armed_at:null},{expires_at:'invalid'}])assert.equal(run(change),undefined);
 assert.equal(run({},{},now+3600000),undefined);
 assert.equal(run({},{parent_id:'11'}),undefined);
 assert.equal(run({},{text:'cancel booking'}),undefined);
 data.sample=true;
 assert.equal(run(),undefined);
});

test('Instagram pilot uses a server-only secret and restricts account operations to its owner',()=>{
 const pilot=load('lib/pilot.ts');
 const check=require('./preflight.cjs');
 const e={NEXT_PUBLIC_SITE_URL:'https://app.example.org',PILOT_SUPABASE_URL:'https://example.supabase.co',PILOT_SUPABASE_ANON_KEY:'sb_publishable_'+'x'.repeat(25),NEXT_PUBLIC_CONTACT_EMAIL:'pilot@example.org',OPERATOR_NAME:'Test',
 INSTAGRAM_PILOT_OWNER_EMAIL:'owner@example.org',INSTAGRAM_PILOT_ENABLED:'true',INSTAGRAM_SUPABASE_SECRET_KEY:'sb_secret_'+'s'.repeat(32),META_APP_ID:'123',META_CONFIG_ID:'456',META_GRAPH_VERSION:'v27.0',META_APP_SECRET:'a'.repeat(32),META_VERIFY_TOKEN:'b'.repeat(32),ENCRYPTION_KEY:'c'.repeat(32)};
 pilot.env=e;
 assert.deepEqual(check(e),[]);
 assert.ok(pilot.ready());
 assert.ok(pilot.pilotOwner('Owner@example.org'));
 assert.ok(!pilot.pilotOwner('someone@example.org'));
 const client={email:'someone@example.org',email_confirmed_at:'confirmed'};
 assert.equal(pilot.canConnect(client),false);
 pilot.env={...e,INSTAGRAM_CLIENT_ONBOARDING:'true'};
 assert.ok(pilot.canConnect(client));
 assert.equal(pilot.canConnect({...client,is_anonymous:true}),false);
 assert.equal(pilot.canConnect({email:client.email}),false);
 for(const change of [{CONTEXT:'deploy-preview'},{INSTAGRAM_SUPABASE_SECRET_KEY:e.PILOT_SUPABASE_ANON_KEY},{INSTAGRAM_SUPABASE_SECRET_KEY:''},{SUPABASE_SERVICE_ROLE_KEY:'legacy'},{SCHEDULER_SECRET:'worker'},{NEXT_PUBLIC_KEY:e.INSTAGRAM_SUPABASE_SECRET_KEY},{META_VERIFY_TOKEN:e.ENCRYPTION_KEY},{PILOT_SUPABASE_URL:'https://example.invalid'},{INSTAGRAM_PILOT_OWNER_EMAIL:''}]){
  pilot.env={...e,...change};
  assert.equal(pilot.ready(),false);
  assert.throws(()=>pilot.admin(),/not configured/);
 }
});

test('reel pilot rejects near matches and keeps duplicate deliveries out of CRM and analytics',()=>{
 const {captureComment,instagramReport}=load('app/studio/instagramEvents.ts');
 const now=Date.now();
 const data={...model.sampleData(now),sample:false};
 const rule=data.rules.find(r=>r.id==='book');
 Object.assign(rule,{mode:'Exact',keywords:'LDTEST42'});
 const account={instagram_id:'123',tester_id:'456',media_id:'789',rule_id:'book',revision:4,armed_at:new Date(now-1).toISOString(),expires_at:new Date(now+7200000).toISOString()};
 const event={id:'222',text:'LDTEST42',from:{id:'456',username:'tester'},media:{id:'789',media_product_type:'REELS'}};
 const run=input=>match(account,'123',{...event,...input},data,4,now);
 assert.ok(run({}));
 for(const text of ['LDTEST420','please LDTEST42','LINKDROP TEST',''])assert.equal(run({text}),undefined);
 assert.equal(run({media:{...event.media,media_product_type:'FEED'}}),undefined);
 const first=captureComment(data,'123',event,'book',now,'Capture only');
 for(let i=0;i<1000;i++)assert.equal(captureComment(first,'123',event,'book',now+i,'Capture only'),first);
 assert.deepEqual(instagramReport(first,now-1,now+1,'book'),{comments:1,contacts:1,captured:1,accepted:0});
});

test('all commenters share an exact rule but each sender gets only one reply per window',()=>{
 const {audienceKey}=load('lib/pilot.ts');
 const {captureComment}=load('app/studio/instagramEvents.ts');
 const now=Date.now();
 const data={...model.sampleData(now),sample:false};
 const rule=data.rules.find(r=>r.id==='book');
 Object.assign(rule,{mode:'Exact',keywords:'LDTEST42'});
 const c={instagram_id:'123',tester_id:null,media_id:'789',rule_id:audienceKey(rule),revision:4,armed_at:new Date(now-100).toISOString(),expires_at:new Date(now+7200000).toISOString()};
 const event={id:'222',text:'ldtest42',from:{id:'456',username:'first'},media:{id:'789',media_product_type:'REELS'}};
 const run=(d,e={},time=now)=>match(c,'123',{...event,...e},d,9,time);
 assert.ok(run(data));
 const next=captureComment(data,'123',event,'book',now,'Both replies accepted');
 assert.equal(run(next,{id:'223'}),undefined);
 assert.ok(run(next,{id:'224',from:{id:'457',username:'second'}}));
 for(const e of [{from:{id:'123'}},{from:{}},{parent_id:'1'},{media:{...event.media,id:'888'}},{text:'LDTEST42 extra'}])assert.equal(run(data,e),undefined);
 assert.equal(run(data,{},now+3600000),undefined);
 c.rule_id=audienceKey(rule,true);
 assert.ok(run(data,{},now+3600001));
 assert.equal(run(next,{id:'225'},now+3600001),undefined);
 assert.equal(run(data,{},now+7200000),undefined);
 assert.equal(match(c,'999',event,data,9,now),undefined);
 rule.message='changed';
 assert.equal(run(data),undefined);
 rule.mode='Any';
 c.rule_id=audienceKey(rule);
 assert.equal(run(data),undefined);
});

test('webhook handles multiple commenters, retries and private reply rejection in one batch',async()=>{
 const pilot=load('lib/pilot.ts');
 const now=Date.now();
 const studio={...model.sampleData(now),sample:false};
 const rule=studio.rules.find(r=>r.id==='book');
 Object.assign(rule,{mode:'Exact',keywords:'LDTEST42'});
 const connection={owner_id:'owner',instagram_id:'123',media_id:'789',rule_id:pilot.audienceKey(rule,true),armed_at:new Date(now-7200000).toISOString(),expires_at:new Date(now+3600000).toISOString()};
 const workspace={owner_id:'owner',studio,revision:8};
 const receipts=new Map(),calls=[];
 function from(name){
  const filters={};
  let update;
  const query={
   select(){return query},eq(k,v){filters[k]=v;return query},gt(){return query},
   insert(row){if(receipts.has(row.comment_id))return {error:{code:'23505'}};receipts.set(row.comment_id,row);return {}},
   update(values){update=values;return query},
   maybeSingle(){
    const row=name==='workspaces'?workspace:connection;
    if(Object.entries(filters).some(([k,v])=>row[k]!==v))return {data:null};
    if(update){Object.assign(row,structuredClone(update));if(name==='workspaces')row.revision++}
    return {data:structuredClone(row)};
   },
   then(resolve){Object.assign(receipts.get(filters.comment_id),update);resolve({})}
  };
  return query;
 }
 const mocks={
  '@/lib/pilot':{...pilot,ready:()=>true,signed:()=>true,admin:()=>({from}),env:{INSTAGRAM_PILOT_SEND:'true'},
   graph:async(_,path,body)=>{calls.push([path,body.recipient?.comment_id]);if(body.recipient?.comment_id==='4')throw new pilot.GraphFailure(403,{code:10,error_subcode:123,message:'secret'});return {message_id:'accepted',id:'reply'}}},
  '@/lib/crypto':{decrypt:()=>''},'@/app/studio/model':model,'@/app/studio/instagramEvents':load('app/studio/instagramEvents.ts')
 };
 const route={};
 const src=fs.readFileSync('app/api/instagram/route.ts','utf8');
 new Function('exports','require',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(route,p=>mocks[p]);
 const changes=['456','456','457','458'].map((id,i)=>({field:'comments',value:{id:String(i+1),from:{id,username:'person'+id},text:'ldtest42',media:{id:'789',media_product_type:'REELS'}}}));
 const post=()=>route.POST(new Request('https://example.invalid',{method:'POST',body:JSON.stringify({object:'instagram',entry:[{id:'123',changes}]})}));
 assert.equal((await post()).status,200);
 assert.equal((await post()).status,200);
 assert.deepEqual(calls.map(([path,id])=>id||path),['1','1/replies','3','3/replies','4']);
 assert.equal(receipts.get('4').status,'Delivery unconfirmed · Meta HTTP 403 · code 10/123');
 assert.equal(receipts.size,3);
 assert.ok(connection.armed_at);
 // Preserve a legacy reel, reuse its rule on another reel, and add a feed post.
 const feed={...rule,id:'feed-test',trigger:'Post comment',keywords:'PRICE'};
 workspace.studio.rules.push(feed);
 const legacy=pilot.grants(connection);
 const grants=[...legacy,{...legacy[0],media_id:'790'},{...legacy[0],media_id:'791',rule_id:pilot.audienceKey(feed,true)}];
 Object.assign(connection,pilot.grantUpdate(grants,connection.armed_at));
 const comment=(id,media,text='LDTEST42',kind='REELS',sender='456')=>({field:'comments',value:{id,from:{id:sender,username:'person'+sender},text,media:{id:media,media_product_type:kind}}});
 changes.splice(0,changes.length,comment('5','789'),comment('6','790'),comment('7','791','PRICE','FEED'),comment('8','792'),comment('9','790'));
 calls.length=0;
 await post();
 assert.deepEqual(calls.map(([path,id])=>id||path),['6','6/replies','7','7/replies']);
 Object.assign(connection,pilot.grantUpdate(pilot.grants(connection).filter(g=>g.media_id!=='790'),connection.armed_at));
 changes.splice(0,changes.length,comment('10','790','LDTEST42','REELS','888'),comment('11','789','LDTEST42','REELS','888'));
 calls.length=0;
 await post();
 assert.deepEqual(calls.map(([path,id])=>id||path),['11','11/replies']);
 assert.equal(pilot.grants({...connection,armed_at:null}).length,0);
 assert.deepEqual(pilot.grants({...connection,rule_id:'uploads:v1:broken'}),[]);
 const config=mocks['@/lib/pilot'];
 config.env.INSTAGRAM_OUTBOX='true';
 connection.message_version=0;
 const queued=[];
 let conflicts=1,unavailable=true;
 config.admin=()=>({from,async rpc(name,args){
  assert.equal(name,'queue_instagram_comment');
  if(unavailable)return {error:{code:'offline'}};
  if(conflicts-->0)return {data:'conflict'};
  queued.push(args);
  workspace.studio=args.p_studio;
  workspace.revision++;
  return {data:'queued'};
 }});
 calls.length=0;
 changes.splice(0,changes.length,comment('12','789','LDTEST42','REELS','909'));
 assert.equal((await post()).status,503);
 unavailable=false;
 assert.equal((await post()).status,200);
 assert.equal((await post()).status,200);
 assert.equal(queued.length,1);
 assert.equal(queued[0].p_sender,'909');
 assert.equal(queued[0].p_owner,'owner');
 assert.equal(queued[0].p_id,'12');
 assert.equal(calls.length,0);
 assert.equal((await route.POST(new Request('https://example.invalid',{method:'POST',body:'x'.repeat(1048577)}))).status,413);

});

test('Meta denial distinguishes role restrictions without storing private provider text',()=>{
 const {GraphFailure}=load('lib/pilot.ts');
 const denied=new GraphFailure(403,{code:200,message:'App does not have Advanced Access to instagram_manage_messages permission, and recipient user does not have role on app. PRIVATE'});
 assert.equal(denied.denied,true);
 assert.match(denied.message,/Recipient needs an app role/);
 assert.doesNotMatch(denied.message,/PRIVATE/);
 assert.match(new GraphFailure(403,{code:200,message:'unknown'}).message,/Permission denied/);
 assert.equal(new GraphFailure(500,{code:200}).denied,false);
});

test('Scale campaign stores 8000 matches across 2000 contacts and deduplicates replay',async t=>{
 const {captureComment,instagramReport}=load('app/studio/instagramEvents.ts');
 let data=model.empty(model.sampleData(1).profile);
 const event=n=>({id:String(10000000000000000n+BigInt(n)),from:{id:String(10000000000000000n+BigInt(n%2000)),username:'creator_'+(n%2000)},text:'GUIDE please 📚',media:{id:'18123456789012345'}});
 const rule={...model.sampleData(1).rules.find(r=>r.id==='book'),id:'campaign-001',mode:'Exact',keywords:'GUIDE'};
 const config={...data,sample:false,rules:[rule]};
 const account={instagram_id:'12345678901234567',media_id:'18123456789012345',rule_id:load('lib/pilot.ts').audienceKey(rule,true),armed_at:new Date(0).toISOString(),expires_at:new Date(90000).toISOString()};
 data=config;
 for(let n=0;n<8000;n++){
  const input=event(n);
  input.text='GUIDE';
  input.media.id=String(18123456789012345n+BigInt(Math.floor(n/2000)));
  input.media.media_product_type='REELS';
  const plan=match({...account,media_id:input.media.id},account.instagram_id,input,data,1,n+1);
  assert.ok(plan?.message&&plan.reply);
  data=captureComment(data,account.instagram_id,input,rule.id,n+1,'Queued');
 }
 assert.ok(!match(account,account.instagram_id,{...event(8000),text:'GUIDE',media:{id:account.media_id,media_product_type:'REELS'}},data,1,8001));

 assert.equal(model.valid(data),true);
 assert.equal(captureComment(data,'12345678901234567',event(0),'campaign-001',9001,'Queued'),data);
 assert.deepEqual(instagramReport(data,0,9000,''),{comments:8000,contacts:2000,accepted:0,captured:0});
 const raw=JSON.stringify(data);
 t.diagnostic('Workspace bytes '+Buffer.byteLength(raw));
 assert.ok(Buffer.byteLength(raw)>700000&&Buffer.byteLength(raw)<model.WORKSPACE_BYTES);
 const db=await require('./platform-local.cjs')();t.after(()=>db.close());
 await db.exec("reset role");
 const id=(await db.query("select owner_id from workspaces where name='Kite Social'")).rows[0].owner_id;
 await db.query("insert into instagram_receipts(comment_id,owner_id) select 'bulk'||n,$1 from generate_series(1,8000) n",[id]);
 await assert.rejects(db.query("insert into instagram_receipts(comment_id,owner_id) values('overflow',$1)",[id]),{code:'LD001'});
 await db.exec("set role authenticated; set test.uid='"+id+"'");
 data.control={plan:'Agency',members:[]};
 await db.query('update workspaces set studio=$1 where owner_id=$2',[JSON.stringify(data),id]);
 const read=(await db.query('select studio from workspaces where owner_id=$1',[id])).rows[0].studio;
 assert.equal(instagramReport(read,0,9000,'').comments,8000);
});
