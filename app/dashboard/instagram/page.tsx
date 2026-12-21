import {accessAdvice} from '../../studio/onboarding';
import ChooseMedia from './ChooseMedia';
import {cookies} from 'next/headers';
import {randomBytes} from 'node:crypto';
import {redirect} from 'next/navigation';
import {requireUser} from '@/utils/supabase/server';
import {admin,audience,grants,grantUpdate,audienceKey,audienceRule,callback,env,graph,canConnect,checkAccess,freshProbe,probeWindow} from '@/lib/pilot';
import {decrypt} from '@/lib/crypto';
import {AppShell} from '../../_components/AppShell';
import {type Rule,valid,commentReady,inSchedule} from '../../studio/model';

async function connect(){
 'use server';
 const {user}=await requireUser();
 if(!canConnect(user))redirect('/dashboard/instagram');
 const state=randomBytes(32).toString('hex');
 (await cookies()).set('ig_connect',user.id+'.'+state,{secure:true,httpOnly:true,sameSite:'lax',maxAge:600,path:'/'});
 const query=new URLSearchParams({client_id:env.META_APP_ID!,config_id:env.META_CONFIG_ID!,redirect_uri:callback(),state,response_type:'code'});
 redirect('https://www.facebook.com/dialog/oauth?'+query);
}
async function change(form:FormData){
 'use server';
 const {user}=await requireUser();
 if(!canConnect(user))redirect('/dashboard/instagram');
 const db=admin();
 const table=db.from('instagram_connections');
 const action=form.get('action');
 const fail='/dashboard/instagram?result=failed';
 if(action==='restore'){
  const {data:link}=await table.select('instagram_id,ciphertext').eq('owner_id',user.id).eq('instagram_id',String(form.get('account'))).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(!link)redirect(fail);
  let ok=false;
  try{
   const response=await graph(decrypt(link.ciphertext),link.instagram_id+'/subscribed_apps?subscribed_fields=comments'+(env.INSTAGRAM_MESSAGING==='true'?',messages':''),{});
   ok=!!response.success;
  }catch{}
  redirect('/dashboard/instagram?result='+(ok?'check':'subscription'));
 }
 if((action==='pause-delivery'||action==='resume-delivery')&&env.INSTAGRAM_OUTBOX==='true'){
  const saved=await table.update({delivery_paused:action==='pause-delivery'}).eq('owner_id',user.id).eq('instagram_id',String(form.get('account'))).select('owner_id').single();
  redirect(saved.error?fail:'/dashboard/instagram');
 }
 if(action==='disconnect'||action==='stop'){
  const q=action==='stop'?table.update({armed_at:null}):table.delete();
  const result=await q.eq('owner_id',user.id);
  redirect(result.error?fail:'/dashboard/instagram');
 }
 const tester=String(form.get('tester'));
 const media=String(form.get('media'));
 const rule=String(form.get('rule'));
 const revision=Number(form.get('revision'));
 if(action==='remove'){
  const {data:row}=await table.select('*').eq('owner_id',user.id).eq('instagram_id',String(form.get('account'))).maybeSingle();
  if(!row||row.armed_at!==form.get('version'))redirect(fail);
  const remaining=grants(row).filter(g=>g.media_id!==media);
  const saved=await db.from('instagram_connections').update(grantUpdate(remaining,row.armed_at))
   .eq('owner_id',user.id).eq('instagram_id',row.instagram_id).eq('armed_at',row.armed_at).select('owner_id').single();
  redirect(saved.error?fail:'/dashboard/instagram');
 }
 if(action==='audience'){
  if(env.INSTAGRAM_PILOT_SEND!=='true'||form.get('publicConfirm')!=='on'||!/^\d+$/.test(media))redirect(fail);
  const {data:w}=await db.from('workspaces').select('studio,revision').eq('owner_id',user.id).eq('revision',revision).maybeSingle();
  const selected=w&&valid(w.studio)&&w.studio.rules.find((r:Rule)=>r.id===rule);
  if(!selected||selected.ends&&selected.ends<=Date.now()||!audienceRule(w.studio,audienceKey(selected,true)))redirect(fail);
  const {data:c}=await db.from('instagram_connections').select('*').eq('owner_id',user.id).eq('instagram_id',String(form.get('account'))).maybeSingle();
  if(!c||c.delivery_paused||Date.parse(c.expires_at)<=Date.now())redirect(fail);
  const list=await graph(decrypt(c.ciphertext),c.instagram_id+'/media?fields=id,caption,media_product_type&limit=20').catch(()=>null);
  const kind=selected.trigger==='Reel comment'?'REELS':'FEED';
  if(!list?.data?.some((p:{id:string;media_product_type:string})=>p.id===media&&p.media_product_type===kind))redirect(fail);
  const existing=grants(c);
  if(existing.some(g=>g.media_id===media)||(c.armed_at&&!existing.length&&Date.parse(c.armed_at)+3600000>Date.now()))redirect(fail);
  const next=[...existing,{media_id:media,rule_id:audienceKey(selected,true),armed_at:new Date().toISOString()}];
  const update=table.update(grantUpdate(next,c.armed_at)).eq('owner_id',user.id).eq('instagram_id',c.instagram_id).eq('expires_at',c.expires_at);
  const saved=await (c.armed_at?update.eq('armed_at',c.armed_at):update.is('armed_at',null)).select('owner_id').single();
  redirect(saved.error?fail:'/dashboard/instagram?result='+(selected.starts&&selected.starts>Date.now()?'scheduled':'activated'));
 }
 const send=action==='start'&&env.INSTAGRAM_PILOT_SEND==='true';
 if((!send&&action!=='capture')||form.get('confirm')!=='on'||!/^\d+$/.test(tester)||!/^\d+$/.test(media)||!rule||!Number.isInteger(revision))redirect(fail);
 const {data:current}=await db.from('instagram_connections').select('*').eq('owner_id',user.id).maybeSingle();
 if(!current||grants(current).length)redirect(fail);
 const testerUpdate=table.update({tester_id:tester,media_id:media,rule_id:(send?'send:':'capture:')+rule,revision,armed_at:new Date().toISOString()})
 .eq('owner_id',user.id).eq('instagram_id',String(form.get('account'))).eq('probe_id',tester).eq('probe_media',media)
 .gt('expires_at',new Date().toISOString()).gt('probe_time',new Date(Date.now()-probeWindow).toISOString());
 const result=await (current.armed_at?testerUpdate.eq('armed_at',current.armed_at):testerUpdate.is('armed_at',null)).select('owner_id').maybeSingle();
 if(result.error)redirect('/dashboard/instagram?result=save-error');
 redirect(result.data?'/dashboard/instagram':'/dashboard/instagram?result=probe');
}
export default async function Instagram({searchParams}:{searchParams:Promise<{result?:string;rule?:string}>}){
 const {user,client}=await requireUser();
 const {result,rule:selected}=await searchParams;
 if(!canConnect(user))return <AppShell variant="dashboard"><main className="mx-auto max-w-xl p-10"><h1 className="text-2xl font-semibold">Instagram connection</h1><p>Instagram access is unavailable for this workspace. You can still prepare a reply.</p><a className="underline" href="/dashboard">Return to workspace</a><p>Contact the workspace owner if you expected access.</p></main></AppShell>;
 const db=admin();
 const {data:c,error}=await db.from('instagram_connections').select('*').eq('owner_id',user.id).maybeSingle();
 if(error)throw Error('Apply pilot migrations first');
 const {data:w}=await client.from('workspaces').select('studio,revision').eq('owner_id',user.id).maybeSingle();
 const rules:Rule[]=w&&valid(w.studio)&&!w.studio.sample?w.studio.rules.filter((r:Rule)=>commentReady(r,env.INSTAGRAM_MESSAGING==='true')):[];
 let posts:{id:string;caption?:string;media_product_type:string}[]=[];
 if(c)try{posts=(await graph(decrypt(c.ciphertext),c.instagram_id+'/media?fields=id,caption,media_product_type,permalink,timestamp&limit=20')).data||[]}catch{posts=[]}
 const logs=await db.from('instagram_receipts').select('created_at,status').eq('owner_id',user.id).order('created_at',{ascending:false}).limit(10);
 const delivery=env.INSTAGRAM_OUTBOX==='true'?await db.from('instagram_outbox').select('state,stage,status,created_at').eq('owner_id',user.id).in('state',['failed','uncertain','waiting','sending']).order('created_at',{ascending:false}).limit(20):null;
 const history=env.INSTAGRAM_OUTBOX==='true'?await db.from('instagram_outbox').select('comment_id,media,created_at,events,status').eq('owner_id',user.id).order('created_at',{ascending:false}).limit(50):null;
 const enabled=env.INSTAGRAM_PILOT_SEND==='true';
 const now=new Date().getTime();
 const fresh=c&&freshProbe(c,now);
 let checks:string[]|null=null;
 const checking=result==='connected'||result==='check';
 if(c&&checking)try{checks=await checkAccess(decrypt(c.ciphertext),c.instagram_id)}catch{checks=null}
 const uploads=grants(c);
 const open=enabled&&audience(c?.rule_id)&&w&&audienceRule(w.studio,c.rule_id);
 const active=!c?.delivery_paused&&c?.armed_at&&(uploads.length>0||(Date.parse(c.armed_at)+3600000>now&&(audience(c.rule_id)?open:c.revision===w?.revision)))&&Date.parse(c.expires_at)>now;
 return <AppShell variant="dashboard"><main className="mx-auto max-w-xl space-y-6 px-6 py-12">
 <a href="/dashboard" className="text-sm underline">← Workspace</a>
 <h1 className="text-3xl font-semibold">{c?'Instagram connection':'Connect Instagram'}</h1>
 {!c&&<section className="space-y-3 rounded-2xl border p-5">
 <h2 className="font-semibold">Before you connect</h2>
 <ol className="list-decimal space-y-2 pl-5">
 <li>Use a Business or Creator profile. For a personal profile, open Instagram settings, find Account type and tools and switch to a professional account.</li>
 <li>Sign in to Meta with the account that manages the profile. Choose just one Instagram account.</li>
 <li>Allow profile, comment and message access. LinkDrop starts sending only after you confirm an upload.</li></ol>
 <p className="text-sm">No developer account or API keys needed. Enter your Instagram password only on Instagram.</p></section>}
 {result==='restart'&&<p role="alert">The connection link expired or could not be verified. Start again in this tab.</p>}
 {result==='cancelled'&&<p role="status">Connection cancelled. Your saved settings are unchanged.</p>}
 {result==='none'&&<p role="alert">Meta returned no Instagram profile. Check your professional account and business access, then try again.</p>}
 {result==='multiple'&&<p role="alert">More than one profile was selected. Try again and select only the account for this workspace.</p>}
 {result==='scheduled'&&active&&uploads.length>0&&<p role="status">Upload linked. Replies start at the scheduled time shown below.</p>}
 {result==='activated'&&active&&uploads.length>0&&<p role="status">Replies enabled. Try a matching comment from another account, then check the Inbox.</p>}
 {c&&checking&&<p role="status">{checks?accessAdvice(checks):'Could not check permissions. Try again in connection diagnostics.'}</p>}
 {c&&(result==='subscription'||checks?.[3]==='Not confirmed')&&<form action={change} className="space-y-2 rounded-xl border p-4">
 <p role="alert">Event access is unconfirmed. Restore it so LinkDrop can receive activity without resetting your rules.</p>
 <input type="hidden" name="account" value={c.instagram_id}/><button name="action" value="restore" className="btn-primary">Restore event access</button></form>}
 {result==='failed'&&<p role="alert">Request failed. Check the selected account, media, active rule and permissions.</p>}
 {result==='save-error'&&<p role="alert">Could not save the test. Refresh and try again.</p>}
 {result==='probe'&&<p role="alert">Tester or media did not match a recent comment on an active connection. Check the latest sender and reel below.</p>}
 {c&&Date.parse(c.expires_at)>=now+86400000&&Date.parse(c.expires_at)<now+7*86400000&&<p role="alert">Access expires within a week. Check back for renewal and reconnect if the expiry date stays unchanged.</p>}
 {c&&Date.parse(c.expires_at)<now+86400000&&<p role="alert">Instagram access is expiring or expired. Reconnect to renew access, then enable your uploads again.</p>}
 <p>{c?'@'+c.username+' · Authorization ends '+new Date(c.expires_at).toISOString():'No connected account'}</p>
 <p>{c?'Reconnecting stops active replies and cancels queued Instagram follow-ups.':'Select one Instagram Business or Creator profile in Meta.'}</p>
 {result==='linked'&&<p role="alert">This profile is already connected to another workspace.</p>}

 <form action={connect}><button className="btn-primary">{c?'Reconnect Instagram':'Continue with Meta'}</button></form>
 {c&&<>
 {env.INSTAGRAM_OUTBOX==='true'&&<form action={change} className="space-y-2 rounded-xl border p-4">
 <input type="hidden" name="account" value={c.instagram_id}/>
 <p>{c.delivery_paused?'Sending paused. New comments will be skipped.':'Pause to stop new replies and hold queued messages. Requests already sent cannot be recalled.'}</p>
 <button className="btn-primary" name="action" value={c.delivery_paused?'resume-delivery':'pause-delivery'}>{c.delivery_paused?'Resume delivery':'Pause delivery'}</button>
 </form>}
 <details open={result==="check"}><summary className="cursor-pointer">Connection diagnostics</summary><form method="get"><button name="result" value="check">Check Meta access</button></form>
 {checks&&<section className="space-y-2 rounded-2xl border p-5 break-words"><h2>Read-only Meta checks · {env.META_GRAPH_VERSION}</h2>
 <p>Token permissions · {checks[0]}</p>
 <p>Assigned Instagram account · {checks[2]}</p>
 <p>App subscription · {checks[3]}</p>
 <p>Conversation list (Instagram) · {checks[1]}</p>
 <p>Conversation list (default) · {checks[4]}</p>
 <p>Ellipses hide unrecognized words in permission errors. Keep trace IDs for Meta support.</p>
 <p>Read access does not guarantee permission to send a private reply.</p></section>}</details>
 {uploads.length>0?<section className="grid gap-3"><h2 className="text-xl font-semibold">Connected uploads · {uploads.length}</h2>
 {uploads.map(g=>{
 const rule=w&&audienceRule(w.studio,g.rule_id);
 const post=posts.find(p=>p.id===g.media_id);
 return <form key={g.media_id} action={change} className="rounded-xl border p-4 space-y-2">
 <b>{rule?.name||'Rule changed or removed'}</b>
 <p>{post?.caption?.slice(0,100)||g.media_id}</p>
 <p>{rule&&active&&enabled?(inSchedule(rule,now)?'Live · '+(rule.mode==='Any'?'Any comment':rule.keywords):rule.starts&&rule.starts>now?'Scheduled · '+new Date(rule.starts).toISOString():'Schedule ended'):'Not sending · Check rule and connection'}</p>
 <input type="hidden" name="media" value={g.media_id}/><input type="hidden" name="account" value={c.instagram_id}/>
 <input type="hidden" name="version" value={c.armed_at}/>
 <button name="action" value="remove" className="underline">Stop on this upload</button></form>
 })}</section>:<p>{active?(open?'All commenters · '+open.name:enabled&&c.rule_id?.startsWith('send:')?'Reply test':'Capture only')+' until '+new Date(Math.min(Date.parse(c.expires_at),Date.parse(c.armed_at)+3600000)).toISOString():'Sending is off.'}</p>}
 {active&&!uploads.length&&<p>Responding only on {posts.find(p=>p.id===c.media_id)?.caption?.slice(0,100)||c.media_id}</p>}
 {!posts.length&&<p>No posts or reels available. Check Instagram access or reconnect.</p>}
 <form action={change} className="flex gap-5"><button name="action" value="stop">Stop all replies</button><button name="action" value="disconnect">Remove saved connection</button></form>
 {!rules.length&&<a href="/dashboard?view=automations&compose=1" className="btn-primary">Write your first reply →</a>}
 {!enabled&&<p>Sending is disabled. You can still save rules for later.</p>}
 {!c.delivery_paused&&enabled&&Date.parse(c.expires_at)>now&&rules.length>0&&posts.length>0&&<form id="activate" action={change} className="grid gap-4 rounded-2xl border p-5">
 <h2 className="text-xl font-semibold">Review and go live</h2>
 <input type="hidden" name="revision" value={w?.revision}/><input type="hidden" name="account" value={c.instagram_id}/>
 <ChooseMedia linked={uploads.map(g=>g.media_id)} handle={c.username} rules={rules} posts={posts} selected={selected}/>
 </form>}
 {!uploads.length&&<details><summary className="cursor-pointer">Advanced · Test with one account</summary>
 <p>With testing stopped, comment LINKDROP TEST from your second account on the selected post or reel. Refresh and start within 10 minutes. Reconnecting clears the tester match.</p>
 {c.probe_id&&<p>Latest probe · {c.probe_time} · media {c.probe_media} · sender {c.probe_id}</p>}
 <p>Removing a connection deletes the saved token here. Revoke access in Instagram to remove app permissions.</p>
 {Date.parse(c.expires_at)<=now?<p>Authorization expired. Reconnect before testing.</p>:!posts.length?<p>No media available. Check the connection.</p>:!rules.length?<p>Save an active post or reel comment rule without a follow gate first.</p>:!fresh?<p>{active?'Stop the test before selecting another tester.':'Waiting for a fresh LINKDROP TEST comment.'}</p>:
 <form action={change} className="grid gap-5">
 <input type="hidden" name="revision" value={w?.revision}/><input type="hidden" name="account" value={c.instagram_id}/>
 <label>Post or reel<select className="apple-input" name="media" required>{posts.filter(p=>p.id===c.probe_media&&['FEED','REELS'].includes(p.media_product_type)).map(p=><option key={p.id} value={p.id}>{p.media_product_type} · {p.caption?.slice(0,50)||p.id}</option>)}</select></label>
 <label>Matching automation<select name="rule" className="apple-input">{rules.map(r=><option key={r.id} value={r.id}>{r.trigger} · {r.name}</option>)}</select></label>
 <label>Tester Instagram ID from a comment event<input required className="apple-input" name="tester" pattern="[0-9]+"/></label>
 <label><input required type="checkbox" name="confirm"/> Save one matching tester comment to CRM and Inbox. Expires after one hour or a workspace edit.</label>
 <button className="btn-primary" name="action" value="capture">Capture only · No replies</button>
 {enabled&&<button name="action" value="start">Send one real private reply and configured public reply</button>}</form>}
 </details>}</>}
 {delivery&&<section className="space-y-2 rounded-xl border p-4">
 <h2 className="text-xl font-semibold">Comment delivery queue</h2>
 {delivery.error?<p role="alert">Queue unavailable. Check database setup.</p>:!delivery.data?.length?<p>No pending or failed replies.</p>:<>
 <p>Showing up to 20 recent items. Check Instagram before manually replying to an unconfirmed message.</p>
 {delivery.data.map((item,i)=><p key={i}><b>{item.state}</b> · {item.stage} · {item.status} · {item.created_at}</p>)}</>}
 </section>}
 {history&&<section id="execution-history" className="space-y-3 rounded-xl border p-4">
 <h2 className="text-xl font-semibold">Automation history</h2>
 <p>Latest 50 matched comments · Times in UTC</p>
 {history.error?<p role="alert">History unavailable.</p>:!history.data.length?<p>Matched comments will appear here.</p>:history.data.map(item=><details key={item.comment_id} className="border-t py-3">
 <summary className="cursor-pointer">{posts.find(p=>p.id===item.media)?.caption?.slice(0,45)||'Upload '+item.media} · {item.status}</summary>
 <p>Comment {item.comment_id} · Queued {item.created_at}</p>
 <ol>{item.events?.map((e:{at:string;stage:string;attempt:number;state:string;status:string},i:number)=><li key={i}>{e.at} · {e.stage} · Attempt {e.attempt} · {e.state==='sending'?'Submitting':e.status}</li>)}</ol>
 </details>)}</section>}
 <h2 className="text-xl font-semibold">Recent delivery attempts</h2>
 {logs.data?.map(l=><p key={l.created_at}>{l.created_at} · {l.status}</p>)}
 </main></AppShell>
}

