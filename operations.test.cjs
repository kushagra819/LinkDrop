const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const modules={};
for(const file of ['model','operations','instagramEvents','Overview','Reports']){
 const code=fs.readFileSync('app/studio/'+file+(file[0].toUpperCase()===file[0]?'.tsx':'.ts'),'utf8');
 const out=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}});
 const api={};
 new Function('exports','require',out.outputText)(api,p=>p.endsWith('.css')?{}:modules[p]||require(p));
 modules['./'+file]=api;
}
const {sampleData,csv,valid,starter,templates,record,empty}=modules['./model'];
const {parseCSV,report,notices,processDue}=modules['./operations'];
const now=Date.now();
const d=sampleData(now);
const contact=d.people[0].id;
function scheduled(){return {...d,jobs:[{id:'1',contact,body:'Hello {{username}}',at:now,status:'Scheduled'}]}}
test('CSV quoted multiline round trip, duplicate detection, Unicode and spreadsheet escaping',()=>{
 const p={...d.people[0],name:'A, "B"',phone:'+91 0123456789',notes:'=test\nLine 2',tags:'VIP, ग्राहक'};
 const text=csv([p,p]);
 assert.ok(text.includes("'=test"));
 const preview=parseCSV('\uFEFF'+text,[],now);
 assert.equal(preview.people.length,1);
 for(const k of ['phone','tags','name','notes'])assert.equal(preview.people[0][k],p[k]);
 assert.equal(preview.issues.length,1);
 assert.equal(parseCSV(text,[p],now).people.length,0);
});
test('CSV rejects malformed files and flags bad dates, handles and email',()=>{
 for(const source of ['Name\nJohn','handle,handle\na,b','handle\n"abc','handle\nabc"x','a'.repeat(500001)])assert.throws(()=>parseCSV(source,[],now));
 const rows=parseCSV('Handle,Email,Follow up\n@a,bad,\nb,,2025-02-29\n../x,,\n@A,,2024-02-29',[],now);
 assert.equal(rows.issues.length,3);assert.equal(rows.people[0].handle,'a');
});
test('follow-ups survive reload, run once, notify and respect closure',()=>{
 const data=scheduled();
 assert.ok(valid(data));assert.equal(processDue(data,now-1),data);
 const next=processDue(JSON.parse(JSON.stringify(data)),now);
 assert.equal(next.threads[0].messages[0].text,'Hello anya.rao');
 assert.equal(processDue(next,now+100),next);
 const first=notices(next,now)[0];
 assert.equal(first.read,false);
 assert.equal(notices({...next,seen:[first.id]},now)[0].read,true);
 const closed=scheduled();closed.people=closed.people.map(p=>({...p,stage:'Closed'}));
 assert.equal(processDue(closed,now).jobs[0].status,'Cancelled');
 assert.equal(valid({...data,jobs:[...data.jobs,...data.jobs]}),false);
});
test('delay and scheduled message preserve the question awaiting an answer',()=>{
 const rule={...starter(templates[2]),id:'a',status:'Active'};
 const data=record({...empty(d.profile),rules:[rule]},rule,'alex','price',false,false,now,contact);
 const next=processDue({...data,jobs:scheduled().jobs},now+1800000);
 assert.equal(next.threads[0].pending.index,1);
 assert.equal(next.jobs[0].status,'Completed');
 assert.equal(processDue(next,now+1900000),next);
});
test('report excludes end boundary and counts unique reached contacts',()=>{
 const data={...d,runs:[0,1,2].map((i)=>({rule:'a',time:i,person:'p',outcome:'Sent',clicked:!i}))};
 const r=report(data,0,2,'a');
 assert.equal(r.sent,2);assert.equal(r.unique,1);assert.equal(r.rate,50);
 assert.equal(report(data,0,3,'b').rate,0);
});
test('new panels render current records',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 for(const [component,expected] of Object.entries({Reports:'Campaign comparison',Schedule:'Hello {{username}}',Center:'Mark all read',Importer:'Choose CSV'})){
  const html=renderToStaticMarkup(React.createElement(modules['./Reports'][component],{data:scheduled(),now}));
  assert.ok(html.includes(expected),component);
 }
});
