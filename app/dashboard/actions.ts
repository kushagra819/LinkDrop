'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/utils/supabase/server';

export type AutomationInput = {
  accountId: string;
  name: string;
  triggerType: 'comment' | 'dm' | 'story_reply' | 'story_mention';
  mediaScope: 'specific' | 'any' | 'next';
  mediaId: string | null;
  keywords: string[];
  publicReplyVariants: string[];
  message: string;
  links: string[];
  requiresFollow: boolean;
  followPromptMessage?: string | null;
  isActive: boolean;
};

export async function savePostAutomation(input: AutomationInput) {
  const {client:supabase} = await requireUser();

  if(input.mediaScope!=='specific'||input.triggerType!=='comment'||!input.mediaId||!Array.isArray(input.links)||input.links.length>3||input.links.some(url=>typeof url!=='string'||!url.startsWith('https://'))) throw new Error('Invalid rule');
  // Verify the account exists
  const { data: account, error: accountError } = await supabase
    .from('accounts')
    .select('id')
    .eq('id', input.accountId)
    .single();

  if (accountError || !account) {
    throw new Error('Account not found.');
  }

  // Check for existing automation for this specific post
  const { data: existingAutomation } = await supabase
    .from('automations')
    .select('id')
    .eq('account_id', input.accountId)
    .eq('media_id', input.mediaId)
    .eq('media_scope', 'specific')
    .maybeSingle();

  const automationData = {
    account_id: input.accountId,
    name: input.name,
    trigger_type: input.triggerType,
    media_scope: input.mediaScope,
    media_id: input.mediaId,
    keywords: input.keywords,
    public_reply_variants: input.publicReplyVariants,
    message: input.message,
    links: input.links,
    requires_follow: input.requiresFollow,
    follow_prompt_message: input.followPromptMessage || null,
    is_active: input.isActive,
  };

  let error;
  if (existingAutomation) {
    const { error: updateError } = await supabase
      .from('automations')
      .update({...automationData, account_id:undefined})
      .eq('id', existingAutomation.id);
    error = updateError;
  } else {
    const { error: insertError } = await supabase
      .from('automations')
      .insert(automationData);
    error = insertError;
  }

  if (error) {
    throw new Error(`Failed to save automation`);
  }

  revalidatePath('/dashboard');
  return { success: true };
}
