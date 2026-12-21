import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireUser} from '@/utils/supabase/server';
import {logout} from '../login/actions';
import Studio from '../studio/Studio';
import {empty,valid} from '../studio/model';
import {roleFor,validControl} from '../studio/access';
import {saveStudio} from './save';
import Picker from './Picker';

export default async function Dashboard({searchParams}:{searchParams:Promise<{workspace?:string;view?:string}>}){
 const {client,user}=await requireUser();
 const {workspace,view}=await searchParams;
 const owner=workspace||user.id;
 const initialTab=view==='automations'?'Automations':view==='analytics'?'Analytics':view==='contacts'?'Contacts':'Overview';
 const list=await client.from('workspaces').select('owner_id,name');
 if(list.error)throw Error('Workspace unavailable');
 const options=[{id:user.id,label:'My workspace'},...(list.data||[]).filter(w=>w.owner_id&&w.owner_id!==user.id).map(w=>({id:w.owner_id,label:w.name}))];
 if(!options.some(item=>item.id===owner))redirect('/dashboard');
 const {data,error}=await client.from('workspaces').select('name,studio,revision').eq('owner_id',owner).maybeSingle();
 if(error||(data?.studio&&(!valid(data.studio)||!validControl(data.studio.control))))throw Error('Workspace unavailable');
 const initial=data?.studio||empty({name:data?.name||'',handle:'',industry:'Other',goal:'Collect leads'});
 initial.profile.name=data?.name||'';
 const role=roleFor(initial,owner,user.id);
 if(!role)redirect('/dashboard');
 return <Studio key={owner+':'+initialTab} initialTab={initialTab} initial={initial} owner={owner} role={role} revision={data?.revision??(data?0:-1)} saveAction={saveStudio.bind(null,owner)}
  account={<><Picker owner={owner} options={options}/>{process.env.INSTAGRAM_PILOT_ENABLED==='true'&&role==='Owner'&&<Link href="/dashboard/instagram">Instagram</Link>}<form action={logout}><button>Sign out</button></form></>}/>;
}
