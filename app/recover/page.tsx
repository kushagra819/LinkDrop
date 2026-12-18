import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@supabase/supabase-js';
import {configured} from '@/utils/supabase/server';
import {allowAttempt} from '@/lib/attempts';
import {LinkDropLogo} from '../_components/LinkDropLogo';

async function recover(form:FormData){
  'use server';
  if(!configured())redirect('/login');
  const email=String(form.get('email')||'').trim().toLowerCase();
  if(!email||email.length>254)redirect('/recover?error=1');
  // Do not persist the one-time recovery session in the user's browser.
  const {auth}=createClient(process.env.PILOT_SUPABASE_URL!,process.env.PILOT_SUPABASE_ANON_KEY!,
    {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  if(!form.has('code')){
    if(allowAttempt('request',email,2))await auth.resetPasswordForEmail(email);
    redirect('/recover?step=verify');
  }
  const token=String(form.get('code')).trim();
  const password=String(form.get('password')||'');
  const failed='/recover?step=verify&error=1';
  if(!/^\d{6,10}$/.test(token)||password.length<12||password.length>128||
    !allowAttempt('verify',email,5))redirect(failed);
  const verified=await auth.verifyOtp({email,token,type:'recovery'});
  if(verified.error||!verified.data.session)redirect(failed);
  const updated=await auth.updateUser({password});
  await auth.signOut({scope:'global'});
  if(updated.error)redirect(failed);
  redirect('/login?reset=1');
}

export default async function Recovery({searchParams}:{searchParams:Promise<{step?:string,error?:string}>}){
  if(!configured())redirect('/login');
  const {step,error}=await searchParams;
  const verify=step==='verify';
  return <main className="mx-auto max-w-md px-6 py-24">
    <LinkDropLogo/>
    <h1 className="my-6 text-3xl font-semibold">Reset your password</h1>
    <p>{verify?'If the email belongs to a pilot account, check its inbox for a code.':'Enter your workspace email to request a one-time code.'}</p>
    {error&&<p role="alert" className="mt-4 text-red-600">Reset failed. Check your details or request a fresh code.</p>}
    <form action={recover} className="my-6 grid gap-5">
      <label>Email<input required autoComplete="email" type="email" name="email" className="apple-input mt-2"/></label>
      {verify&&<>
        <label>Email code<input required name="code" autoComplete="one-time-code" inputMode="numeric" className="apple-input mt-2"/></label>
        <label>New password · 12 characters minimum<input required name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" className="apple-input mt-2"/></label>
      </>}
      <button className="btn-primary py-3">{verify?'Update password':'Send code'}</button>
    </form>
    {verify&&<Link className="mr-6 underline" href="/recover">Request another code</Link>}
    <Link href="/login">Back to sign in</Link>
  </main>;
}
export const dynamic = 'force-dynamic';
