import { requireUser } from '@/utils/supabase/server';
import { AppShell } from '../../_components/AppShell';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

async function rename(form:FormData) {
  'use server';
  const {client,user}=await requireUser();
  const name=form.get('name');
  if(typeof name!=='string'||!name.trim()||name.length>80) redirect('/dashboard/settings?error=1');
  const {data,error}=await client.from('workspaces').select('name').eq('owner_id',user.id).maybeSingle();
  if(error) redirect('/dashboard/settings?error=1');
  const table=client.from('workspaces');
  const result=data?await table.update({name:name.trim()}).eq('owner_id',user.id):await table.insert({name:name.trim()});
  if(result.error) redirect('/dashboard/settings?error=1');
  revalidatePath('/dashboard','layout');
  redirect('/dashboard');
}

export default async function Settings({searchParams}:{searchParams: Promise<{error?:string}>}){
  const {client,user}=await requireUser();
  const {data,error}=await client.from('workspaces').select('name').eq('owner_id',user.id).maybeSingle();
  if(error) throw new Error('Workspace unavailable');
  return <AppShell variant="dashboard" activeNav="settings">
    <main className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-3xl font-semibold">Workspace settings</h1>
      <p className="my-5">Owner · {user.email}</p>
      <form action={rename}>
        <label>Business name<input name="name" required maxLength={80} defaultValue={data?.name} className="apple-input my-3"/></label>
        {(await searchParams).error&&<p role="alert">Could not save the workspace. Check the name and retry.</p>}
        <button className="btn-primary mt-4 px-5 py-3">Save workspace</button>
      </form>
    </main>
  </AppShell>;
}
