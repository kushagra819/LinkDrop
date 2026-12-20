import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export async function proxy(request: NextRequest) {
  const login = new URL('/login', request.url);
  const url = process.env.PILOT_SUPABASE_URL;
  const key = process.env.PILOT_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.redirect(login);
  let response = NextResponse.next({ request });
  const client = createServerClient(url, key, {
    cookieOptions: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const {name,value} of values) request.cookies.set(name,value);
        response = NextResponse.next({ request });
        for (const {name,value,options} of values) response.cookies.set(name,value,options);
      }
    }
  });
  const {data:{user},error} = await client.auth.getUser();
  if (error || !user?.email_confirmed_at || user.is_anonymous) return NextResponse.redirect(login);
  response.headers.set('Cache-Control','private, no-store');
  return response;
}

export const config = { matcher: ['/dashboard/:path*','/platform/:path*'] };
