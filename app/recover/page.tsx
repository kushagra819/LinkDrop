import Link from 'next/link';
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {createClient} from '@supabase/supabase-js';
import {configured} from '@/utils/supabase/server';
import {allowAttempt} from '@/lib/attempts';
import {LinkDropLogo} from '../_components/LinkDropLogo';
import Submit from './Submit';

async function recover(form:FormData){
  'use server';
  if(!configured())redirect('/login');
  const jar=await cookies();
  const name='ld-recovery';
  const options={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/recover'};
  // Persist only the PKCE verifier. The recovery session stays in this request.
  const storage=new Map<string,string>();
  const key='recovery-code-verifier';
  const verifier=jar.get(name)?.value;
  if(verifier)storage.set(key,verifier);
  const {auth}=createClient(process.env.PILOT_SUPABASE_URL!,process.env.PILOT_SUPABASE_ANON_KEY!,{
    auth:{flowType:'pkce',storageKey:'recovery',autoRefreshToken:false,detectSessionInUrl:false,
      storage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>{storage.set(k,v)},removeItem:k=>{storage.delete(k)}}}
  });
  if(!form.has('code')){
    const email=String(form.get('email')||'').trim().toLowerCase();
    if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))redirect('/recover?error=1');
    if(!allowAttempt('request',email,2))redirect('/recover?step=sent');
    const site=process.env.PILOT_SITE_ORIGIN||process.env.NEXT_PUBLIC_SITE_URL;
    if(!site)redirect('/recover?error=1');
    const {error}=await auth.resetPasswordForEmail(email,{redirectTo:new URL('/recover',site).href});
    if(error?.status===429)redirect('/recover?error=limit');
    const fresh=storage.get(key);
    if(!error&&fresh)jar.set(name,fresh,{...options,maxAge:3600});
    redirect('/recover?step=sent');
  }
  const code=String(form.get('code')||'');
  const password=String(form.get('password')||'');
  if(!verifier||!validCode(code)||password.length<12||password.length>128)redirect('/recover?error=1');
  const {data,error}=await auth.exchangeCodeForSession(code);
  if(error||!data.session||!('redirectType' in data)||data.redirectType!=='recovery')redirect('/recover?error=1');
  jar.set(name,'',{...options,maxAge:0});
  const updated=await auth.updateUser({password});
  await auth.signOut({scope:'global'});
  if(updated.error)redirect('/recover?error=password');
  redirect('/login?reset=1');
}

function validCode(code:string){return /^[a-zA-Z0-9_-]{20,256}$/.test(code)}

export default async function Recovery({searchParams}:{searchParams:Promise<{step?:string,error?:string,code?:string}>}){
  if(!configured())redirect('/login');
  const {step,error,code}=await searchParams;
  const verify=code&&validCode(code)&&(await cookies()).has('ld-recovery');
  const sent=step==='sent'&&!code&&!error;
  return <main className="mx-auto max-w-md px-6 py-24">
    <LinkDropLogo/>
    <h1 className="my-6 text-3xl font-semibold">{sent?'Check your email':'Reset your password'}</h1>
    {sent?<p className="mb-6">If your account exists, open the latest reset link in this same browser and profile. Check spam too.</p>:<>
      {(error||(code&&!verify))&&<p role="alert">{error==='limit'?'Email limit reached. Check your inbox for the last link or try again later.':error==='password'?'Password update failed. Request another link and choose a different password.':'Open the latest link in the browser where you requested it, or request a new link.'}</p>}
      <form action={recover} className="my-6 grid gap-5">
        {verify?<><input type="hidden" name="code" value={code}/>
          <label>New password · 12–128 characters<input required name="password" type="password" minLength={12} maxLength={128} autoComplete="new-password" className="apple-input mt-2"/></label></>:<>
          <p>Open the email link in this same browser and profile.</p>
          <label>Email<input required autoComplete="email" type="email" name="email" maxLength={254} className="apple-input mt-2"/></label></>}
        <Submit verify={!!verify}/>
      </form>
    </>}
    {sent&&<Link className="mr-6 underline" href="/recover">Request another link</Link>}
    <Link href="/login">Back to sign in</Link>
  </main>;
}
export const dynamic = 'force-dynamic';
