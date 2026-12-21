// Offline deployment checks. Never print credentials.
function check(e){
 const issues=[];
 for(const key of ['NEXT_PUBLIC_SITE_URL','PILOT_SUPABASE_URL']){
  try{
   const u=new URL(e[key]);
   if(u.origin!==e[key]||u.protocol!=='https:'||!u.hostname.includes('.')||/^(localhost|127\.|0\.)/.test(u.hostname))throw Error();
  }catch{issues.push('Expected canonical HTTPS origin for '+key)}
 }
 if(e.PILOT_SITE_ORIGIN&&e.PILOT_SITE_ORIGIN!==e.NEXT_PUBLIC_SITE_URL)issues.push('Conflicting site origins');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.NEXT_PUBLIC_CONTACT_EMAIL||''))issues.push('Missing contact email');
 if(!e.OPERATOR_NAME?.trim())issues.push('Missing operator name');
 const key=e.PILOT_SUPABASE_ANON_KEY||'';
 let allowed=/^sb_publishable_[a-zA-Z0-9_-]{20,}$/.test(key);
 if(!allowed&&key.split('.').length===3){
  try{allowed=JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'}catch{}
 }
 if(!allowed)issues.push('Expected publishable or anon key');
 if(e.SUPABASE_SERVICE_ROLE_KEY||e.SCHEDULER_SECRET||e.PV_BACKUP_KEY)issues.push('Keep worker and backup credentials out of this web deployment');
 issues.push(...require('./lib/instagram-config.cjs')(e));
 if(Object.keys(e).some(k=>k.startsWith('NEXT_PUBLIC_')&&e[k]&&(/SECRET|PASSWORD|TOKEN|PRIVATE|SERVICE_ROLE|ENCRYPTION_KEY/i.test(k)||e[k].includes('sb_secret_')||[e.META_APP_SECRET,e.ENCRYPTION_KEY,e.META_VERIFY_TOKEN,e.INSTAGRAM_WORKER_SECRET].includes(e[k]))))issues.push('Sensitive public variable');
 return issues;
}
module.exports=check;
if(require.main===module){
 const issues=check(process.env);
 if(issues.length){console.error(issues.join('\n'));process.exitCode=1}
 else console.log('Offline configuration checks passed. Provider settings still require staging verification.');
}
