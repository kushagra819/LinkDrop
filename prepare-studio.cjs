const fs=require('node:fs'),path=require('node:path');
const dest='.release/studio-phase8';
if(fs.existsSync(dest))throw Error('Snapshot exists. Preserve or move it before regenerating.');
const files=['DEPLOYMENT.md','preflight.cjs','backup.cjs','backup-drill.cjs','platform.test.cjs','platform-local.cjs','platform.browser.cjs','.gitignore','.gitattributes','.env.example','LICENSE','README.md','BROWSER-CHECKS.md','package.json','package-lock.json','next.config.mjs','tsconfig.json','postcss.config.mjs','tailwind.config.ts','eslint.config.mjs','proxy.ts','demo.test.cjs','studio.test.cjs','operations.test.cjs','isolation.test.cjs','pilot-smoke.cjs','lib/attempts.ts','utils/supabase/server.ts'];
for(const dir of ['app','public','supabase/migrations']){
 for(const rel of fs.readdirSync(dir,{recursive:true})){
 const file=dir+'/'+rel.replaceAll('\\','/');
 const st=fs.lstatSync(file);
 if(st.isDirectory()||file.includes('/instagram/')||file.endsWith('_instagram_pilot.sql'))continue;
 if(!st.isFile()||! /\.(tsx?|svg|woff|css|sql|html)$/.test(file))throw Error('Review '+file);
 files.push(file);
 }}
const output=new Map();
for(const f of files){
 if(f.endsWith('.woff')){output.set(f,fs.readFileSync(f));continue}
 let s=fs.readFileSync(f,'utf8').replaceAll('\r','');
 if(f==='README.md')s=s.split('## Controlled Instagram')[0];
 if(f==='.env.example')s=s.split('# Server-only')[0];
 if(f==='app/dashboard/page.tsx')s=s.replace(/^import Link .*\n/,'').replace(/\{process.env.INSTAGRAM_PILOT_ENABLED.*?<\/Link>\}/,'');
 if(f==='package.json')s=s.replace(' instagram.test.cjs','');
 if(f==='isolation.test.cjs')s=s.replace(/^.*await denied\('select \* from instagram_(connections|receipts).*\n/gm,'');
 if(f==='pilot-smoke.cjs')s=s.replace(",INSTAGRAM_PILOT_ENABLED:'false'",'').replace("['/api/webhook'", "['/api/instagram','/api/webhook'").replace(/.*hub.mode=subscribe.*\n/,'');
 if(/-----BEGIN .*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30}|github_pat_|AKIA[A-Z0-9]{16}|sb_secret_|eyJ[\w-]{15,}\.eyJ|(?:PASSWORD|SECRET|TOKEN|[A-Z_]+_KEY)\s*=\s*['"][^'"]{12}|C:\\Users\\|INSTAGRAM_PILOT|instagram_connections|instagram_receipts/i.test(s))throw Error('Manual review required for '+f);
 if(f==='.env.example'&&/^(?!NEXT_PUBLIC_SITE_URL=)[A-Z_]+=.+$/m.test(s))throw Error('Nonempty example');
 output.set(f,s);
}
for(const [f,s] of output){
 const to=path.join(dest,f);
 fs.mkdirSync(path.dirname(to),{recursive:true});
 fs.writeFileSync(to,s);
}
console.log(output.size+' files prepared in '+dest);

