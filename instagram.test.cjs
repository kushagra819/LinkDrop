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
