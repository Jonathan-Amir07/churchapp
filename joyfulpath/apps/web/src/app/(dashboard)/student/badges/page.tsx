'use client';

import { useLocale } from 'next-intl';
import { PageTransition, Card, CardContent } from '@/components/ui';
import { useApi, useTr, formatDate } from '@/hooks/useApi';

/** Achievements: earned ones come from the database, locked ones show how to earn them. */
export default function StudentBadgesPage() {
  const tr = useTr();
  const locale = useLocale();
  const { data: g, isLoading } = useApi<any>('/gamification/me');

  if (isLoading || !g) {
    return <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" /></div>;
  }

  const earned = g.achievements.filter((a: any) => a.earned).length;

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-extrabold text-primary">{tr('الأوسمة والإنجازات', 'Badges & achievements')}</h1>
        <p className="text-on-surface-variant mt-1">{earned} / {g.achievements.length} {tr('تم الحصول عليها', 'earned')}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {g.achievements.map((a: any) => (
          <Card key={a.id} className={`border bg-surface-container-lowest ${a.earned ? 'border-secondary' : 'border-outline-variant opacity-60'}`}>
            <CardContent className="p-5 flex gap-4 items-center">
              <span className={`material-symbols-outlined text-[40px] ${a.earned ? 'text-secondary' : 'text-outline'}`} style={{ fontVariationSettings: "'FILL' 1" }}>
                {a.earned ? 'military_tech' : 'lock'}
              </span>
              <div>
                <h3 className="font-extrabold">{a.title}</h3>
                <p className="text-xs text-on-surface-variant">{a.description}</p>
                {a.earnedAt && <p className="text-[11px] text-secondary font-bold mt-1">{formatDate(a.earnedAt, locale)}</p>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </PageTransition>
  );
}
