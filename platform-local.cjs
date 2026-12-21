// Local-only fixture server. No credentials or remote database.
const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs');
const http=require('node:http');
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; grant usage on schema auth to authenticated;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
 alter default privileges in schema public grant all on tables to anon,authenticated;`);
 for(const file of fs.readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort())
  await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
 const operator=crypto.randomUUID();
 await db.query('insert into auth.users values($1)',[operator]);
 await db.query('insert into pv_ops.operators values($1)',[operator]);
 for(const [name,plan,count] of [['Amber Goods','Studio',48],['Kite Social','Agency',213],['Moss Coffee','Free',25]]){
  const id=crypto.randomUUID();
  await db.query('insert into auth.users values($1)',[id]);
  await db.exec("set role authenticated; set test.uid='"+id+"'");
  await db.query('insert into workspaces(name,studio,revision) values($1,$2,1)',[name,JSON.stringify({control:{members:[],plan:'Free'},rules:[{status:'Active'}],people:Array(Math.min(count,100)).fill({}),jobs:[]})]);
  await db.exec('reset role');
  if(plan!=='Free'){
   await db.query("insert into pv_ops.subscriptions(customer,paid_plan,paid_until) values($1,$2,now()+interval '30 days')",[id,plan]);
   await db.query("update workspaces set studio=jsonb_set(studio,'{people}',$2::jsonb) where owner_id=$1",[id,JSON.stringify(Array(count).fill({}))]);

  }
  await db.exec('reset role');
 }
 await db.exec("set role authenticated; set test.uid='"+operator+"'");
 return db;
}
module.exports=fixture;
if(require.main===module)(async()=>{
 if(process.env.PILOT_SUPABASE_URL)throw Error('Use an unconfigured local test environment');
 const app=require('next')({dev:false,hostname:'127.0.0.1',port:3218});
 await app.prepare();
 const db=await fixture();
 const handle=app.getRequestHandler();
 http.createServer(async(req,res)=>{
  const host='127.0.0.1:3218';
  if(req.headers.host!==host){res.writeHead(403).end();return}
  if(req.url!=='/api/platform'&&req.url!=='/api/billing')return handle(req,res);
  if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'){res.writeHead(403).end();return}
  try{
   let body='';req.setEncoding('utf8');
   for await(const chunk of req){body+=chunk;if(body.length>2048)throw Error()}
   if(req.url==='/api/billing'){
    const {op,...args}=JSON.parse(body);
    const ledger=await db.query('select commercial($1,$2) as result',[op,args]);
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(ledger.rows[0].result));return;
   }
   const {op,target,reason,expected}=JSON.parse(body);
   const result=await db.query('select platform_console($1,$2,$3,$4) as snapshot',[op,target,reason,expected]);
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({...result.rows[0].snapshot,local:true}));
  }catch{res.writeHead(409).end()}
 }).listen(3218,'127.0.0.1',()=>console.log('Local fixtures ready http://127.0.0.1:3218/platform'));
})();
