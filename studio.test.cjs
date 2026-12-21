const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const api={};
const code=ts.transpileModule(fs.readFileSync('app/studio/model.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
new Function('exports',code)(api);
const {templates,sampleData,valid,empty,record,evaluate,csv}=api;
test('matching, exclusion, verification and paused rules',()=>{
 const [book,guide,,story]=templates;
 assert.equal(evaluate(book,'BOOK now',false),'Sent');
 assert.equal(evaluate(book,'cancel booking',true),'Skipped');
 assert.equal(evaluate(guide,'guide please',true),'Skipped');
 assert.equal(evaluate(guide,' GUIDE ',false),'Waiting');
 assert.throws(()=>record(sampleData(1),story,'a','hello',true,false,1,'id'));
});
test('test results update one contact and only count delivered clicks',()=>{
 let data=empty(sampleData(Date.now()).profile);
 const run=(text,following)=>data=record(data,templates[1],'@MAYA',text,following,true,Date.now(),'id'+data.runs.length);
 run('skip',true);
 assert.equal(data.people.length,0);
 run('guide',false);
 assert.equal(data.runs[0].clicked,false);
 data.people[0].notes='call';
 run('GUIDE',true);
 assert.equal(data.people.length,1);
 assert.equal(data.people[0].notes,'call');
 assert.equal(data.people[0].tags,'Guide');
 assert.equal(data.runs[0].clicked,true);
 assert.ok(valid(JSON.parse(JSON.stringify(data))));
 assert.ok(!valid({...data,rules:[{...templates[0],url:'javascript:alert(1)'}]}));
 assert.ok(csv([{...data.people[0],name:'=test'}]).includes("'=test"));
});

function simulate(i=0,steps){
 const rule={...api.starter(templates[i]),id:'demo',status:'Active'};
 if(steps)rule.steps=steps;
 const data={...empty(sampleData(1).profile),rules:[rule]};
 return record(data,rule,'alex',rule.keywords.split(',')[0]||'hello',true,false,100,'lead');
}
const answer=(d,text)=>api.interact(d,'lead','in',text,200);
const reload=d=>JSON.parse(JSON.stringify(d));
test('booking paths, invalid input, persisted state and handoff',()=>{
 const a=simulate();
 assert.ok(valid(reload(a)));
 const no=answer(a,'no');
 assert.equal(no.threads[0].pending,undefined);
 const yes=answer(reload(a),'YES');
 assert.throws(()=>answer(yes,'bad number'));
 assert.equal(yes.people[0].phone,'');
 const done=answer(yes,'+1 555 010 0000');
 assert.equal(done.people[0].stage,'Qualified');
 assert.ok(done.threads[0].unread);
 assert.equal(done.threads[0].messages.at(-1).side,'note');
 assert.equal(api.score(done.people[0],done),55);
 assert.equal(done.threads[0].pending,undefined);
});
test('email capture, tags, template safety and pause',()=>{
 const d=simulate(1);
 assert.throws(()=>answer(d,'not an email'));
 const s=answer(d,'example@example.invalid');
 assert.equal(s.people[0].email,'example@example.invalid');
 assert.ok(s.people[0].tags.includes('Newsletter'));
 assert.ok(s.threads[0].messages.at(-1).text.includes('alex'));
 d.rules[0].status='Paused';
 assert.throws(()=>answer(d,'example@example.invalid'));
 assert.equal(valid({...d,library:[{...templates[1],steps:[null]}]}),false);
});
test('delay, operator control and notes',()=>{
 const d=simulate(2);
 assert.throws(()=>api.interact(d,'lead','resume','',150));
 const advanced=api.interact(d,'lead','resume','',1800100);
 assert.equal(advanced.threads[0].pending.index,1);
 const note=api.interact(advanced,'lead','note','private',1800101);
 assert.equal(note.threads[0].pending.index,1);
 const finished=answer(note,'premium');
 assert.equal(finished.people[0].stage,'Interested');
 assert.ok(finished.threads[0].messages.at(-1).text.includes('premium'));
 for(const action of ['stop','out','close'])assert.equal(api.interact(d,'lead',action,'manual',201).threads[0].pending,undefined);
 assert.throws(()=>api.interact(d,'missing','in','hello',1));
});
test('branch routing, cycles, invalid delays, pending conflict and isolation',()=>{
 const steps=[{id:'a',kind:'Ask',value:'VIP?'},{id:'b',kind:'Branch',value:'yes',otherwise:'d'},{id:'c',kind:'Tag',value:'VIP'},{id:'d',kind:'Message',value:'Thanks'}];
 const a=simulate(0,steps);
 assert.throws(()=>record(a,a.rules[0],'alex','book',true,false,101,'other'));
 const b=record(a,a.rules[0],'bob','book',true,false,101,'other');
 const done=answer(b,'no');
 assert.equal(api.threadFor(done,'other').pending.index,0);
 assert.equal(api.threadFor(done,'lead').messages.at(-1).text,'Thanks');
 assert.ok(!done.people.find(p=>p.id==='lead').tags.includes('VIP'));
 steps[1].otherwise='a';
 assert.ok(api.flowError(steps));
 assert.ok(api.flowError([{id:'f',kind:'Delay',value:'-10'}]));
});

test('render the editor, inbox, template gallery and CRM pipeline with a persisted flow',()=>{
 const React=require('react');
 const {renderToStaticMarkup}=require('react-dom/server');
 const modules={'./model':api};
 for(const component of ['Overview','Flow','DeliveryOptions','Forms','LiveComposer','Desk']){
  const source=fs.readFileSync('app/studio/'+component+'.tsx','utf8');
  const compiled=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const result={};
  new Function('exports','require',compiled)(result,p=>modules[p]||require(p));
  modules['./'+component]=result;
 }
 const data=reload(simulate());
 data.library=[{...data.rules[0],name:'Personal recipe'}];
 const render=(component,props)=>renderToStaticMarkup(React.createElement(component,props));
 const {Inbox,Pipeline,Library}=modules['./Desk'];
 const flow=render(modules['./Forms'].Builder,{rule:data.rules[0]});
 assert.match(flow,/Conversation flow/);
 assert.match(flow,/draggable="true"/);
 assert.match(flow,/Branch/);
 assert.match(render(Inbox,{data,focus:'lead'}),/Would you like a callback/);
 assert.match(render(Pipeline,{data,people:data.people}),/Stage for alex/);
 assert.match(render(Library,{data}),/Personal recipe/);
 const input=answer(data,'<script>alert(1)</script>');
 assert.doesNotMatch(render(Inbox,{data:input,focus:'lead'}),/<script>/);
});
test('validate all templates and run the story handoff',()=>{
 for(const rule of templates)assert.equal(api.flowError(api.starter(rule).steps),'');
 const d=answer(simulate(3),'custom design');
 assert.equal(d.threads[0].messages.at(-1).text,'Customer asked about custom design');
 assert.equal(api.interact(d,'lead','read','',201).threads[0].unread,false);
 assert.equal(api.interact(d,'lead','close','',201).threads[0].closed,true);
 assert.equal(valid({...d,threads:[{...d.threads[0],id:'orphan'}]}),false);
});

const authz={};
new Function('exports',ts.transpileModule(fs.readFileSync('app/studio/access.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(authz);
test('workspace permissions, plan limits and safe downgrades',()=>{
 const a={rules:[],jobs:[],people:[]};
 const b={...a,people:Array(101).fill({})};
 const c={...b,control:{plan:'Studio',members:[]}};
 const check=authz.permissionError;
 assert.match(check(a,b,'Owner'),/100 available/);
 assert.equal(check(a,c,'Owner'),'');
 assert.match(check(c,b,'Owner'),/100 available/);
 assert.match(check(a,c,'Manager'),/owner/);
 assert.match(check(a,a,'Viewer'),/Read-only/);
 assert.match(check(a,a),/Read-only/);
 assert.match(check(a,{...a,profile:{}},'Editor'),/managers/);
 assert.equal(authz.validControl({plan:'Unknown',members:[]}),false);
});

test('admin summary renders and quotas include the owner',()=>{
 const admin={};
 const out=ts.transpileModule(fs.readFileSync('app/studio/Admin.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('exports','require',out)(admin,p=>p==='./model'?api:p==='./Billing'?{displayPlan:p=>p}:p==='./access'?authz:p.endsWith('.css')?{}:require(p));
 const data={rules:Array(4).fill({status:'Active'}),people:[],jobs:Array(11).fill({status:'Scheduled'}),control:{plan:'Free',members:[{},{}]}};
 const msg=authz.quotaError(data,'Free');
 for(const label of ['Active automations','Scheduled follow-ups','Team seats'])assert.ok(msg.includes(label));
 const html=require('react-dom/server').renderToStaticMarkup(require('react').createElement(admin.Admin,{data,role:'Owner',local:true,owner:'demo'}));
 assert.match(html,/View team/);
 assert.match(html,/Active automations/);
});

test('plan finder checks each limit and declines excess demand',()=>{
 assert.equal(authz.bestPlan(100,100,3,2),'Free');
 assert.equal(authz.bestPlan(101,1,1,1),'Studio');
 assert.equal(authz.bestPlan(50,501,1,1),'Agency');
 assert.equal(authz.bestPlan(50,1,16,1),'Agency');
 assert.equal(authz.bestPlan(1,1,1,16),undefined);
});
