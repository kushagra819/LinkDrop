// Small pilot databases only. Keep plaintext in memory, never on disk.
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const crypto=require('node:crypto');
const magic=Buffer.from('PVDB01');
function crypt(data,key,decrypt=false){
 if(!/^[a-f0-9]{64}$/i.test(key||''))throw Error('Supply a random 32-byte hex key via PV_BACKUP_KEY');
 const secret=Buffer.from(key,'hex');
 if(decrypt){
  if(data.length<34||!data.subarray(0,6).equals(magic))throw Error('Invalid archive');
  const dec=crypto.createDecipheriv('aes-256-gcm',secret,data.subarray(6,18));
  dec.setAAD(magic);dec.setAuthTag(data.subarray(18,34));
  return Buffer.concat([dec.update(data.subarray(34)),dec.final()]);
 }
 const iv=crypto.randomBytes(12),enc=crypto.createCipheriv('aes-256-gcm',secret,iv);
 enc.setAAD(magic);
 const body=Buffer.concat([enc.update(data),enc.final()]);
 return Buffer.concat([magic,iv,enc.getAuthTag(),body]);
}
function run(cmd,args,input,env){
 const {PV_BACKUP_KEY,...pg}=env;
 void PV_BACKUP_KEY;
 const r=spawnSync(cmd,args,{env:pg,input,windowsHide:true,maxBuffer:128*1024*1024,timeout:120000});
 if(r.status!==0)throw Error(cmd+' failed. Check local PostgreSQL tools, permissions, size and connection settings.');
 return r.stdout;
}
function backup(mode,file,env=process.env){
 if(!file||!['save','verify','restore'].includes(mode))throw Error('Use save, verify or restore and a file path');
 if(mode==='save'){
  if(!env.PGDATABASE)throw Error('Explicit PGDATABASE required');
  const raw=run('pg_dump',['-w','-Fc'],undefined,env);
  run('pg_restore',['--list'],raw,env);
  fs.writeFileSync(file,crypt(raw,env.PV_BACKUP_KEY),{flag:'wx',mode:0o600});
  return;
 }
 const raw=crypt(fs.readFileSync(file),env.PV_BACKUP_KEY,true);
 run('pg_restore',['--list'],raw,env);
 if(mode==='restore'){
  if(env.PGHOST!=='127.0.0.1'||env.PGHOSTADDR||env.PGSERVICE||!/^pv_restore_[a-z0-9_]+$/.test(env.PGDATABASE||''))throw Error('Restore requires a new local pv_restore_ database');
  run('createdb',['-w','--maintenance-db=postgres','-T','template0',env.PGDATABASE],undefined,env);
  run('pg_restore',['-w','--single-transaction','--exit-on-error','--no-owner','-d',env.PGDATABASE],raw,env);
 }
}
module.exports={backup,crypt};
if(require.main===module)try{backup(...process.argv.slice(2,4));console.log('Backup operation complete')}catch{console.error('Operation failed. Check key, archive, destination and PostgreSQL settings.');process.exitCode=1}
