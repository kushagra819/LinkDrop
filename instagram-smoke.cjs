const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');
const env={...process.env,CONTEXT:'production',NEXT_PUBLIC_SITE_URL:'https://app.example.org',PILOT_SITE_ORIGIN:'',PILOT_SUPABASE_URL:'https://example.supabase.co',PILOT_SUPABASE_ANON_KEY:'sb_publishable_'+'x'.repeat(25),NEXT_PUBLIC_CONTACT_EMAIL:'pilot@example.org',OPERATOR_NAME:'Test',INSTAGRAM_PILOT_OWNER_EMAIL:'owner@example.org',INSTAGRAM_PILOT_ENABLED:'true',INSTAGRAM_PILOT_SEND:'false',INSTAGRAM_SUPABASE_SECRET_KEY:'sb_secret_'+'s'.repeat(32),META_APP_ID:'123',META_CONFIG_ID:'456',META_GRAPH_VERSION:'v27.0',META_APP_SECRET:'a'.repeat(32),META_VERIFY_TOKEN:'b'.repeat(32),ENCRYPTION_KEY:'c'.repeat(32),SUPABASE_SERVICE_ROLE_KEY:'',PV_BACKUP_KEY:'',SCHEDULER_SECRET:''};
const child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','-H','127.0.0.1','-p','39842'],{env,windowsHide:true,stdio:'inherit'});
(async()=>{
 try{
 const url='http://127.0.0.1:39842/api/instagram';
 for(let i=0;i<50;i++){
 if(child.exitCode!==null)throw Error('Server stopped');
 if(await fetch(url).catch(()=>null))break;
 await new Promise(r=>setTimeout(r,200));
 }
 const verify=token=>fetch(url+'?hub.mode=subscribe&hub.challenge=test&hub.verify_token='+token);
 assert.equal((await verify('wrong')).status,403);
 assert.equal(await (await verify(env.META_VERIFY_TOKEN)).text(),'test');
 const body=JSON.stringify({object:'instagram',entry:[]});
 const signature='sha256='+createHmac('sha256',env.META_APP_SECRET).update(body).digest('hex');
 const post=body=>fetch(url,{method:'POST',body,headers:{'x-hub-signature-256':signature}});
 assert.equal((await post(body+' ')).status,403);
 assert.equal((await post(body)).status,200);
 assert.equal((await fetch(url.replace('instagram','schedule'),{method:'POST'})).status,503);
 console.log('Instagram handshake, signed empty event and worker separation passed');
 }finally{child.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
