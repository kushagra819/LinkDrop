'use server';

import { allowAttempt } from '@/lib/attempts';
import { redirect } from 'next/navigation';
import { configured, createClient } from '@/utils/supabase/server';

export async function login(form: FormData) {
  const email = form.get('email');
  const password = form.get('password');
  if (!configured() || typeof email !== 'string' || typeof password !== 'string'
      || email.length > 254 || password.length > 256 || !password || !allowAttempt('login',email,8)) redirect('/login?error=1');
  const client = await createClient();
  const {data,error} = await client.auth.signInWithPassword({email:email.trim(),password});
  if (error || !data.user?.email_confirmed_at) redirect('/login?error=1');
  redirect('/dashboard');
}

export async function logout() {
  if (configured()) {
    const {error} = await (await createClient()).auth.signOut({scope:'local'});
    if (error) throw new Error('Could not sign out. Please retry.');
  }
  redirect('/login');
}
