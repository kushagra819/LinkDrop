'use client';
import {useState,useEffect} from 'react';
import {billingRequest,displayPlan,rupees,type Payment} from '../studio/Billing';

type Ledger={funnel?:{trials:number;converted:number;paying:number};payments:Payment[];codes:{code:string;percent:number;expires:string}[]};
export default function Payments({who,reload}:{who:(id:string)=>string;reload:()=>void}){
 const [ledger,set]=useState<Ledger>();
 const [busy,wait]=useState(false);
 const [error,fail]=useState('');
 useEffect(()=>{
  let active=true;
  billingRequest('inbox').then(result=>{if(active)set(result)}).catch(()=>{if(active)fail('Cannot load payment records.')});
  return ()=>{active=false};
 },[]);
 async function act(op:string,fields:object){
  if(busy)return;
  wait(true);fail('');
  try{set(await billingRequest(op,fields));reload()}
  catch{fail('Change unconfirmed. Refresh and check the payment amount, reference and current status.')}
  finally{wait(false)}
 }
 return <div className="payments">
 <h3>Transfer verification</h3>
 {ledger?.funnel&&<p>{ledger.funnel.trials} trials started · {ledger.funnel.converted} trials converted · {ledger.funnel.paying} current paid subscriptions</p>}
 <p>Verify the exact reference, payer and amount in your own bank records. A submitted reference alone does not prove payment. Approval grants 30 days.</p>
 {error&&<p role="alert">{error}</p>}
 <button disabled={busy} onClick={()=>act('inbox',{})}>Refresh payments</button>
 {ledger&&!ledger.payments.some(p=>p.state==='Pending')&&<p>No payments awaiting review.</p>}
 {ledger?.payments.filter(p=>p.state==='Pending').map(p=><form key={p.id} onSubmit={e=>{
  e.preventDefault();
  const fields=new FormData(e.currentTarget);
  const decision=fields.get('decision');
  const amount=Math.round(Number(fields.get('amount'))*100);
  if(decision==='Verified'&&amount!==p.amount)return fail('Enter the amount received in rupees. It must match the quote.');
  if(confirm((decision==='Verified'?'Grant 30 days of '+displayPlan(p.plan)+' to ':'Reject the reference from ')+who(p.customer)+'?'))
   void act('review',{id:p.id,reason:fields.get('reason'),decision,amount});
 }}>
 <strong>{who(p.customer)} · {displayPlan(p.plan)} · {rupees(p.amount)}</strong>
 <p>Reference {p.reference} · {new Date(p.submitted).toLocaleString()} {p.promo&&'· '+p.promo}</p>
 <label>Decision<select name="decision" required defaultValue=""><option value="" disabled>Select</option><option value="Verified">Verified in bank</option><option value="Rejected">Reject</option></select></label>
 <label>Received ₹<input name="amount" type="number" min="0" step=".01"/></label>
 <label>Audit note<input name="reason" required minLength={3} maxLength={160}/></label><button disabled={busy}>Review decision</button></form>)}
 {ledger&&<><details><summary>Payment history · latest 200 submissions</summary>
 {ledger.payments.map(p=><p key={p.id}>{who(p.customer)} · {p.state} · {displayPlan(p.plan)} · {rupees(p.amount)} · …{p.reference.slice(-4)} · {new Date(p.submitted).toLocaleDateString()}</p>)}</details>
 <details><summary>Promotional codes</summary><p>Valid for 30 days, once per workspace per code. Discounts apply to a single payment.</p>
 <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void act('promo',{code:f.get('code'),percent:Number(f.get('percent'))})}}>
 <label>Code<input required name="code" pattern="[A-Za-z0-9]{4,20}" maxLength={20}/></label>
 <label>Discount %<input required name="percent" type="number" min="1" max="50"/></label>
 <button disabled={busy}>Create code</button></form>
 {ledger.codes.map(c=><p key={c.code}>{c.code} · {c.percent}% · through {new Date(c.expires).toLocaleDateString()}</p>)}</details></>}
 </div>
}
