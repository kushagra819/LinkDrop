import Link from 'next/link';
import { ThemeToggle } from './ThemeToggle';
import { logout } from '../login/actions';
import { LinkDropLogo } from './LinkDropLogo';

type Props = { variant:'dashboard'|'marketing'; children:React.ReactNode; activeNav?:string; hideFooter?:boolean };
export function AppShell({variant,children,activeNav,hideFooter}:Props){
  const dashboard=variant==='dashboard';
  return <div className="min-h-screen">
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-6 py-5">
        <Link href={dashboard?'/dashboard':'/'}><LinkDropLogo variant="horizontal"/></Link>
        {dashboard && <nav className="order-last flex w-full flex-wrap gap-5 text-sm md:order-none md:w-auto">
          {['dashboard','contacts','analytics','settings'].map(key=>
            <Link key={key} href={key==='dashboard'?'/dashboard':'/dashboard/'+key}
              aria-current={activeNav===key?'page':undefined}
              className={activeNav===key?'font-semibold underline underline-offset-8':'opacity-70 hover:opacity-100'}>
              {key==='dashboard'?'Overview':key[0].toUpperCase()+key.slice(1)}
            </Link>)}
        </nav>}
        <div className="flex items-center gap-4 text-sm"><ThemeToggle/>
          {dashboard?<form action={logout}><button>Sign out</button></form>:<Link href="/login">Client sign in →</Link>}
        </div>
      </div>
    </header>
    {children}
    {!hideFooter && <footer className="mx-auto flex max-w-6xl gap-6 border-t px-6 py-6 text-sm">
      <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/data-deletion">Delete data</Link>
    </footer>}
  </div>;
}
