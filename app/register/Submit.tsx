'use client';

import {useFormStatus} from 'react-dom';

export default function Submit({login=false}:{login?:boolean}){
 const {pending}=useFormStatus();
 return <button type="submit" disabled={pending} aria-busy={pending}
  className="btn-primary w-full min-h-[44px] disabled:cursor-wait disabled:opacity-70">
  {login?(pending?'Signing in…':'Sign in'):(pending?'Creating account…':'Create account')}
 </button>;
}
