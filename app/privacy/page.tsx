import Link from 'next/link';
import { AppShell } from '../_components/AppShell';

export const metadata = { title: 'Privacy notice | LinkDrop' };

export default function Page() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <AppShell variant="marketing">
      <main className="mx-auto max-w-2xl space-y-8 px-6 py-16">
        <h1 className="text-3xl font-semibold">Privacy notice</h1>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Who this covers</h2>
          <p className="leading-7">LinkDrop helps Instagram professional accounts respond to comments. This notice covers workspace members and people who interact with connected accounts, even if they have no LinkDrop login.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Instagram data</h2>
          <p className="leading-7">When an owner connects Instagram through Meta, we store the account ID, username and encrypted access token. We request media identifiers, captions and media types so the owner can choose a post or reel. Meta sends comment events to our server. We check the author, text and media against the selected rule.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">What happens to a comment</h2>
          <p className="leading-7">For a match, we may save your Instagram ID, username, comment text, comment ID, timestamp and delivery status in the workspace. We use these records to prevent duplicate replies, manage contacts and conversations, and calculate engagement totals. A matching keyword can trigger a private message and a public reply visible on Instagram. A verification comment can also save sender and media IDs and a timestamp.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Accounts and access</h2>
          <p className="leading-7">We use email addresses and session cookies for sign-in and temporarily count login attempts using hashed email addresses. Workspace members can see shared records. Operators can review workspace names, usage, subscriptions, payment references, verification decisions, billing drafts and audit events. We use the connected Instagram ID to check trial eligibility. We retain payment and usage records separately from editable workspace content. Never submit payment passwords or PINs. The standalone demo stores data in the browser. Signed-in workspaces use Supabase for authentication and storage. Netlify hosts the site and processes requests. Meta handles Instagram authentication and delivery.</p>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-semibold">Retention and requests</h2>
          <p className="leading-7">Workspace records remain until erased or removed. Token use ends at the authorization expiry shown in Instagram settings. Expiry does not delete the saved connection. Delivery receipts, account records, logs, audit history, backups and exports can remain after workspace erasure. Contact us to request access, correction or deletion. See the deletion instructions below.</p>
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
