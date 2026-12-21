import {cookies} from 'next/headers';
import {randomBytes} from 'node:crypto';
import {redirect} from 'next/navigation';
import {requireUser} from '@/utils/supabase/server';
import {admin,audience,continuous,audienceKey,audienceRule,callback,env,graph,canConnect,checkAccess,freshProbe,probeWindow} from '@/lib/pilot';
import {decrypt} from '@/lib/crypto';
import {AppShell} from '../../_components/AppShell';
import {type Rule,valid} from '../../studio/model';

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
 if(action==='disconnect'||action==='stop'){
  const q=action==='stop'?table.update({armed_at:null}):table.delete();
  const result=await q.eq('owner_id',user.id);
  redirect(result.error?fail:'/dashboard/instagram');
 }
 const tester=String(form.get('tester'));
 const media=String(form.get('media'));
 const rule=String(form.get('rule'));
 const revision=Number(form.get('revision'));
 if(action==='audience'){
  if(env.INSTAGRAM_PILOT_SEND!=='true'||form.get('publicConfirm')!=='on'||!/^\d+$/.test(media))redirect(fail);
  const {data:w}=await db.from('workspaces').select('studio,revision').eq('owner_id',user.id).eq('revision',revision).maybeSingle();
  const selected=w&&valid(w.studio)&&w.studio.rules.find((r:Rule)=>r.id===rule);
  if(!selected||!audienceRule(w.studio,audienceKey(selected,true)))redirect(fail);
  const {data:c}=await db.from('instagram_connections').select('*').eq('owner_id',user.id).eq('instagram_id',String(form.get('account'))).maybeSingle();
  if(!c||Date.parse(c.expires_at)<=Date.now())redirect(fail);
  const list=await graph(decrypt(c.ciphertext),c.instagram_id+'/media?fields=id,caption,media_product_type&limit=20').catch(()=>null);
  const kind=selected.trigger==='Reel comment'?'REELS':'FEED';
  if(!list?.data?.some((p:{id:string;media_product_type:string})=>p.id===media&&p.media_product_type===kind))redirect(fail);
  const saved=await table.update({tester_id:null,media_id:media,rule_id:audienceKey(selected,true),revision,armed_at:new Date().toISOString()})
   .eq('owner_id',user.id).eq('instagram_id',c.instagram_id).select('owner_id').single();
  redirect(saved.error?fail:'/dashboard/instagram');
 }
 const send=action==='start'&&env.INSTAGRAM_PILOT_SEND==='true';
 if((!send&&action!=='capture')||form.get('confirm')!=='on'||!/^\d+$/.test(tester)||!/^\d+$/.test(media)||!rule||!Number.isInteger(revision))redirect(fail);
 const result=await table.update({tester_id:tester,media_id:media,rule_id:(send?'send:':'capture:')+rule,revision,armed_at:new Date().toISOString()})
 .eq('owner_id',user.id).eq('instagram_id',String(form.get('account'))).eq('probe_id',tester).eq('probe_media',media)
 .gt('expires_at',new Date().toISOString()).gt('probe_time',new Date(Date.now()-probeWindow).toISOString()).select('owner_id').maybeSingle();
 if(result.error)redirect('/dashboard/instagram?result=save-error');
 redirect(result.data?'/dashboard/instagram':'/dashboard/instagram?result=probe');
}
export default async function Instagram({searchParams}:{searchParams:Promise<{result?:string}>}){
 const {user,client}=await requireUser();
 const result=(await searchParams).result;
 if(!canConnect(user))return <AppShell variant="dashboard"><main className="mx-auto max-w-xl p-10"><h1 className="text-2xl font-semibold">Instagram connection</h1><p>Live mode is off. The operator must configure the HTTPS address, database and Meta app first.</p></main></AppShell>;
 const db=admin();
 const {data:c,error}=await db.from('instagram_connections').select('*').eq('owner_id',user.id).maybeSingle();
 if(error)throw Error('Apply pilot migrations first');
 const {data:w}=await client.from('workspaces').select('studio,revision').eq('owner_id',user.id).maybeSingle();
 const rules:Rule[]=w&&valid(w.studio)&&!w.studio.sample?w.studio.rules.filter((r:Rule)=>r.status==='Active'&&!r.gate&&!r.steps?.length&&r.trigger.endsWith('comment')):[];
 let posts:{id:string;caption?:string;media_product_type:string}[]=[];
 if(c)try{posts=(await graph(decrypt(c.ciphertext),c.instagram_id+'/media?fields=id,caption,media_product_type&limit=20')).data||[]}catch{posts=[]}
 const logs=await db.from('instagram_receipts').select('created_at,status').eq('owner_id',user.id).order('created_at',{ascending:false}).limit(10);
 const enabled=env.INSTAGRAM_PILOT_SEND==='true';
 const now=new Date().getTime();
 const fresh=c&&freshProbe(c,now);
 const checks=c&&result==='check'?await checkAccess(decrypt(c.ciphertext),c.instagram_id).catch(()=>null):null;
 const open=enabled&&audience(c?.rule_id)&&w&&audienceRule(w.studio,c.rule_id);
 const active=c?.armed_at&&(continuous(c.rule_id)||Date.parse(c.armed_at)+3600000>now)&&(audience(c.rule_id)?open:c.revision===w?.revision)&&Date.parse(c.expires_at)>now;
 return <AppShell variant="dashboard"><main className="mx-auto max-w-xl space-y-6 px-6 py-12">
 <h1 className="text-3xl font-semibold">Instagram connection</h1>
 {result==='failed'&&<p role="alert">Request failed. Check the selected account, media, active rule and permissions.</p>}
 {result==='save-error'&&<p role="alert">Could not save the test. Refresh and try again.</p>}
 {result==='probe'&&<p role="alert">Tester or media did not match a recent comment on an active connection. Check the latest sender and reel below.</p>}
 <p>{c?'@'+c.username+' · Authorization ends '+new Date(c.expires_at).toISOString():'No connected account'}</p>
 <p>Connect one Instagram Business or Creator profile to your workspace. Then save an active exact keyword rule, select its post or reel and enable replies. Reconnecting stops any active automation.</p>
 {result==='linked'&&<p role="alert">This profile is already connected to another workspace.</p>}
 <p>Choose exactly one profile in Meta.</p>
 <form action={connect}><button className="btn-primary">{c?'Reconnect':'Connect Instagram'}</button></form>
 {c&&<>
 <form method="get"><button name="result" value="check">Check Meta access</button></form>
 {checks&&<section className="space-y-2 rounded-2xl border p-5 break-words"><h2>Read-only Meta checks · {env.META_GRAPH_VERSION}</h2>
 <p>Token permissions · {checks[0]}</p>
 <p>Assigned Instagram account · {checks[2]}</p>
 <p>App subscription · {checks[3]}</p>
 <p>Conversation list (Instagram) · {checks[1]}</p>
 <p>Conversation list (default) · {checks[4]}</p>
 <p>Ellipses hide unrecognized words in permission errors. Keep trace IDs for Meta support.</p>
 <p>Read access does not guarantee permission to send a private reply.</p></section>}
 <p>{active?(open?'All commenters · '+open.name:enabled&&c.rule_id?.startsWith('send:')?'Reply test':'Capture only')+' until '+new Date(continuous(c.rule_id)?Date.parse(c.expires_at):Math.min(Date.parse(c.expires_at),Date.parse(c.armed_at)+3600000)).toISOString():'Sending is off.'}</p>
 <form action={change} className="flex gap-5"><button name="action" value="stop">Stop automation</button><button name="action" value="disconnect">Remove saved connection</button></form>
 {enabled&&rules.some(r=>r.mode==='Exact')&&posts.length>0&&<form action={change} className="grid gap-4 rounded-2xl border p-5">
 <h2 className="text-xl font-semibold">All commenters</h2>
 <input type="hidden" name="revision" value={w?.revision}/><input type="hidden" name="account" value={c.instagram_id}/>
 <label>Selected post or reel<select className="apple-input" name="media" required>{posts.filter(p=>['FEED','REELS'].includes(p.media_product_type)).map(p=><option key={p.id} value={p.id}>{p.media_product_type} · {p.caption?.slice(0,50)||p.id}</option>)}</select></label>
 <label>Exact keyword automation<select name="rule" className="apple-input">{rules.filter(r=>r.mode==='Exact').map(r=><option key={r.id} value={r.id}>{r.name} · {r.keywords}</option>)}</select></label>
 <label><input required type="checkbox" name="publicConfirm"/> Send the configured DM and optional public reply once per matching account per activation. Replies continue until you stop, change the rule or authorization expires. Starting again replaces the previous activation.</label>
 <button className="btn-primary" name="action" value="audience">Enable replies for all commenters</button></form>}
 <h2 className="text-xl font-semibold">Single tester</h2>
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
 </>}
 <h2 className="text-xl font-semibold">Recent delivery attempts</h2>
 {logs.data?.map(l=><p key={l.created_at}>{l.created_at} · {l.status}</p>)}
 </main></AppShell>
}

