import 'server-only';
import {configured} from '@/utils/supabase/server';

export function googleOrigin(){
 if(!configured()||process.env.GOOGLE_AUTH_ENABLED!=='true')return;
 try{
  const site=new URL(process.env.PILOT_SITE_ORIGIN||process.env.NEXT_PUBLIC_SITE_URL||'');
  if(site.protocol==='https:'||site.protocol==='http:'&&['localhost','127.0.0.1'].includes(site.hostname))return site.origin;
 }catch{}
}
