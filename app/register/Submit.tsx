'use client';

import {useFormStatus} from 'react-dom';

export default function Submit(){
 const {pending}=useFormStatus();
 return <button type="submit" disabled={pending} aria-busy={pending}
  className="btn-primary disabled:cursor-wait disabled:opacity-70">
  {pending?'Creating account…':'Create account'}
 </button>;
}
