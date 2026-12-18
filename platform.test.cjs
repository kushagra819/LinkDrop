const test=require('node:test'),assert=require('node:assert/strict'),fixture=require('./platform-local.cjs');
test('operator authorization, holds, draft uniqueness and audit history',async t=>{
 const db=await fixture();t.after(()=>db.close());
 const call=async(op='read',id=null,rev=0)=>(await db.query('select platform_console($1,$2,$3,$4) as result',[op,id,'Testing change',rev])).rows[0].result;
 const {customers}=await call();
 const id=customers[0].id;
 assert.equal((await call('Draft',id)).drafts[0].amount,99900);
 await assert.rejects(call('Draft',id),{code:'23505'});
 await assert.rejects(call('Draft',customers[2].id),{code:'23514'});
 await assert.rejects(call('Pause',id,1),{code:'23514'});
 assert.equal((await call('Pause',id)).customers[0].paused,true);
 const operator=(await db.query('select auth.uid() as id')).rows[0].id;
 await db.exec("set test.uid='"+id+"'");
 await assert.rejects(call(),{code:'42501'});
 await assert.rejects(db.exec("update workspaces set name='Blocked'"),{code:'42501'});
 await assert.rejects(db.exec('delete from pv_ops.events'),{code:'42501'});
 await db.exec("set test.uid='"+operator+"'");
 assert.equal((await call('Resume',id)).events[0].action,'Resume');
 await db.exec("set test.uid='"+id+"';update workspaces set name='Allowed'");
});

test('offline launch checks fail closed on missing configuration and privileged credentials',()=>{
 const check=require('./preflight.cjs');
 const sample={NEXT_PUBLIC_SITE_URL:'https://app.example.org',PILOT_SUPABASE_URL:'https://db.example.org',PILOT_SUPABASE_ANON_KEY:'sb_publishable_'+'x'.repeat(25),NEXT_PUBLIC_CONTACT_EMAIL:'pilot@example.org',OPERATOR_NAME:'Test'};
 assert.deepEqual(check(sample),[]);
 assert.ok(check({}).length);
 for(const changes of [{NEXT_PUBLIC_SITE_URL:'http://localhost'},{SUPABASE_SERVICE_ROLE_KEY:'fixture'},{PILOT_SUPABASE_ANON_KEY:'invalid'},{NEXT_PUBLIC_SECRET:'unsafe'}])assert.ok(check({...sample,...changes}).length);
});
