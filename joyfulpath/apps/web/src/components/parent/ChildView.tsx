'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { PageTransition, Card, CardContent, BadgeTag, ProgressBar, StatCard } from '@/components/ui';
import { useApi, useTr, formatDate } from '@/hooks/useApi';

type Section = 'attendance' | 'reports' | 'gamification';

const STATUS: Record<string, [string, string]> = {
  present: ['حاضر', 'Present'],
  absent: ['غائب', 'Absent'],
  late: ['متأخر', 'Late'],
  excused: ['معتذر', 'Excused'],
};

/** One child's attendance / progress / rewards, read from GET /students/:id. */
export function ChildView({ section }: { section: Section }) {
  const tr = useTr();
  const locale = useLocale();
  const { data: children, isLoading } = useApi<any[]>('/parents/children');
  const [selected, setSelected] = useState<string | null>(null);
  const childId = selected ?? children?.[0]?.id ?? null;
  const { data: s } = useApi<any>(childId ? `/students/${childId}` : null);

  const title = {
    attendance: tr('الحضور', 'Attendance'),
    reports: tr('تقارير التقدم', 'Progress reports'),
    gamification: tr('النقاط والجوائز', 'Points & rewards'),
  }[section];

  if (isLoading) {
    return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" /></div>;
  }
  if (!children?.length) {
    return <p className="text-center text-on-surface-variant py-16">{tr('لا يوجد أبناء مسجلون على حسابك.', 'No children are linked to your account.')}</p>;
  }

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <h1 className="text-3xl font-extrabold text-primary">{title}</h1>

      {children.length > 1 && (
        <div className="flex gap-2 flex-wrap">
          {children.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelected(c.id)}
              className={`px-4 py-2 rounded-full text-sm font-bold border ${c.id === childId ? 'bg-primary text-on-primary border-primary' : 'border-outline-variant'}`}
            >
              {c.firstName}
            </button>
          ))}
        </div>
      )}

      {!s ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>
      ) : (
        <>
          {section === 'attendance' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon="event_available" label={tr('نسبة الحضور', 'Rate')} value={`${s.attendance.rate}%`} />
                <StatCard icon="check_circle" label={tr('حاضر', 'Present')} value={s.attendance.present} />
                <StatCard icon="cancel" label={tr('غائب', 'Absent')} value={s.attendance.absent} iconColor="text-error bg-error/10" />
                <StatCard icon="schedule" label={tr('متأخر', 'Late')} value={s.attendance.late} />
              </div>
              <Card className="border border-outline-variant bg-surface-container-lowest">
                <CardContent className="p-5 space-y-2">
                  {s.attendance.recent.length ? s.attendance.recent.map((a: any) => (
                    <div key={a.id} className="flex justify-between text-sm py-1.5 border-b border-outline-variant/40">
                      <span>{formatDate(a.date, locale)} · {a.className}</span>
                      <BadgeTag variant={a.status === 'present' ? 'success' : a.status === 'absent' ? 'error' : 'warning'}>
                        {STATUS[a.status] ? tr(...STATUS[a.status]) : a.status}
                      </BadgeTag>
                    </div>
                  )) : <p className="text-sm text-on-surface-variant">{tr('لا يوجد سجل حضور بعد.', 'No attendance yet.')}</p>}
                </CardContent>
              </Card>
            </>
          )}

          {section === 'reports' && (
            <div className="grid md:grid-cols-2 gap-6">
              <Card className="border border-outline-variant bg-surface-container-lowest">
                <CardContent className="p-5 space-y-2">
                  <h2 className="font-extrabold">{tr('الدروس المكتملة', 'Completed lessons')} ({s.progress.lessonsCompleted.length})</h2>
                  {s.progress.lessonsCompleted.map((l: any) => <p key={l.id} className="text-sm">{l.title}</p>)}
                </CardContent>
              </Card>
              <Card className="border border-outline-variant bg-surface-container-lowest">
                <CardContent className="p-5 space-y-2">
                  <h2 className="font-extrabold">{tr('الاختبارات', 'Quizzes')}</h2>
                  {s.progress.quizAttempts.length ? s.progress.quizAttempts.map((q: any) => (
                    <div key={q.id} className="flex justify-between text-sm">
                      <span>{q.title}</span>
                      <span className={q.passed ? 'text-success font-bold' : 'text-error font-bold'}>{Math.round(q.percentage)}%</span>
                    </div>
                  )) : <p className="text-sm text-on-surface-variant">{tr('لا توجد اختبارات بعد.', 'No quizzes yet.')}</p>}
                </CardContent>
              </Card>
              <Card className="border border-outline-variant bg-surface-container-lowest md:col-span-2">
                <CardContent className="p-5 space-y-2">
                  <h2 className="font-extrabold">{tr('المهام', 'Tasks')}</h2>
                  {s.progress.taskSubmissions.length ? s.progress.taskSubmissions.map((t: any) => (
                    <div key={t.id} className="flex justify-between text-sm">
                      <span>{t.title}</span>
                      <BadgeTag variant={t.status === 'approved' ? 'success' : t.status === 'rejected' ? 'error' : 'warning'}>
                        {t.status === 'approved' ? tr('مقبول', 'Approved') : t.status === 'rejected' ? tr('مرفوض', 'Rejected') : tr('قيد المراجعة', 'Pending')}
                      </BadgeTag>
                    </div>
                  )) : <p className="text-sm text-on-surface-variant">{tr('لا توجد مهام مسلّمة.', 'No submitted tasks.')}</p>}
                </CardContent>
              </Card>
            </div>
          )}

          {section === 'gamification' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard icon="insights" label="XP" value={s.totalXp} />
                <StatCard icon="stars" label={tr('النقاط', 'Points')} value={s.totalPoints} iconColor="text-secondary bg-secondary/10" />
                <StatCard icon="military_tech" label={tr('الإنجازات', 'Achievements')} value={s.achievements.length} />
                <StatCard icon="local_fire_department" label={tr('أيام متتالية', 'Streak')} value={s.currentStreak} />
              </div>
              {s.currentLevel && (
                <Card className="border border-outline-variant bg-surface-container-lowest">
                  <CardContent className="p-5 space-y-2">
                    <p className="font-extrabold">{tr('المستوى', 'Level')} {s.currentLevel.levelNumber}: {s.currentLevel.titleAr || s.currentLevel.title}</p>
                    <ProgressBar value={Math.min(100, Math.round(((s.totalXp - s.currentLevel.minXp) / Math.max(1, s.currentLevel.maxXp - s.currentLevel.minXp + 1)) * 100))} size="md" />
                  </CardContent>
                </Card>
              )}
              <Card className="border border-outline-variant bg-surface-container-lowest">
                <CardContent className="p-5 space-y-2">
                  <h2 className="font-extrabold">{tr('طلبات الجوائز', 'Award requests')}</h2>
                  {s.redemptions.length ? s.redemptions.map((r: any) => (
                    <div key={r.id} className="flex justify-between text-sm">
                      <span>{locale === 'en' ? r.title : r.titleAr || r.title}</span>
                      <BadgeTag variant={r.status === 'fulfilled' ? 'success' : r.status === 'rejected' ? 'error' : 'warning'}>
                        {r.status === 'fulfilled' ? tr('تم التسليم', 'Delivered') : r.status === 'rejected' ? tr('مرفوض', 'Rejected') : tr('قيد المراجعة', 'Pending')}
                      </BadgeTag>
                    </div>
                  )) : <p className="text-sm text-on-surface-variant">{tr('لا توجد طلبات.', 'No requests.')}</p>}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}
    </PageTransition>
  );
}
