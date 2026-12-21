const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');

test('pilot migrations isolate two owners and deny anonymous access', async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);
  const path='supabase/migrations/';
  for(const file of fs.readdirSync(path).filter(f=>f.endsWith('.sql')).sort()){
    await db.exec(fs.readFileSync(path+file,'utf8'));
    if(file.includes('_init'))await db.exec("alter table accounts disable row level security; grant all on accounts to anon, authenticated; insert into accounts(ig_user_id,ig_username,encrypted_access_token) values('old','old','hidden')");
  }
  const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  for(const n of [1,2])await db.exec(`
    insert into auth.users values ('${id(n)}');
    insert into accounts(id,user_id,ig_user_id,ig_username,encrypted_access_token)
      values('${id(n)}','${id(n)}','${n}','owner${n}','secret');
    insert into contacts(id,account_id,igsid,username) values('${id(n)}','${id(n)}','${n}','contact${n}');
    insert into automations(id,account_id,name,trigger_type,media_scope) values('${id(n)}','${id(n)}','rule${n}','comment','specific');
    insert into message_log(contact_id,automation_id,direction,content) values('${id(n)}','${id(n)}','in','sample');
    insert into link_clicks(automation_id,url) values('${id(n)}','test');
  `);
  await db.exec("set role anon");
  const denied=sql=>assert.rejects(db.query(sql),{code:'42501'});
  await denied('select id from accounts');
  await denied('select * from workspaces');
  for(const n of [1,2]){
    const other=id(3-n);
    await db.exec(`reset role; set role authenticated; set test.uid='${id(n)}'; insert into workspaces(name) values('Workspace ${n}')`);
    for (const [table,column] of Object.entries({accounts:'id',workspaces:'owner_id',contacts:'account_id',automations:'account_id',message_log:'automation_id',link_clicks:'automation_id'})){
      assert.deepEqual((await db.query('select '+column+' as owner from '+table)).rows,[{owner:id(n)}],table);
    }
    assert.equal((await db.query("update workspaces set studio='{}',revision=revision+1 where revision=0 returning owner_id")).rows[0].owner_id,id(n));
    assert.equal((await db.query("update workspaces set studio='{}' where revision=0 returning owner_id")).rows.length,0);
    await denied('select * from instagram_connections');
    await denied('select * from instagram_outbox');
    await denied('select * from instagram_history');
    await denied('select * from due_instagram_deliveries()');
    await denied('select reserve_instagram_send(null,null,null,null,null)');
    await denied("select commit_instagram_state(null,null,0,0,'{}','{}',null,null)");
    await denied('select * from instagram_receipts');
    const payload={jobs:[{status:'Scheduled',at:500},{status:'Cancelled',at:10}],threads:[{closed:false,pending:{rule:'a',due:200}}],rules:[{id:'a',status:'Active'}]};
    assert.equal(Number((await db.query('update workspaces set studio=$1 returning next_due_ms',[JSON.stringify(payload)])).rows[0].next_due_ms),200);
    payload.rules[0].status='Paused';
    assert.equal(Number((await db.query('update workspaces set studio=$1 returning next_due_ms',[JSON.stringify(payload)])).rows[0].next_due_ms),500);
    await denied('select encrypted_access_token from accounts');
    await denied('select * from send_queue');
    await denied('select * from tracked_links');
    await denied('select * from processed_comments');
    await denied(`insert into automations(account_id,name,trigger_type,media_scope) values('${other}','test','comment','specific')`);
    await denied(`update accounts set user_id='${other}'`);
    await denied(`update workspaces set owner_id='${other}'`);
    assert.equal((await db.query("update contacts set tags=array['lead'] returning id")).rows.length,1);
    assert.equal((await db.query(`update automations set name='edit' where account_id='${other}' returning id`)).rows.length,0);
    assert.equal((await db.query(`update workspaces set name='wrong' where owner_id='${other}' returning owner_id`)).rows.length,0);
  }

  const asUser=n=>db.exec("set test.uid='"+id(n)+"'");
  const member={id:id(2),name:'Casey',role:'Viewer'};
  const shared={control:{plan:'Free',members:[member]},rules:[],people:[],jobs:[]};
  const save=data=>db.query('update workspaces set studio=$1 where owner_id=$2 returning owner_id',[JSON.stringify(data),id(1)]);
  const visible=async()=> (await db.query('select owner_id from workspaces')).rows.length;
  await asUser(1);
  await save(shared);
  await asUser(2);
  assert.equal(await visible(),2);
  assert.equal((await save(shared)).rows.length,0);
  await asUser(1);
  member.role='Editor';
  await save(shared);
  await assert.rejects(save({...shared,people:Array(101).fill({})}),{code:'23514'});
  await asUser(2);
  assert.equal((await save({...shared,people:[{}]})).rows.length,1);
  await assert.rejects(save({...shared,control:{plan:'Agency',members:[member]}}),{code:'42501'});
  await assert.rejects(save({...shared,profile:{name:'changed'}}),{code:'42501'});
  await asUser(1);
  member.role='Manager';
  await save(shared);
  await asUser(2);
  assert.equal((await save({...shared,profile:{name:'changed'}})).rows.length,1);
  await asUser(1);
  await save({...shared,control:{plan:'Free',members:[]}});
  await asUser(2);
  assert.equal(await visible(),1);
  await db.exec(`reset role; reset test.uid; set role service_role;
    insert into instagram_connections(owner_id,instagram_id,username,ciphertext,expires_at)
    values('${id(1)}','123','test','fake',now()+interval '1 day')`);
  const commit=async owner=>(await db.query(`select commit_instagram_state(owner_id,'123',0,revision,'{"42":{}}',studio,null,null) as ok from workspaces where owner_id='${owner}'`)).rows[0].ok;
  assert.equal(await commit(id(2)),false);
  assert.equal(await commit(id(1)),true);
  assert.equal(await commit(id(1)),false);
  await db.exec(`insert into instagram_connections(owner_id,instagram_id,username,ciphertext,expires_at)
    values('${id(2)}','987','test2','fake',now()+interval '1 day');
    update instagram_connections set armed_at='2026-01-01',rule_id='continuous:abc',media_id='99';`);
  const queue=async(comment,sender='42',revision='revision',account='123',data='studio',delay='null')=>(await db.query(`
   select queue_instagram_comment(owner_id,'${account}',1,'2026-01-01',${revision},${data},'${comment}','${sender}','99','2026-01-01','continuous:abc','hello','ok',${delay}) as result
   from workspaces where owner_id='${id(1)}'`)).rows[0].result;
  assert.equal(await queue('1','42','-1'),'conflict');
  assert.equal(await queue('1','42','revision','987'),'stopped');
  await assert.rejects(queue('1','42','revision','123',`jsonb_set(studio,'{control,plan}','"Agency"')`),{code:'42501'});
  assert.equal(await queue('1'),'queued');
  assert.equal(await queue('1'),'duplicate');
  assert.equal(await queue('2'),'duplicate');
  assert.equal((await db.query('select * from instagram_receipts')).rows.length,1);
  const repeat=()=>queue('2','42','revision','123','studio',60);
  assert.equal(await repeat(),'duplicate');
  await db.exec("update instagram_outbox set created_at=now()-interval '2 hours' where comment_id='1'");
  assert.equal(await repeat(),'duplicate');
  await db.exec("update instagram_outbox set state='accepted',status='Private reply accepted' where comment_id='1'");
  assert.equal(await repeat(),'queued');
  assert.equal(await repeat(),'duplicate');
  const events=(await db.query("select events from instagram_outbox where comment_id='1'")).rows[0].events;
  assert.equal(events[0].stage,'private');
  assert.equal(events[0].state,'accepted');
  await db.exec("delete from instagram_receipts where comment_id='2'; update instagram_outbox set state='waiting' where comment_id='1'");
  const reserve=async(n=1)=>(await db.query(`select reserve_instagram_send(owner_id,instagram_id,'42',message_version,armed_at) as wait from instagram_connections where owner_id='${id(n)}'`)).rows[0].wait;
  await db.exec(`update workspaces set studio=jsonb_set(studio,'{threads}','[{"id":"ig-123-42","manual":true}]') where owner_id='${id(1)}'`);
  assert.equal(await reserve(),-1);
  await db.exec(`update workspaces set studio=jsonb_set(studio,'{threads}','[]') where owner_id='${id(1)}'`);
  for(let n=0;n<30;n++)assert.equal(await reserve(),0);
  assert.equal(await reserve(),60);
  assert.equal(await reserve(2),0);
  await db.exec("update instagram_connections set delivery_paused=true where instagram_id='987'");
  assert.equal(await reserve(2),300);
  await db.exec(`insert into instagram_receipts(comment_id,owner_id) values('other','${id(2)}');
    insert into instagram_outbox(comment_id,owner_id,account,sender,media,activation,rule_key,private_text)
    values('other','${id(2)}','987','77','99','2026-01-01','continuous:abc','test')`);
  // Populate historical receipts outside the current usage period.
  await db.exec(`reset role; alter table instagram_receipts disable trigger meter_match;
    insert into instagram_receipts(comment_id,owner_id)
    select n::text,'${id(1)}' from generate_series(10,10009) n;
    alter table instagram_receipts enable trigger meter_match; set role service_role;
    insert into instagram_outbox(comment_id,owner_id,account,sender,media,activation,rule_key,private_text)
    select comment_id,owner_id,'123',comment_id||'000','99','2026-01-01','continuous:abc','test' from instagram_receipts where comment_id not in ('1','other')`);
  assert.equal((await db.query('select * from due_instagram_deliveries()')).rows.length,5);
  const archive=async(version)=>(await db.query(`select commit_instagram_history(owner_id,'123',${version},revision,'{}',jsonb_set(studio,'{people}','[{"id":"ig-123-42"}]'),null,'2026-01-01',
  '[{"contact":"ig-123-42","message":{"side":"in","text":"test","time":1}}]') ok from workspaces where owner_id='${id(1)}'`)).rows[0].ok;
  assert.equal(await archive(1),true);
  assert.equal(await archive(1),false);
  assert.equal((await db.query('select * from instagram_history')).rows.length,1);
  await db.exec(`update workspaces set studio=jsonb_set(studio,'{people}','[]') where owner_id='${id(1)}'`);
  assert.equal((await db.query('select * from instagram_history')).rows.length,0);
  await db.exec("update instagram_connections set delivery_paused=false");
  const fair=(await db.query("select account from due_instagram_deliveries()")).rows;
  assert.equal(fair.length,6);
  assert.equal(new Set(fair.slice(0,2).map(x=>x.account)).size,2);
  const rollback=fs.readFileSync('supabase/rollback/20261224000000_delivery.sql','utf8');
  await assert.rejects(db.exec(rollback),/Resolve active/);
  await db.exec("rollback; update instagram_outbox set state='accepted',status='Both replies accepted' where comment_id='1'");
  const final=(await db.query("select private_text,public_text,synced from instagram_outbox where comment_id='1'")).rows[0];
  assert.deepEqual(final,{private_text:null,public_text:null,synced:false});
  await db.exec("delete from instagram_outbox where comment_id<>'1'; update instagram_outbox set synced=true; reset role");
  await db.exec(rollback);
  assert.equal((await db.query("select status from instagram_receipts where comment_id='1'")).rows[0].status,'Both replies accepted');
  await db.exec(fs.readFileSync(path+'20261224000000_delivery.sql','utf8'));
});
