import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export function configured() {
  return Boolean(process.env.PILOT_SUPABASE_URL && process.env.PILOT_SUPABASE_ANON_KEY);
}

export async function createClient(defer?:(apply:()=>void)=>void) {
  const jar = await cookies();
  return createServerClient(process.env.PILOT_SUPABASE_URL!, process.env.PILOT_SUPABASE_ANON_KEY!, {
    cookieOptions: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        const apply=()=>{for (const {name,value,options} of values) jar.set(name,value,options)};
        if(defer)defer(apply);
        else apply();
      }
    }
  });
}

export async function requireUser() {
  if (!configured()) redirect('/login');
  const client = await createClient();
  const {data:{user}, error} = await client.auth.getUser();
  if (error || !user?.email_confirmed_at || user.is_anonymous) redirect('/login');
  return {client,user};
}
