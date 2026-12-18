const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const {backup}=require('./backup.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pv-drill-'));
const cluster=path.join(dir,'db'),file=path.join(dir,'sample.pvdb');
const env={...process.env};
for(const k of Object.keys(env))if(/^PG/i.test(k))delete env[k];
Object.assign(env,{PGHOST:'127.0.0.1',PGPORT:String(crypto.randomInt(49000,59000)),PGUSER:'pilot',PGPASSWORD:crypto.randomBytes(24).toString('hex'),PGDATABASE:'postgres',PV_BACKUP_KEY:crypto.randomBytes(32).toString('hex')});
const exec=(cmd,args,input)=>execFileSync(cmd,args,{env,stdio:cmd==='pg_ctl'?'ignore':'pipe',windowsHide:true,encoding:'utf8',input,timeout:60000});
const sql=input=>exec('psql',['-X','-w','-At','-v','ON_ERROR_STOP=1'],input).trim();
let started=false;
try{
 const pw=path.join(dir,'pw');fs.writeFileSync(pw,env.PGPASSWORD,{mode:0o600});
 exec('initdb',['-D',cluster,'-U','pilot','--auth=scram-sha-256','--pwfile='+pw,'--no-locale','-E','UTF8'],env.PGPASSWORD+'\n');
 fs.unlinkSync(pw);
 exec('pg_ctl',['-D',cluster,'-l',path.join(dir,'log'),'-o','-h 127.0.0.1 -p '+env.PGPORT,'-w','start']);started=true;
 sql("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;");
 for(const f of fs.readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort())sql(fs.readFileSync('supabase/migrations/'+f,'utf8'));
 sql("insert into auth.users values(gen_random_uuid());insert into workspaces(owner_id,name) select id,'Recovery sample' from auth.users;");
 backup('save',file,env);backup('verify',file,env);
 assert.throws(()=>backup('save',file,env));
 assert.throws(()=>backup('verify',file,{...env,PV_BACKUP_KEY:'0'.repeat(64)}));
 assert.throws(()=>backup('restore',file,env));
 env.PGDATABASE='pv_restore_drill';backup('restore',file,env);
 assert.equal(sql('select name from workspaces'),'Recovery sample');
 assert.equal(sql('select count(*) from pv_ops.events'),'1');
 assert.equal(sql("select relrowsecurity from pg_class where oid='public.workspaces'::regclass"),'t');
 assert.throws(()=>backup('restore',file,env));
 const changed=fs.readFileSync(file);changed[50]^=1;fs.writeFileSync(file,changed);
 assert.throws(()=>backup('verify',file,env));
 console.log('Encrypted backup, recovery, audit, RLS and failure checks passed');
}finally{
 if(started&&fs.existsSync(path.join(cluster,'postmaster.pid')))exec('pg_ctl',['-D',cluster,'-m','fast','-w','stop']);
 if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('pv-drill-')&&!fs.existsSync(path.join(cluster,'postmaster.pid')))fs.rmSync(dir,{recursive:true,force:true});
}
