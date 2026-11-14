'use client';

import { PageTransition, StatCard } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';

/** School-wide numbers straight from the database. */
export default function PriestReportsPage() {
  const tr = useTr();
  const { data: d, isLoading } = useApi<any>('/analytics/dashboard');

  if (isLoading || !d) {
    return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" /></div>;
  }

  const stats: [string, string, string | number][] = [
    ['groups', tr('المخدومين', 'Students'), d.totalStudents],
    ['badge', tr('الخدام', 'Servants'), d.totalInstructors],
    ['family_restroom', tr('أولياء الأمور', 'Parents'), d.totalParents],
    ['school', tr('الفصول', 'Classes'), d.totalClasses],
    ['event_available', tr('نسبة الحضور', 'Attendance rate'), `${d.attendanceRate}%`],
    ['menu_book', tr('الدروس', 'Lessons'), d.totalLessons],
    ['bolt', tr('نشطون هذا الأسبوع', 'Active this week'), d.activeUsers],
    ['redeem', tr('طلبات جوائز معلقة', 'Pending award requests'), d.pendingRedemptions],
    ['task_alt', tr('مهام تنتظر المراجعة', 'Tasks awaiting review'), d.pendingSubmissions],
  ];

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <h1 className="text-3xl font-extrabold text-primary">{tr('التقارير', 'Reports')}</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map(([icon, label, value]) => (
          <StatCard key={label} icon={icon} label={label} value={value} />
        ))}
      </div>
    </PageTransition>
  );
}
