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
    create role service_role;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select current_setting('test.uid',true)::uuid $$;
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
});
