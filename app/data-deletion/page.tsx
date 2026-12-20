import Link from 'next/link';
import { AppShell } from '../_components/AppShell';

export const metadata = { title: 'Request data deletion | LinkDrop' };

export default function Page() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <AppShell variant="marketing">
      <main className="mx-auto max-w-2xl space-y-8 px-6 py-16">
        <h1 className="text-3xl font-semibold">Request data deletion</h1>
        <section>
          <h2 className="mb-2 text-xl font-semibold">If you commented on Instagram</h2>
          <p className="leading-7">Email the contact below with your Instagram handle, the profile you interacted with and a link to the post or reel if available. Ask us to remove your LinkDrop contact, comment, conversation and related delivery records. You do not need a LinkDrop account.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">If you manage a workspace</h2>
          <p className="leading-7">Open Dashboard → Instagram and choose Stop test, then Remove saved connection to remove the stored token. Revoke LinkDrop separately under Connected apps in your Meta business portfolio. Disconnecting does not erase existing contacts or conversations.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Workspace and account records</h2>
          <p className="leading-7">Owners can use Settings → Erase workspace data to clear workspace content and team access. To request deletion of your account, workspace or remaining records, email us from your registered address with your workspace name. For the standalone demo, clear the site data in your browser.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">What happens next</h2>
          <p className="leading-7">We may ask for information to verify your request. Never send passwords, tokens or verification codes. We will respond by email with the outcome and explain any records we must retain. Earlier backups and downloaded copies are separate. Removing LinkDrop records does not remove comments or messages already on Instagram.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Contact LinkDrop</h2>
          {email ? <a className="underline" href={'mailto:' + email}>{email}</a> : 'Contact the workspace operator.'}
        </section>
        <nav className="flex flex-wrap gap-5 underline" aria-label="Policies">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/data-deletion">Data deletion</Link>
        </nav>
      </main>
    </AppShell>
  );
}
