'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {plans,type Plan} from './access';

export type Payment={id:string;customer:string;plan:Plan;amount:number;reference:string;state:string;submitted:string;valid_until:string|null;promo?:string};
export type Subscription={plan:Plan;kind:'Free'|'Trial'|'Paid';expires:string|null;reset:string;used:number;cap:number;eligible:boolean;connected:boolean;paused:boolean;payments:Payment[]};
export const displayPlan=(plan:Plan)=>plan==='Agency'?'Scale':plan;
export const rupees=(amount:number)=>'₹'+(amount/100).toLocaleString('en-IN',{maximumFractionDigits:2});
export async function billingRequest(op:string,fields:object={}){
 const response=await fetch('/api/billing',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...fields}),signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error();
 return response.json();
}
export function Billing({info,manage}:{info:Subscription;manage:boolean}){
 const [plan,choose]=useState<Plan>(info.kind==='Paid'?info.plan:'Studio');
 const [code,promo]=useState('');
 const [amount,quote]=useState<number>();
 const [pending,wait]=useState('');
 const [message,tell]=useState('');
 const router=useRouter();
 const email=process.env.NEXT_PUBLIC_CONTACT_EMAIL;
 const open=info.payments.find(p=>p.state==='Pending');
 async function run(op:string,reference?:string){
  if(pending)return;
  wait(op);tell('');
  try{
   const result=await billingRequest(op,{plan,code,amount,reference});
   if(op==='quote'){quote(result.amount);return}
   tell(op==='trial'?'Trial activated.':'Reference submitted. Access changes after verification.');
   quote(undefined);
   if(op==='trial'&&window.location.search!=='?view=billing'){
    router.replace('/dashboard?view=billing',{scroll:false});
   }else router.refresh();
  }catch{tell(op==='quote'?'Check your promo code and selected plan.':'Could not confirm this change. Refresh and check your history before retrying.')}
  finally{wait('')}
 }
 return <article className="subscription">
 <header><h2>{displayPlan(info.plan)} {info.kind==='Trial'?'trial':''}</h2>
 {info.expires&&<b>Ends {new Date(info.expires).toLocaleDateString()}</b>}</header>
 <p>{info.used.toLocaleString()} of {info.cap.toLocaleString()} comment matches used · {info.kind==='Trial'?'Trial ends':'Resets'} {new Date(info.reset).toLocaleDateString()}</p>
 <progress max={info.cap} value={Math.min(info.used,info.cap)} aria-label="Comment matches"/>
 <p>One matched comment counts once, including its public reply. Retries and inbox replies don’t add to this count. Delivery can still fail.</p>
 {info.used>=info.cap?<p role="alert">Match limit reached. New matches stop until capacity returns. Skipped comments won’t replay.</p>:info.used>=info.cap*.8&&<p role="status">You have {info.cap-info.used} matches left. Review your next campaign before it starts.</p>}
 {info.paused&&<p role="alert">Your workspace is paused. Contact support.</p>}
 {manage&&!info.paused&&<>
 {info.eligible&&<div className="trialOffer"><h3>Try Studio for 14 days</h3><p>500 total matches, 15 active rules, 500 contacts and five seats. No card or automatic renewal. Start when your campaign is ready.</p>
 <button className="primary" disabled={!!pending} onClick={()=>run('trial')}>{pending==='trial'?'Starting…':'Start my 14 days'}</button></div>}
 {!info.connected&&info.kind==='Free'&&<a href="/dashboard/instagram">Connect Instagram to check trial eligibility →</a>}
 {open?<p role="status">Awaiting verification · {displayPlan(open.plan)} · {rupees(open.amount)} · reference ending {open.reference}</p>:<details>
 <summary>{info.kind==='Paid'?'Renew access':'Upgrade with a manual payment'}</summary>
 <p>30 days per payment. Renewals extend your current term. A paid subscription replaces a trial immediately. There is no automatic debit.</p>
 <form onSubmit={e=>{e.preventDefault();void run('quote')}}>
 <label>Plan<select value={plan} onChange={e=>{choose(e.target.value as Plan);quote(undefined)}}>
 {(['Studio','Agency'] as Plan[]).filter(p=>info.kind!=='Paid'||p===info.plan).map(p=><option key={p} value={p}>{displayPlan(p)} · ₹{plans[p].price}</option>)}</select></label>
 <label>Promo code (optional)<input pattern="[a-zA-Z0-9]{4,20}" maxLength={20} value={code} onChange={e=>{promo(e.target.value.toUpperCase());quote(undefined)}}/></label>
 <button disabled={!!pending}>{pending==='quote'?'Checking…':'Check price'}</button></form>
 {amount!==undefined&&<><h3>Amount due · {rupees(amount)}</h3>
 <p>{email?<a href={'mailto:'+email+'?subject='+encodeURIComponent('LinkDrop payment instructions · '+displayPlan(plan)+' · '+rupees(amount))}>Request transfer instructions from {email}</a>:'Contact your LinkDrop operator for transfer instructions.'} Verify the recipient before paying. Never share a PIN, OTP or bank password.</p>
 <form onSubmit={e=>{e.preventDefault();void run('submit',String(new FormData(e.currentTarget).get('reference')))}}><label>Transfer reference after payment<input required name="reference" pattern="[A-Za-z0-9]{8,32}" minLength={8} maxLength={32} placeholder="8–32 letters or digits"/></label><button disabled={!!pending} className="primary">{pending==='submit'?'Submitting…':'Submit for verification'}</button></form></>}
 </details>}
 <div role="status">{message}</div>
 {!!info.payments.length&&<details><summary>Payment history</summary>{info.payments.map(p=><p key={p.id}>{new Date(p.submitted).toLocaleDateString()} · {displayPlan(p.plan)} · {rupees(p.amount)} · …{p.reference} · {p.state}{p.valid_until?' · Through '+new Date(p.valid_until).toLocaleDateString():''}</p>)}</details>}
 </>}
 </article>
}
