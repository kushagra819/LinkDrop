import {cookies} from 'next/headers';
import {googleOrigin} from '@/lib/google';
import {createClient} from '@/utils/supabase/server';

const path='/auth/google';
const marker='ld-google-start';
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'};
export async function POST(req:Request){
 const origin=googleOrigin();
 if(!origin||req.headers.get('origin')!==origin||req.headers.get('x-linkdrop-auth')!=='google')return new Response(null,{status:403});
 try{
  const client=await createClient();
  const {data,error}=await client.auth.signInWithOAuth({provider:'google',options:{
   redirectTo:origin+path,skipBrowserRedirect:true,scopes:'openid email profile'
  }});
  if(!error&&data.url){
   const target=new URL(data.url);
   if(target.origin===new URL(process.env.PILOT_SUPABASE_URL!).origin&&target.searchParams.get('code_challenge')){
    (await cookies()).set(marker,String(Date.now()),{httpOnly:true,secure:origin.startsWith('https:'),sameSite:'lax',maxAge:600,path});
    return Response.json({url:data.url},{headers});
   }
  }
 }catch{}
 return new Response(null,{status:503,headers});
}

export async function GET(req:Request){
 const origin=googleOrigin();
 if(!origin)return new Response(null,{status:404,headers});
 const jar=await cookies();
 const start=Number(jar.get(marker)?.value);
 jar.set(marker,'',{path,maxAge:0});
 const query=new URL(req.url).searchParams;
 const code=query.get('code');
 const finish=(ok:boolean)=>new Response(null,{status:303,headers:{...headers,Location:origin+(ok?'/dashboard':'/login?error=google')}});
 if(!start||start>Date.now()||Date.now()-start>600000||query.has('error')||!code||code.length>1024||query.getAll('code').length!==1)return finish(false);
 try{
  const pending:Array<()=>void>=[];
  const client=await createClient(apply=>pending.push(apply));
  // Supabase SSR binds the authorization code to the browser's PKCE verifier.
  const {data,error}=await client.auth.exchangeCodeForSession(code);
  if(error||!data.session)return finish(false);
  const {data:{user}}=await client.auth.getUser(data.session.access_token);
  if(user?.id===data.session.user.id&&user?.email_confirmed_at&&!user.is_anonymous&&user.app_metadata.provider==='google'){
   for(const apply of pending)apply();
   return finish(true);
  }
 }catch{}
 return finish(false);
}
