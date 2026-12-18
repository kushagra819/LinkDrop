import { AppShell } from '../_components/AppShell';

export default function Page(){
  const email=process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return <AppShell variant="marketing">
    <main className="mx-auto max-w-2xl px-6 py-20">
      <h1 className="mb-6 text-3xl font-semibold">Pilot privacy notice</h1>
      <p className="leading-7">LinkDrop uses Supabase to handle authentication and store your email, workspace name and pilot data. Sign-in uses session cookies. The server temporarily counts attempts using a hash of your email. Studio saves records in this browser until erased. The separate campaign simulator clears edits on reload. Signed-in team members can read workspace records. Operators see workspace names, usage, billing drafts and audit events including IDs and reasons. Owners can export or erase Studio records under Settings. Earlier backups and downloaded copies are separate. Use fictional customer information during testing.</p>
      <p className="mt-8">{email?<a className="underline" href={'mailto:'+email}>{email}</a>:'For assistance, contact the person who invited you.'}</p>
    </main>
  </AppShell>;
}
