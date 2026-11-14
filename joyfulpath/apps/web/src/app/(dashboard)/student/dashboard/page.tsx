'use client';

import Link from 'next/link';
import { PageTransition, Card, CardContent, ProgressBar, StatCard } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';
import { useUser } from '@/hooks/useUser';

const SOURCE_LABEL: Record<string, [string, string]> = {
  lesson: ['إكمال درس', 'Lesson completed'],
  quiz: ['اختبار', 'Quiz'],
  task: ['مهمة', 'Task'],
  attendance: ['حضور', 'Attendance'],
  game: ['لعبة', 'Game'],
  reading_plan: ['قراءة', 'Reading'],
};

/** Everything here is the balance stored on the server. */
export default function StudentDashboard() {
  const tr = useTr();
  const { profile } = useUser();
  const { data: g, isLoading } = useApi<any>('/gamification/me', { revalidateOnFocus: true });

  if (isLoading || !g) {
    return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" /></div>;
  }

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-primary">
          {tr('أهلاً', 'Welcome')} {profile?.first_name}
        </h1>
        <p className="text-on-surface-variant mt-1">{tr('تابع تقدمك واكسب المزيد من النقاط.', 'Follow your progress and earn more points.')}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon="insights" label={tr('نقاط الخبرة', 'XP')} value={g.xp} />
        <StatCard icon="stars" label={tr('النقاط', 'Points')} value={g.points} iconColor="text-secondary bg-secondary/10" />
        <StatCard icon="local_fire_department" label={tr('أيام متتالية', 'Streak')} value={g.streak} iconColor="text-orange-600 bg-orange-100" />
        <StatCard icon="event_available" label={tr('الحضور', 'Attendance')} value={`${g.stats.attendanceRate}%`} />
      </div>

      <Card className="border border-outline-variant bg-surface-container-lowest">
        <CardContent className="p-5 space-y-3">
          <div className="flex justify-between font-extrabold">
            <span>{tr('المستوى', 'Level')} {g.level?.number}: {g.level?.titleAr || g.level?.title}</span>
            {g.nextLevel && <span className="text-sm text-on-surface-variant">{g.xpToNextLevel} XP {tr('للمستوى التالي', 'to next level')}</span>}
          </div>
          <ProgressBar value={g.levelProgress} size="lg" />
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-3">
            <h2 className="font-extrabold text-lg">{tr('إنجازاتك', 'Your progress')}</h2>
            <p className="text-sm">{tr('دروس مكتملة', 'Lessons completed')}: <b>{g.stats.lessonsCompleted}</b></p>
            <p className="text-sm">{tr('اختبارات ناجحة', 'Quizzes passed')}: <b>{g.stats.quizzesPassed}</b></p>
            <p className="text-sm">{tr('مهام مقبولة', 'Tasks approved')}: <b>{g.stats.tasksApproved}</b></p>
            <Link href="/student/badges" className="text-primary font-bold text-sm">
              {tr('عرض كل الأوسمة', 'View all badges')} ←
            </Link>
          </CardContent>
        </Card>

        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-5 space-y-2">
            <h2 className="font-extrabold text-lg">{tr('آخر النشاطات', 'Recent activity')}</h2>
            {g.recentActivity.length ? g.recentActivity.map((a: any) => (
              <div key={a.id} className="flex justify-between text-sm border-b border-outline-variant/40 py-1.5">
                <span>{SOURCE_LABEL[a.source] ? tr(...SOURCE_LABEL[a.source]) : a.source}</span>
                <span className="font-bold text-secondary">+{a.xpAmount} XP</span>
              </div>
            )) : <p className="text-sm text-on-surface-variant">{tr('ابدأ درساً لتكسب أول نقاطك!', 'Start a lesson to earn your first points!')}</p>}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ['/student/lessons', 'menu_book', tr('الدروس', 'Lessons')],
          ['/student/tasks', 'task_alt', tr('المهام', 'Tasks')],
          ['/student/quizzes', 'quiz', tr('الاختبارات', 'Quizzes')],
          ['/student/store', 'shopping_bag', tr('المتجر', 'Store')],
        ].map(([href, icon, label]) => (
          <Link key={href} href={href} className="flex flex-col items-center gap-2 p-4 rounded-xl border border-outline-variant bg-surface-container-lowest hover:border-primary transition-colors">
            <span className="material-symbols-outlined text-primary text-[32px]">{icon}</span>
            <span className="font-bold text-sm">{label}</span>
          </Link>
        ))}
      </div>
    </PageTransition>
  );
}
