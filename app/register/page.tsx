import GoogleButton from '../_components/GoogleButton';
import {googleOrigin} from '@/lib/google';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@supabase/supabase-js';
import {configured} from '@/utils/supabase/server';
import {allowAttempt} from '@/lib/attempts';
import {LinkDropLogo} from '../_components/LinkDropLogo';
import Submit from './Submit';

async function register(form:FormData){
 'use server';
 const email=String(form.get('email')||'').trim().toLowerCase();
 const password=String(form.get('password')||'');
 if(!configured()||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||password.length<12||password.length>128)redirect('/register?error=1');
 if(!allowAttempt('register',email,2))redirect('/register?error=limit');
 const {auth}=createClient(process.env.PILOT_SUPABASE_URL!,process.env.PILOT_SUPABASE_ANON_KEY!,
  {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {error}=await auth.signUp({email,password,options:{emailRedirectTo:new URL('/login',process.env.NEXT_PUBLIC_SITE_URL!).href}});
 if(error?.status===429||error?.code==='over_email_send_rate_limit')redirect('/register?error=limit');
 if(error&&error.code!=='user_already_exists')redirect('/register?error=1');
 redirect('/register?check=1');
}

export default async function Register({searchParams}:{searchParams:Promise<{check?:string;error?:string}>}){
 if(!configured())redirect('/login');
 const query=await searchParams;
 return <main className="mx-auto max-w-md px-6 py-20">
  <LinkDropLogo/>
  <h1 className="my-6 text-3xl font-semibold">{query.check?'Check your email':'Create your account'}</h1>
  {!query.check&&<p className="mb-6 leading-relaxed">Verify your email, name your workspace and connect Instagram through Meta. Use a new password for LinkDrop.</p>}
  {query.check?<p>For a new account, open the confirmation link in your email before signing in. If you already have an account, sign in or reset your password.</p>:<>
   {query.error&&<p role="alert" className="mb-4 rounded-lg border p-3">{query.error==='limit'
    ?'Too many attempts. Check your inbox and spam for the latest confirmation email before trying again. If you already confirmed, sign in below.'
    :'Registration unavailable. Check your details or try again later.'}</p>}
   {googleOrigin()&&<GoogleButton/>}
   <form action={register} className="grid gap-5">
    <label>Email<input className="apple-input mt-2" name="email" type="email" autoComplete="email" required maxLength={254}/></label>
    <label>Password · 12–128 characters<input className="apple-input mt-2" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128}/></label>
    <Submit/>
   </form>
  </>}
  <Link className="mt-6 block underline" href="/login">Back to sign in</Link>
 </main>
}
