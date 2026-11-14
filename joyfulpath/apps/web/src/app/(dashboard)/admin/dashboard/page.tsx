'use client';

import Link from 'next/link';
import { PageTransition, Card, CardContent, StatCard } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';
import { useUser } from '@/hooks/useUser';

/** Platform overview: live numbers from the database plus the main shortcuts. */
export default function AdminDashboard() {
  const tr = useTr();
  const { profile } = useUser();
  const { data: d, isLoading } = useApi<any>('/analytics/dashboard');

  if (isLoading || !d) {
    return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" /></div>;
  }

  const actions: [string, string, string][] = [
    ['/admin/students/new', 'person_add', tr('إضافة مخدوم', 'Add student')],
    ['/admin/students/import', 'upload_file', tr('استيراد من Excel', 'Import from Excel')],
    ['/admin/attendance', 'how_to_reg', tr('أخذ الغياب', 'Take attendance')],
    ['/admin/classes', 'school', tr('إدارة الفصول', 'Manage classes')],
    ['/admin/events', 'event_note', tr('الفعاليات', 'Events')],
    ['/admin/users', 'manage_accounts', tr('المستخدمون', 'Users')],
  ];

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-primary">{tr('لوحة الإدارة', 'Admin dashboard')}</h1>
        <p className="text-on-surface-variant mt-1">{tr('مرحباً', 'Welcome')} {profile?.display_name}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon="groups" label={tr('المخدومين', 'Students')} value={d.totalStudents} />
        <StatCard icon="badge" label={tr('الخدام', 'Servants')} value={d.totalInstructors} />
        <StatCard icon="family_restroom" label={tr('أولياء الأمور', 'Parents')} value={d.totalParents} />
        <StatCard icon="school" label={tr('الفصول', 'Classes')} value={d.totalClasses} />
        <StatCard icon="event_available" label={tr('نسبة الحضور', 'Attendance')} value={`${d.attendanceRate}%`} />
        <StatCard icon="bolt" label={tr('نشطون هذا الأسبوع', 'Active this week')} value={d.activeUsers} />
        <StatCard icon="redeem" label={tr('جوائز معلقة', 'Pending awards')} value={d.pendingRedemptions} />
        <StatCard icon="task_alt" label={tr('مهام للمراجعة', 'Tasks to review')} value={d.pendingSubmissions} />
      </div>

      <Card className="border border-outline-variant bg-surface-container-lowest">
        <CardContent className="p-5">
          <h2 className="font-extrabold text-lg mb-4">{tr('اختصارات', 'Shortcuts')}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {actions.map(([href, icon, label]) => (
              <Link key={href} href={href} className="flex items-center gap-3 p-4 rounded-xl border border-outline-variant hover:border-primary transition-colors">
                <span className="material-symbols-outlined text-primary">{icon}</span>
                <span className="font-bold text-sm">{label}</span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </PageTransition>
  );
}
