// Local loopback only. Independent timers keep reminders running during delivery outages.
const endpoints=[
 ['INSTAGRAM_WORKER_SECRET','/api/instagram/worker',15000],
 ['SCHEDULER_SECRET','/api/schedule',60000]
];
function start(env=process.env,request=fetch,schedule=setTimeout){
 const enabled=endpoints.filter(([key])=>env[key]);
 if(!enabled.length||enabled.some(([key])=>env[key].length<32)||new Set(enabled.map(([key])=>env[key])).size!==enabled.length)
  throw Error('Set distinct worker credentials of at least 32 characters');
 let stopped=false;
 const timers=new Set();
 const running=new Set();
 for(const [key,path,interval] of enabled){
  let failures=0;
  async function tick(){
   if(stopped)return;
   const cancel=new AbortController();
   running.add(cancel);
   try{
    const res=await request('http://127.0.0.1:3000'+path,{method:'POST',redirect:'error',
     headers:{Authorization:'Bearer '+env[key]},signal:AbortSignal.any([cancel.signal,AbortSignal.timeout(55000)])});
    if(!res.ok)throw Error();
    const stats=await res.json();
    if(!Number.isSafeInteger(stats.processed)||stats.failed!==0)throw Error();
    failures=0;
   }catch{
    failures=Math.min(failures+1,5);
    if(!stopped)console.warn(path,'temporarily unavailable');
   }finally{running.delete(cancel)}
   if(!stopped){
    const timer=schedule(()=>{timers.delete(timer);void tick()},Math.min(300000,interval*2**failures));
    timers.add(timer);
   }
  }
  void tick();
 }
 return ()=>{stopped=true;for(const timer of timers)clearTimeout(timer);for(const c of running)c.abort()};
}
if(require.main===module){
 const stop=start();
 process.once('SIGINT',stop);
 process.once('SIGTERM',stop);
}
module.exports=start;
