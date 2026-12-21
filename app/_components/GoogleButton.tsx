'use client';
import {useEffect,useState} from 'react';

export default function GoogleButton(){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 useEffect(()=>{
  function reset(){setBusy(false)}
  window.addEventListener('pageshow',reset);
  return ()=>window.removeEventListener('pageshow',reset);
 },[]);
 async function start(){
  if(busy)return;
  setBusy(true);setError(false);
  try{
   const res=await fetch('/auth/google',{method:'POST',headers:{'X-LinkDrop-Auth':'google'},redirect:'error',signal:AbortSignal.timeout(12000)});
   if(!res.ok)throw Error();
   window.location.assign((await res.json()).url);
  }catch{setBusy(false);setError(true)}
 }
 return <div className="mb-5 text-center">
  <button type="button" className="flex w-full items-center justify-center gap-3 rounded-xl border border-neutral-300 py-3 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800" disabled={busy} aria-busy={busy} onClick={start}>
   <span aria-hidden className="text-lg font-bold text-blue-600">G</span>{busy?'Opening Google…':'Continue with Google'}
  </button>
  {error&&<p role="alert" className="mt-2 text-sm">Google couldn’t open. Try again or use email below.</p>}
  <p className="mt-4 text-xs opacity-70">or continue with email</p>
 </div>
}
