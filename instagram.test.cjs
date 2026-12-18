const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const ts=require('typescript');
function load(file){
 const out={};
 const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('exports','require',js)(out,p=>p==='../app/studio/model'?model:require(p));
 return out;
}
const model=load('app/studio/model.ts');
const {match,signed}=load('lib/pilot.ts');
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
