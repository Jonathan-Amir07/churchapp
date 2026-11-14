'use client';

import { PageTransition, Card, CardContent } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';

/** Ranking of the student's own class, by XP. */
export default function StudentLeaderboardPage() {
  const tr = useTr();
  const { data, isLoading } = useApi<any>('/gamification/leaderboard/mine', { revalidateOnFocus: true });
  const entries: any[] = data?.entries ?? [];

  return (
    <PageTransition className="space-y-6 max-w-4xl mx-auto pb-20 md:pb-0">
      <div className="text-center space-y-1">
        <h1 className="text-3xl font-extrabold text-on-surface">{tr('لوحة الشرف', 'Leaderboard')}</h1>
        {data?.className && <p className="text-on-surface-variant">{data.className}</p>}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>
      ) : entries.length === 0 ? (
        <p className="text-center text-on-surface-variant py-12">{tr('لا توجد بيانات بعد.', 'No data yet.')}</p>
      ) : (
        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-0 divide-y divide-outline-variant/50">
            {entries.map((e) => (
              <div key={e.id} className={`flex items-center gap-4 py-4 px-6 ${e.isMe ? 'bg-primary/5' : ''}`}>
                <span className="w-10 text-center font-black text-xl text-on-surface-variant">
                  {e.rank <= 3 ? <span className="material-symbols-outlined text-secondary" style={{ fontVariationSettings: "'FILL' 1" }}>emoji_events</span> : e.rank}
                </span>
                <div className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold">
                  {(e.displayName || e.firstName)?.charAt(0)}
                </div>
                <span className={`flex-1 font-bold ${e.isMe ? 'text-primary' : ''}`}>
                  {e.displayName || `${e.firstName} ${e.lastName}`} {e.isMe && `(${tr('أنت', 'you')})`}
                </span>
                <div className="text-end">
                  <p className="font-black">{e.totalXp.toLocaleString()} XP</p>
                  {e.currentLevel && <p className="text-xs font-bold text-primary">{tr('مستوى', 'Level')} {e.currentLevel.levelNumber}</p>}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </PageTransition>
  );
}
