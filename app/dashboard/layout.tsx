// Never pre-render an auth redirect or cache a workspace between requests.
export const dynamic = 'force-dynamic';

export default function DashboardLayout({children}:{children:React.ReactNode}){
  return children;
}
