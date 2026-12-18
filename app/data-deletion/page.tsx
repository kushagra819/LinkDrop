import { AppShell } from '../_components/AppShell';

export default function Page(){
  const email=process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return <AppShell variant="marketing">
    <main className="mx-auto max-w-2xl px-6 py-20">
      <h1 className="mb-6 text-3xl font-semibold">Delete your pilot data</h1>
      <p className="leading-7">In Studio, owners can use Settings → Erase workspace data. This clears profile and customer data, messages, automations and team access. It leaves login, plan, audit and billing records, prior backups and downloaded copies. To request removal of your login and workspace, contact the pilot operator from your registered email address. Include your workspace name. Never send passwords or verification codes. Reloading the campaign simulator clears its temporary edits.</p>
      <p className="mt-8">{email?<a className="underline" href={'mailto:'+email}>{email}</a>:'For assistance, contact the person who invited you.'}</p>
    </main>
  </AppShell>;
}
