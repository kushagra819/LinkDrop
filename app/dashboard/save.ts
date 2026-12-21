'use server';
import {requireUser} from '@/utils/supabase/server';
import {Data,empty,valid,WORKSPACE_BYTES} from '../studio/model';
import {roleFor,validControl,permissionError} from '../studio/access';

export async function saveStudio(owner:string,data:Data,revision:number){
 const {client,user}=await requireUser();
 if(typeof owner!=='string'||! /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(owner)||!valid(data)||!validControl(data.control)||!Number.isSafeInteger(revision)||!data.profile.name.trim()
  ||data.sample||Buffer.byteLength(JSON.stringify(data))>WORKSPACE_BYTES)return false;
 const {data:row,error}=await client.from('workspaces').select('name,studio,revision').eq('owner_id',owner).maybeSingle();
 if(error||(!row&&owner!==user.id)||(row?.revision??-1)!==revision)return false;
 const subscription=row?await client.rpc('commercial',{op:'read',args:{owner}}):null;
 const plan=subscription?.data?.plan||'Free';
 if((data.control?.plan||'Free')!==plan)return false;
 const old=row?.studio||empty({name:row?.name||'',handle:'',industry:'Other',goal:'Collect leads'});
 if(old.control||plan!=='Free')old.control={plan,members:old.control?.members||[]};
 if(!valid(old)||!validControl(old.control)||permissionError(old,data,roleFor(old,owner,user.id)))return false;
 const table=client.from('workspaces');
 const values={name:data.profile.name,studio:data,revision:revision+1};
 const query=revision===-1?table.insert(values):table.update(values).eq('owner_id',owner).eq('revision',revision);
 const result=await query.select('revision').single();
 return !result.error&&result.data?.revision===revision+1;
}
