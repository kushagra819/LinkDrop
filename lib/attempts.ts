import {createHash} from 'node:crypto';

// Per-process backstop. Supabase rate limits must also be enabled across instances.
const attempts = new Map<string,{remaining:number;until:number}>();
export function allowAttempt(kind:string,email:string,limit:number){
  const now=Date.now();
  const key=createHash('sha256').update(kind+'|'+email.trim().toLowerCase()).digest('hex');
  let entry=attempts.get(key);
  if(!entry || entry.until<=now){
    if(attempts.size>=10000){
      for(const [id,value] of attempts) if(value.until<=now) attempts.delete(id);
      if(attempts.size>=10000)return false;
    }
    entry={remaining:limit,until:now+60000};
    attempts.set(key,entry);
  }
  return entry.remaining-- > 0;
}
