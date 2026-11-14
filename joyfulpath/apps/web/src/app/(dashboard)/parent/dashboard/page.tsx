'use client';

import Link from 'next/link';
import { PageTransition, Card, CardContent, ProgressBar, BadgeTag } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';

/** The parent's own children, read from the API (never the parent's account). */
export default function ParentDashboard() {
  const tr = useTr();
  const { data: children, isLoading } = useApi<any[]>('/parents/children');

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-extrabold text-primary">{tr('أبنائي', 'My children')}</h1>
        <p className="text-on-surface-variant mt-1">{tr('تابع حضور وتقدم أبنائك في مدارس الأحد.', 'Follow your children’s attendance and progress.')}</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>
      ) : !children?.length ? (
        <p className="text-center text-on-surface-variant py-12">{tr('لا يوجد أبناء مسجلون على حسابك. تواصل مع الخادم.', 'No children are linked to your account. Please contact the servant.')}</p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {children.map((c) => (
            <Card key={c.id} className="border border-outline-variant bg-surface-container-lowest">
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-extrabold text-lg">{c.displayName}</h2>
                    <p className="text-xs text-on-surface-variant">{c.classes.map((k: any) => k.name).join('، ') || tr('بدون فصل', 'No class')}</p>
                  </div>
                  {c.pendingRewards > 0 && <BadgeTag variant="warning">{c.pendingRewards} {tr('جائزة معلقة', 'pending award')}</BadgeTag>}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-surface-container-low"><p className="text-xs text-on-surface-variant">XP</p><p className="font-extrabold text-primary">{c.totalXp}</p></div>
                  <div className="p-2 rounded-lg bg-surface-container-low"><p className="text-xs text-on-surface-variant">{tr('نقاط', 'Points')}</p><p className="font-extrabold text-secondary">{c.totalPoints}</p></div>
                  <div className="p-2 rounded-lg bg-surface-container-low"><p className="text-xs text-on-surface-variant">{tr('دروس', 'Lessons')}</p><p className="font-extrabold">{c.lessonsCompleted}</p></div>
                </div>
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1"><span>{tr('الحضور', 'Attendance')}</span><span>{c.attendance.rate}%</span></div>
                  <ProgressBar value={c.attendance.rate} size="sm" />
                </div>
                <Link href={`/students/${c.id}`} className="block text-center text-primary font-bold text-sm">
                  {tr('عرض التفاصيل الكاملة', 'View full details')}
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageTransition>
  );
}
