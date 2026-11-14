'use client';

import { use } from 'react';
import { useLocale } from 'next-intl';
import { PageTransition, Card, CardContent, BadgeTag, ProgressBar } from '@/components/ui';
import { useApi, useTr, formatDate } from '@/hooks/useApi';

const STATUS_LABEL: Record<string, [string, string]> = {
  present: ['حاضر', 'Present'],
  absent: ['غائب', 'Absent'],
  late: ['متأخر', 'Late'],
  excused: ['معتذر', 'Excused'],
};

/**
 * Full student view for admin, priest, the student's instructor and the
 * student's parent. The API decides who may open which student.
 */
export default function StudentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const locale = useLocale();
  const tr = useTr();
  const { data: s, isLoading, error } = useApi<any>(`/students/${id}`);

  if (isLoading) {
    return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" /></div>;
  }
  if (error || !s) {
    return (
      <div className="text-center py-16 text-on-surface-variant">
        <span className="material-symbols-outlined text-5xl text-outline">person_off</span>
        <p className="mt-3 font-bold">{tr('لم يتم العثور على المخدوم', 'Student not found')}</p>
      </div>
    );
  }

  const level = s.currentLevel;
  const span = level ? Math.max(1, level.maxXp - level.minXp + 1) : 1;
  const levelPct = level ? Math.min(100, Math.round(((s.totalXp - level.minXp) / span) * 100)) : 0;

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center text-2xl font-black">
          {s.displayName?.charAt(0)}
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl md:text-3xl font-extrabold text-on-surface truncate">{s.displayName}</h1>
          <p className="text-sm text-on-surface-variant">
            {s.schoolYear || ''} {s.classes?.[0] ? `· ${s.classes.map((c: any) => c.name).join('، ')}` : ''}
          </p>
        </div>
        {!s.isActive && <BadgeTag variant="error">{tr('غير نشط', 'Inactive')}</BadgeTag>}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          [tr('نقاط الخبرة', 'XP'), s.totalXp, 'insights'],
          [tr('النقاط', 'Points'), s.totalPoints, 'stars'],
          [tr('الحضور', 'Attendance'), `${s.attendance.rate}%`, 'event_available'],
          [tr('أيام متتالية', 'Streak'), s.currentStreak, 'local_fire_department'],
        ].map(([label, value, icon]: any) => (
          <Card key={label} className="border border-outline-variant bg-surface-container-lowest">
            <CardContent className="p-4 flex items-center gap-3">
              <span className="material-symbols-outlined text-secondary">{icon}</span>
              <div>
                <p className="text-xs font-bold text-on-surface-variant">{label}</p>
                <p className="text-xl font-extrabold text-on-surface">{value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {level && (
        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-4 space-y-2">
            <div className="flex justify-between text-sm font-bold">
              <span>{tr('المستوى', 'Level')} {level.levelNumber}: {level.titleAr || level.title}</span>
              <span className="text-on-surface-variant">{s.totalXp} XP</span>
            </div>
            <ProgressBar value={levelPct} size="md" />
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-3">
            <h2 className="font-extrabold text-lg">{tr('الأسرة وأولياء الأمور', 'Family & parents')}</h2>
            {s.parents?.length ? s.parents.map((p: any) => (
              <div key={p.id} className="flex justify-between items-center p-3 rounded-lg bg-surface-container-low">
                <div>
                  <p className="font-bold">{p.displayName}</p>
                  <p className="text-xs text-on-surface-variant">{p.relation === 'father' ? tr('الأب', 'Father') : tr('الأم', 'Mother')}</p>
                </div>
                {p.phone && <a href={`tel:${p.phone}`} dir="ltr" className="text-primary font-bold">{p.phone}</a>}
              </div>
            )) : <p className="text-sm text-on-surface-variant">{tr('لا توجد بيانات أولياء أمور.', 'No parent information.')}</p>}
            {s.phone && <p className="text-sm text-on-surface-variant">{tr('هاتف المخدوم', 'Student phone')}: <span dir="ltr">{s.phone}</span></p>}
            {s.address && <p className="text-sm text-on-surface-variant">{tr('العنوان', 'Address')}: {s.address}</p>}
          </CardContent>
        </Card>

        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-3">
            <h2 className="font-extrabold text-lg">{tr('الفصول والخدام', 'Classes & servants')}</h2>
            {s.classes?.length ? s.classes.map((c: any) => (
              <div key={c.id} className="p-3 rounded-lg bg-surface-container-low">
                <p className="font-bold">{c.name}</p>
                <p className="text-xs text-on-surface-variant">
                  {c.instructors?.length
                    ? c.instructors.map((i: any) => `${i.displayName}${i.phone ? ` (${i.phone})` : ''}`).join('، ')
                    : tr('لا يوجد خادم معيّن', 'No servant assigned')}
                </p>
              </div>
            )) : <p className="text-sm text-on-surface-variant">{tr('غير مسجل في فصل.', 'Not in a class.')}</p>}
          </CardContent>
        </Card>

        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-3">
            <h2 className="font-extrabold text-lg">{tr('آخر حضور', 'Recent attendance')}</h2>
            <p className="text-xs text-on-surface-variant">
              {tr('حاضر', 'Present')} {s.attendance.present} · {tr('غائب', 'Absent')} {s.attendance.absent} · {tr('متأخر', 'Late')} {s.attendance.late}
            </p>
            {s.attendance.recent.length ? s.attendance.recent.map((a: any) => (
              <div key={a.id} className="flex justify-between text-sm p-2 border-b border-outline-variant/40">
                <span>{formatDate(a.date, locale)} · {a.className}</span>
                <BadgeTag variant={a.status === 'present' ? 'success' : a.status === 'absent' ? 'error' : 'warning'}>
                  {STATUS_LABEL[a.status] ? tr(...STATUS_LABEL[a.status]) : a.status}
                </BadgeTag>
              </div>
            )) : <p className="text-sm text-on-surface-variant">{tr('لا يوجد سجل حضور بعد.', 'No attendance yet.')}</p>}
          </CardContent>
        </Card>

        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-3">
            <h2 className="font-extrabold text-lg">{tr('التقدم', 'Progress')}</h2>
            <p className="text-sm">{tr('دروس مكتملة', 'Lessons completed')}: <b>{s.progress.lessonsCompleted.length}</b></p>
            {s.progress.quizAttempts.slice(0, 5).map((q: any) => (
              <div key={q.id} className="flex justify-between text-sm">
                <span>{q.title}</span>
                <span className={q.passed ? 'text-success font-bold' : 'text-error font-bold'}>{Math.round(q.percentage)}%</span>
              </div>
            ))}
            {s.progress.taskSubmissions.slice(0, 5).map((t: any) => (
              <div key={t.id} className="flex justify-between text-sm">
                <span>{t.title}</span>
                <BadgeTag variant={t.status === 'approved' ? 'success' : t.status === 'rejected' ? 'error' : 'warning'}>
                  {t.status === 'approved' ? tr('مقبول', 'Approved') : t.status === 'rejected' ? tr('مرفوض', 'Rejected') : tr('قيد المراجعة', 'Pending')}
                </BadgeTag>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-3">
            <h2 className="font-extrabold text-lg">{tr('الإنجازات', 'Achievements')}</h2>
            {s.achievements.length ? (
              <div className="flex flex-wrap gap-2">
                {s.achievements.map((a: any) => <BadgeTag key={a.key} variant="secondary">{a.title}</BadgeTag>)}
              </div>
            ) : <p className="text-sm text-on-surface-variant">{tr('لا توجد إنجازات بعد.', 'No achievements yet.')}</p>}
          </CardContent>
        </Card>

        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-3">
            <h2 className="font-extrabold text-lg">{tr('طلبات الجوائز', 'Award requests')}</h2>
            {s.redemptions.length ? s.redemptions.map((r: any) => (
              <div key={r.id} className="flex justify-between text-sm">
                <span>{locale === 'en' ? r.title : r.titleAr || r.title} ({r.costPoints})</span>
                <BadgeTag variant={r.status === 'fulfilled' ? 'success' : r.status === 'rejected' ? 'error' : 'warning'}>
                  {r.status === 'fulfilled' ? tr('تم التسليم', 'Delivered') : r.status === 'rejected' ? tr('مرفوض', 'Rejected') : tr('قيد المراجعة', 'Pending')}
                </BadgeTag>
              </div>
            )) : <p className="text-sm text-on-surface-variant">{tr('لا توجد طلبات.', 'No requests.')}</p>}
          </CardContent>
        </Card>
      </div>

      {s.family && (
        <p className="text-xs text-on-surface-variant">
          {tr('الأسرة', 'Family')}: {s.family.name}
        </p>
      )}
    </PageTransition>
  );
}
