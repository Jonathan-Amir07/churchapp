'use client';

import { PageTransition, Card, CardContent, ProgressBar } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';

/** Class-by-class supervision: students, servants, attendance and activity. */
export default function PriestProgressPage() {
  const tr = useTr();
  const { data, isLoading } = useApi<any>('/analytics/supervision');

  if (isLoading) {
    return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" /></div>;
  }

  return (
    <PageTransition className="space-y-8 pb-20 md:pb-0">
      <h1 className="text-3xl font-extrabold text-primary">{tr('متابعة الفصول والخدام', 'Classes & servants')}</h1>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">{tr('الفصول', 'Classes')}</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {data?.classes?.map((c: any) => (
            <Card key={c.id} className="border border-outline-variant bg-surface-container-lowest">
              <CardContent className="p-5 space-y-3">
                <div className="flex justify-between">
                  <h3 className="font-extrabold">{c.name}</h3>
                  <span className="text-sm font-bold text-primary">{c.studentCount} {tr('مخدوم', 'students')}</span>
                </div>
                <p className="text-xs text-on-surface-variant">
                  {c.instructors.length ? c.instructors.map((i: any) => i.displayName).join('، ') : tr('لا يوجد خادم معيّن', 'No servant assigned')}
                </p>
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span>{tr('نسبة الحضور', 'Attendance')}</span><span>{c.attendanceRate}%</span>
                  </div>
                  <ProgressBar value={c.attendanceRate} size="sm" />
                </div>
                <p className="text-xs text-on-surface-variant">
                  {tr('متوسط الخبرة', 'Avg XP')}: {c.averageXp} · {tr('دروس', 'Lessons')}: {c.lessons} · {tr('مهام', 'Tasks')}: {c.tasks} · {tr('اختبارات', 'Quizzes')}: {c.quizzes}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">{tr('الخدام', 'Servants')}</h2>
        <div className="grid md:grid-cols-2 gap-4">
          {data?.instructors?.map((i: any) => (
            <Card key={i.id} className="border border-outline-variant bg-surface-container-lowest">
              <CardContent className="p-4 flex justify-between items-center">
                <div>
                  <p className="font-bold">{i.displayName}</p>
                  <p className="text-xs text-on-surface-variant">
                    {i.classes.length ? i.classes.map((c: any) => c.name).join('، ') : tr('غير معيّن على فصل', 'No class assigned')}
                  </p>
                </div>
                <div className="text-end">
                  <p className="font-extrabold text-primary">{i.studentCount}</p>
                  {i.phone && <a href={`tel:${i.phone}`} dir="ltr" className="text-xs text-on-surface-variant">{i.phone}</a>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </PageTransition>
  );
}
