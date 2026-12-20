'use client';
import {useFormStatus} from 'react-dom';

export default function Submit({verify}:{verify:boolean}){
  const {pending}=useFormStatus();
  return <button type="submit" className="btn-primary py-3" disabled={pending} aria-busy={pending}>
    {pending?'Please wait…':verify?'Update password':'Send reset link'}
  </button>;
}
