import { AppShell } from '../_components/AppShell';

export default function Page(){
  const email=process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return <AppShell variant="marketing">
    <main className="mx-auto max-w-2xl px-6 py-20">
      <h1 className="mb-6 text-3xl font-semibold">Private pilot terms</h1>
      <p className="leading-7">Access is limited to invited testers. Use only your own workspace and synthetic data. Campaigns are simulations. This pilot does not send Instagram messages. Features and test records may change or be removed during testing.</p>
      <p className="mt-8">{email?<a className="underline" href={'mailto:'+email}>{email}</a>:'For assistance, contact the person who invited you.'}</p>
    </main>
  </AppShell>;
}
