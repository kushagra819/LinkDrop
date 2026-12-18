'use client';
import {useRouter} from 'next/navigation';
export default function Picker({owner,options}:{owner:string;options:{id:string;label:string}[]}){
 const router=useRouter();
 if(options.length<2)return null;
 return <select aria-label="Switch workspace" className="identityPicker" value={owner}
 onChange={e=>router.push('/dashboard?workspace='+encodeURIComponent(e.target.value))}>
 {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select>
}
