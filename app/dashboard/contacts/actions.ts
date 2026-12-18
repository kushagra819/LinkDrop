'use server';

import { requireUser } from '@/utils/supabase/server';
import { revalidatePath } from 'next/cache';

export async function updateContactTags(contactId: string, tags: string[]) {
  const {client:supabase} = await requireUser();
  if(!Array.isArray(tags)||tags.length>50||tags.some(t=>typeof t!=='string'||t.length>64)) throw new Error('Invalid tags');
  // Verify contact exists
  const { data: contact, error: fetchError } = await supabase
    .from('contacts')
    .select('id')
    .eq('id', contactId)
    .single();

  if (fetchError || !contact) {
    throw new Error('Contact not found');
  }

  const { error: updateError } = await supabase
    .from('contacts')
    .update({ tags })
    .eq('id', contactId);

  if (updateError) {
    throw new Error(`Failed to update tags`);
  }

  revalidatePath('/dashboard/contacts');
  return { success: true };
}
