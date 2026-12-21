// Shared by the server and offline preflight. Never return credential values.
function instagramIssues(e) {
 const issues=[];
 const key=e.INSTAGRAM_SUPABASE_SECRET_KEY;
 const enabled=e.INSTAGRAM_PILOT_ENABLED==='true';
 if(e.INSTAGRAM_PILOT_SEND==='true'&&!enabled)issues.push('Sending requires the Instagram pilot');
 if(key||enabled){
  if(!/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(key||''))issues.push('Expected a Supabase secret key for Instagram');
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(e.PILOT_SUPABASE_URL||''))issues.push('Expected a hosted Supabase project URL');
  if(e.CONTEXT&&e.CONTEXT!=='production')issues.push('Instagram credentials are restricted to production context');
  if(e.SUPABASE_SERVICE_ROLE_KEY||e.SCHEDULER_SECRET||e.PV_BACKUP_KEY)issues.push('Separate worker credentials from Instagram');
 }
 if(e.INSTAGRAM_OUTBOX==='true'||e.INSTAGRAM_MESSAGING==='true'||e.INSTAGRAM_TOKEN_EXCHANGE==='true'){
  const worker=e.INSTAGRAM_WORKER_SECRET;
  if(!enabled||!worker||worker.trim().length<32||[key,e.META_APP_SECRET,e.META_VERIFY_TOKEN,e.ENCRYPTION_KEY].includes(worker))issues.push('Instagram background work requires a separate worker secret and enabled pilot');
 }
 if(enabled){
  if(!/^\d+$/.test(e.META_APP_ID||'')||!/^\d+$/.test(e.META_CONFIG_ID||'')||!/^v\d+\.\d+$/.test(e.META_GRAPH_VERSION||''))issues.push('Missing Meta identifiers or API version');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.INSTAGRAM_PILOT_OWNER_EMAIL||''))issues.push('Missing Instagram pilot owner email');
  const secrets=[e.META_APP_SECRET,e.META_VERIFY_TOKEN,e.ENCRYPTION_KEY];
  if(secrets.some(v=>!v||v.trim().length<32)||new Set(secrets).size!==3)issues.push('Missing or reused Instagram secrets');
 }
 return issues;
}
module.exports=instagramIssues;
