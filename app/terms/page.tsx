import Link from 'next/link';
import { AppShell } from '../_components/AppShell';

export const metadata = { title: 'Terms of use | LinkDrop' };

export default function Page() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <AppShell variant="marketing">
      <main className="mx-auto max-w-2xl space-y-8 px-6 py-16">
        <h1 className="text-3xl font-semibold">Terms of use</h1>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Using LinkDrop</h2>
          <p className="leading-7">LinkDrop is in limited release. Use only accounts you are authorised to manage. Protect your login and give workspace access only to authorised people.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Instagram automation</h2>
          <p className="leading-7">The workspace simulator does not send messages. The Instagram connection can send real private messages and public comment replies when enabled. Review your keyword, audience, selected media and message before activation. All-commenter mode can respond to eligible people who are outside your workspace.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Responsible use</h2>
          <p className="leading-7">Follow Meta’s platform rules and respect people’s privacy and requests to stop contact. Do not use LinkDrop for unsolicited bulk messaging, deceptive content, harassment or collecting sensitive information. Use fictional data in simulations.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Plans and payments</h2>
          <p>Eligible connected owners can start one 14-day trial per workspace and Instagram profile, limited to 500 matches. Verified transfers grant 30 days. Renewals extend the same plan. Payment during a trial ends it immediately. No automatic charges. Free and paid match allowances run by UTC calendar month. The trial uses its own allowance. A matched comment counts once when recorded, including if delivery fails. At the limit, additional matches are skipped. Free limits apply after expiry. Reduce excess active rules or seats to resume matching. Existing records are retained.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Service limits</h2>
          <p className="leading-7">Access depends on account permissions, Meta review and service availability. Delivery is not guaranteed. A provider acceptance does not establish that a person read a message. Stop an active rule from the Instagram connection page before changing its settings.</p>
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
