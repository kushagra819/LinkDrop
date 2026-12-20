import { redirect } from 'next/navigation';
import { requireUser } from '@/utils/supabase/server';
import ContactsTable from './ContactsTable';
import { AppShell } from '../../_components/AppShell';
import { AlertCircle } from 'lucide-react';

export const dynamic = 'force-dynamic';

type Contact = {
  id: string;
  account_id: string;
  igsid: string;
  username: string;
  profile_pic_url: string | null;
  follows_business: boolean | null;
  email: string | null;
  phone: string | null;
  tags: string[];
  created_at: string;
  last_interaction_at: string;
};

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ accountId?: string }>;
}) {
  const {client:supabase,user} = await requireUser();
  const accountId = (await searchParams)?.accountId;

  // 1. Fetch connected accounts
  const { data: accounts, error: accountsError } = await supabase
    .from('accounts')
    .select('id, ig_username, ig_user_id')
    .eq('user_id',user.id)
    .order('created_at', { ascending: false });

  if (accountsError) {
    return (
      <AppShell variant="dashboard" activeNav="contacts">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
          <div className="rounded-2xl border border-red-200 bg-red-50/60 p-6 dark:border-red-900/40 dark:bg-red-950/20">
            <AlertCircle className="mb-2 h-8 w-8 text-red-500" />
            <h1 className="text-lg font-semibold text-neutral-900 dark:text-white">Database error</h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">Please retry later.</p>
          </div>
        </div>
      </AppShell>
    );
  }

  // Handle empty state
  if (!accounts?.length) redirect('/dashboard?view=contacts');

  // 2. Select active account safely
  const activeAccount =
    accounts.find((acc) => acc.id === accountId) || accounts[0];

  // 3. Fetch contacts for active account
  const { data: contacts, error: contactsError } = await supabase
    .from('contacts')
    .select('*')
    .eq('account_id', activeAccount.id)
    .order('last_interaction_at', { ascending: false });

  if (contactsError) {
    return (
      <AppShell variant="dashboard" activeNav="contacts">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
          <div className="rounded-2xl border border-red-200 bg-red-50/60 p-6 dark:border-red-900/40 dark:bg-red-950/20">
            <AlertCircle className="mb-2 h-8 w-8 text-red-500" />
            <h1 className="text-lg font-semibold text-neutral-900 dark:text-white">Database error</h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">Please retry later.</p>
          </div>
        </div>
      </AppShell>
    );
  }

  const typedContacts: Contact[] = (contacts || []).map((c) => ({
    ...c,
    tags: Array.isArray(c.tags) ? c.tags : [],
  }));

  return (
    <AppShell variant="dashboard" activeNav="contacts">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-mono font-medium tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
              Lead capture
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
              Contacts
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              Every person who interacted with one of your automations.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Synced from Supabase in real time
          </div>
        </div>

        <ContactsTable
          contacts={typedContacts}
          accountId={activeAccount.id}
          accounts={accounts.map((a) => ({
            id: a.id,
            ig_username: a.ig_username,
            ig_user_id: a.ig_user_id,
          }))}
        />
      </div>
    </AppShell>
  );
}
