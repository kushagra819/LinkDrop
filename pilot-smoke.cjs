// Run after npm run build. Local synthetic Auth responses only.
const http=require('node:http');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const user={id:'00000000-0000-4000-8000-000000000001',email:'owner@example.invalid',email_confirmed_at:new Date().toISOString(),aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
let db;
const googleCodes=new Map();
const googleUser={...user,app_metadata:{provider:'google',providers:['google']}};
let requests=0,challenge,updates=0;
const resetCode='synthetic-recovery-code-1234';
const auth=http.createServer(async(req,res)=>{
  res.setHeader('Content-Type','application/json');
  if(req.headers.authorization==='Bearer mock-service'&&req.url==='/rest/v1/rpc/claim_due_work')return res.end('[]');
  if(req.headers.authorization==='Bearer mock-service'&&req.url.startsWith('/rest/v1/workspaces')){
    if(req.method==='GET')return res.end('[]');
  }
  if(req.url.startsWith('/auth/v1/authorize?')){
    const params=new URL(req.url,'http://localhost').searchParams;
    if(params.get('provider')!=='google'||params.get('redirect_to')!=='http://127.0.0.1:39841/auth/google'||!params.get('code_challenge')){
      res.writeHead(400);return res.end('{}');
    }
    const code=crypto.randomUUID();
    googleCodes.set(code,params.get('code_challenge'));
    res.writeHead(302,{Location:'http://127.0.0.1:39841/auth/google?code='+code});
    return res.end();
  }
  if(req.url.startsWith('/auth/v1/recover')){
    let body='';
    for await(const chunk of req)body+=chunk;
    challenge=JSON.parse(body).code_challenge;
    assert.equal(new URL(req.url,'http://localhost').searchParams.get('redirect_to'),'http://127.0.0.1:39841/recover');
    requests++;
    return res.end('{}');
  }
  if(req.url.startsWith('/auth/v1/token?grant_type=pkce')){
    let body='';
    for await(const chunk of req)body+=chunk;
    const {auth_code,code_verifier}=JSON.parse(body);
    if(googleCodes.has(auth_code)&&code_verifier&&require('node:crypto').createHash('sha256').update(code_verifier).digest('base64url')===googleCodes.get(auth_code)){
      googleCodes.delete(auth_code);
      return res.end(JSON.stringify({user:googleUser,access_token:'fake-google',refresh_token:'sample-refresh',token_type:'bearer',expires_in:3600}));
    }
    if(auth_code===resetCode&&require('node:crypto').createHash('sha256').update(code_verifier).digest('base64url')===challenge)
      return res.end(JSON.stringify({user,access_token:'synthetic-token',refresh_token:'sample-refresh',token_type:'bearer',expires_in:3600}));
  }
  if(req.url.startsWith('/auth/v1/token?grant_type=password')){
    let body='';
    for await(const chunk of req) body+=chunk;
    if(JSON.parse(body).password==='sample-pass'){
      return res.end(JSON.stringify({user,access_token:'synthetic-token',refresh_token:'sample-refresh',token_type:'bearer',expires_in:3600}));
    }
  }
  if(req.headers.authorization==='Bearer fake-google'&&req.url==='/auth/v1/user')return res.end(JSON.stringify(googleUser));
  if(['Bearer synthetic-token','Bearer fake-google'].includes(req.headers.authorization)){
    if(req.url==='/auth/v1/user'&&req.method==='PUT')updates++;
    if(req.url==='/auth/v1/user')return res.end(JSON.stringify(user));
    if(req.url.startsWith('/auth/v1/logout'))return res.end('{}');
    if(req.url.startsWith('/rest/v1/rpc/commercial')){
      let body='';
      for await(const chunk of req)body+=chunk;
      const {op,args}=JSON.parse(body);
      try{
        const result=await db.query('select commercial($1,$2) bill',[op,JSON.stringify(args)]);
        return res.end(JSON.stringify(result.rows[0].bill));
      }catch(e){res.statusCode=400;return res.end(JSON.stringify({code:e.code,message:'Denied'}))}
    }
    if(req.url.startsWith('/rest/v1/workspaces')){
      if(req.method==='PATCH'){
        let body='';
        for await(const chunk of req)body+=chunk;
        const {name,studio,revision}=JSON.parse(body);
        const updated=await db.query('update workspaces set name=$1,studio=$2,revision=$3 returning revision',[name,JSON.stringify(studio),revision]);
        return res.end(JSON.stringify(updated.rows[0]));
      }
      return res.end(JSON.stringify((await db.query('select name,studio,revision,owner_id from workspaces')).rows));
    }
  }
  res.writeHead(400);res.end('{"message":"invalid"}');
});
async function run(){
  db=await require('./platform-local.cjs')();
  await db.exec(`reset role;insert into auth.users values('${user.id}');set role authenticated;set test.uid='${user.id}';
    insert into workspaces(name) values('Sample studio');reset role;
    insert into instagram_connections(owner_id,instagram_id,username,ciphertext,expires_at) values('${user.id}','123','mock','fake',now()+interval '1 day');
    set role authenticated;`);
  auth.listen(0,'127.0.0.1');
  await once(auth,'listening');
  const base='http://127.0.0.1:39841';
  const child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','-H','127.0.0.1','-p','39841'],{
    stdio:'inherit',windowsHide:true,env:{...process.env,GOOGLE_AUTH_ENABLED:'true',PILOT_SITE_ORIGIN:base,PILOT_SUPABASE_URL:'http://127.0.0.1:'+auth.address().port,PILOT_SUPABASE_ANON_KEY:'test-only',SCHEDULER_SECRET:'mock-only-'.repeat(5),SUPABASE_SERVICE_ROLE_KEY:'mock-service',INSTAGRAM_PILOT_ENABLED:'false'}
  });
  try{
    const get=(path,cookie='')=>fetch(base+path,{redirect:'manual',headers:{cookie}});
    for(let i=0;i<60;i++){
      if(child.exitCode!==null)throw Error('server stopped');
      if(await get('/').catch(()=>null))break;
      await new Promise(r=>setTimeout(r,500));
    }
    assert.equal((await fetch(base+'/api/schedule',{method:'POST'})).status,401);
    const worker=await fetch(base+'/api/schedule',{method:'POST',headers:{Authorization:'Bearer '+'mock-only-'.repeat(5)}});
    assert.equal(worker.status,200);
    assert.deepEqual(await worker.json(),{processed:0,failed:0});
    assert.equal((await get('/api/schedule')).status,405);
    const studio=await get('/studio');
    const registration=await get('/register');
    assert.equal(registration.status,200);
    assert.match(await registration.text(),/Create your account/);
    assert.equal((await get('/api/instagram?hub.mode=subscribe')).status,403);
    assert.equal(studio.status,200);
    assert.equal(studio.headers.get('cross-origin-opener-policy'),'same-origin');
    assert.equal(studio.headers.get('x-content-type-options'),'nosniff');
    const platformPost=(origin,body)=>fetch(base+'/api/platform',{method:'POST',headers:{origin,'Content-Type':'application/json'},body});
    assert.equal((await platformPost('https://example.invalid','{}')).status,403);
    assert.equal((await platformPost(base,'{}')).status,400);
    assert.equal((await platformPost(base,'x'.repeat(2050))).status,413);
    for(const path of ['/platform','/dashboard','/dashboard/contacts','/dashboard/settings','/dashboard/analytics']){
      assert.equal((await get(path,'autodmx_session=obsolete')).status,307,path);
    }
    for(const path of ['/api/webhook','/api/cron/drain-queue','/r/example'])assert.equal((await get(path)).status,404,path);
    const post=async(path,html,cookie,password,code)=>{
      const action=html.match(/name="(\$ACTION_ID_[^"]+)"/);
      assert.ok(action,'Missing server action on '+path);
      const body=new FormData();
      body.set(action[1],'');
      body.set('email',user.email);
      if(password)body.set('password',password);
      if(code)body.set('code',code);
      return fetch(base+path,{method:'POST',headers:{origin:base,cookie},redirect:'manual',body});
    };
    const login=await (await get('/login')).text();
    assert.match(login,/Continue with Google/);
    assert.match(await (await get('/register')).text(),/Continue with Google/);
    const startGoogle=origin=>fetch(base+'/auth/google',{method:'POST',headers:{origin,'X-LinkDrop-Auth':'google'},redirect:'manual'});
    assert.equal((await startGoogle('https://invalid.example')).status,403);
    const begin=await startGoogle(base);
    assert.equal(begin.status,200);
    const target=new URL((await begin.json()).url);
    assert.equal(target.origin,'http://127.0.0.1:'+auth.address().port);
    assert.equal(target.searchParams.get('provider'),'google');
    assert.equal(target.searchParams.get('code_challenge_method')?.toLowerCase(),'s256');
    const jar=r=>r.headers.getSetCookie().map(h=>h.split(';')[0]).join('; ');
    const proofCookies=jar(begin);
    const callback=new URL((await fetch(target,{redirect:'manual'})).headers.get('location'));
    assert.equal(callback.origin,base);
    assert.equal((await get(callback.pathname+callback.search)).headers.get('location'),base+'/login?error=google');
    const success=await get(callback.pathname+callback.search+'&next=https://invalid.example',proofCookies);
    assert.equal(success.headers.get('location'),base+'/dashboard');
    assert.equal((await get('/dashboard',jar(success))).status,200);
    assert.equal((await get(callback.pathname+callback.search,proofCookies)).headers.get('location'),base+'/login?error=google');
    assert.equal((await get('/auth/google?error=access_denied',proofCookies)).headers.get('location'),base+'/login?error=google');
    const recovery=await (await get('/recover')).text();
    let proof='';
    for(let i=0;i<3;i++){
      const response=await post('/recover',recovery,'','');
      assert.match(response.headers.get('location')||'',/step=sent/);
      const header=response.headers.getSetCookie().find(h=>h.startsWith('ld-recovery='));
      if(header){assert.match(header,/HttpOnly/);proof=header.split(';')[0]}
    }
    assert.equal(requests,2);
    const path='/recover?code='+resetCode;
    assert.doesNotMatch(await (await get(path)).text(),/Update password/);
    const verify=await (await get(path,proof)).text();
    assert.match(verify,/Update password/);
    for(const [cookie,code] of [['',resetCode],[proof,'invalid-recovery-code-123'],[proof,resetCode]]){
      const reset=await post(path,verify,cookie,'new-sample-pass',code);
      assert.match(reset.headers.get('location')||'',cookie&&code===resetCode?/reset=1/:/error=1/);
    }
    assert.equal(updates,1);
    const failed=await post('/login',login,'','invalid');
    assert.match(failed.headers.get('location')||'',/login\?error/);
    const ok=await post('/login',login,'','sample-pass');
    assert.equal(ok.status,303);
    const cookies=ok.headers.getSetCookie();
    assert.ok(cookies.some(c=>/HttpOnly/i.test(c)&&/Secure/i.test(c)));
    const cookie=cookies.map(c=>c.split(';')[0]).join('; ');
    const denied=await get('/dashboard?workspace=00000000-0000-4000-8000-000000000002',cookie);
    assert.equal(denied.headers.get('location'),null);
    const blocked=await denied.text();
    assert.match(blocked,/Workspace unavailable/);
    assert.doesNotMatch(blocked,/Sample studio/);
    const bill=async(op,args={},origin=base)=>fetch(base+'/api/billing',{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify({op,...args})});
    assert.equal((await bill('read',{},'https://invalid.example')).status,403);
    assert.equal((await bill('inbox')).status,403);
    assert.equal((await (await bill('read')).json()).eligible,true);
    assert.equal((await (await bill('quote',{plan:'Studio'})).json()).amount,99900);
    assert.equal((await bill('submit',{plan:'Studio',amount:1,reference:'INVALID111'})).status,409);
    const page=await get('/dashboard',cookie);
    assert.equal((await get('/platform',cookie)).status,200);
    assert.equal(page.status,200);
    const html=await page.text();
    assert.ok(html.includes('Sample studio'));
    const trial=await bill('trial');
    assert.equal((await trial.json()).kind,'Trial');
    const billingPage=await get('/dashboard?view=billing',cookie);
    assert.match(await billingPage.text(),/initialTab.{1,14}Admin/);
    assert.equal((await bill('trial')).status,409);
    const out=await post('/dashboard',html,cookie,'');
    assert.equal(out.status,303);
    assert.ok(out.headers.getSetCookie().some(c=>/Max-Age=0/i.test(c)));
    console.log('Local pilot smoke checks passed');
    if(process.env.LOCAL_CHROME_TEST==='1')await new Promise(resolve=>setTimeout(resolve,240000));
  }finally{child.kill();auth.close();await db.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;auth.close()});
