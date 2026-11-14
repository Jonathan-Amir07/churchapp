import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DashboardSidebar } from '@/components/layout/DashboardSidebar';
import { Topbar } from '@/components/layout/Topbar';
import { MobileNav } from '@/components/layout/MobileNav';
import { UserProvider } from '@/components/providers/UserProvider';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The API decides who is signed in. No valid session means no dashboard.
  const user = await getSessionUser();
  if (!user) redirect('/login');

  // First login with a temporary password: it must be changed before anything else.
  if (user.forcePasswordChange) redirect('/change-password');

  // x-pathname is set by proxy.ts so the layout can avoid redirect loops.
  const pathname = (await headers()).get('x-pathname') ?? '';
  const onCompleteProfile = pathname.startsWith('/complete-profile');
  if (user.role === 'student' && !user.isProfileComplete && !onCompleteProfile) {
    redirect('/complete-profile');
  }

  return (
    <UserProvider initialUser={user}>
      <div className="flex h-screen overflow-hidden bg-background">
        {/* Sidebar - Desktop Only */}
        <DashboardSidebar />

        {/* Main Panel */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <Topbar />

          {/* Scrollable Main Area */}
          <main className="flex-1 overflow-y-auto focus:outline-none p-4 md:p-8 pb-20 md:pb-8">
            <div className="max-w-7xl mx-auto w-full">{children}</div>
          </main>

          {/* Bottom Nav - Mobile Only */}
          <MobileNav />
        </div>
      </div>
    </UserProvider>
  );
}
