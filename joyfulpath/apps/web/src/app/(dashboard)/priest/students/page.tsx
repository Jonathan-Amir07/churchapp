'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageTransition, Card, CardContent } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';

/** Search every student, then open the full student view. */
export default function PriestStudentsPage() {
  const tr = useTr();
  const [search, setSearch] = useState('');
  const query = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : '';
  const { data, isLoading } = useApi<any>(`/students?take=100${query}`);
  const students: any[] = data?.data ?? [];

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-extrabold text-primary">{tr('المخدومين', 'Students')}</h1>
        <p className="text-on-surface-variant mt-1">
          {tr('ابحث بالاسم أو اسم المستخدم أو رقم الهاتف.', 'Search by name, username or phone.')}
        </p>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={tr('ابحث عن مخدوم...', 'Search students...')}
        className="w-full bg-surface-container border border-outline-variant rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
      />

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>
      ) : students.length === 0 ? (
        <p className="text-center text-on-surface-variant py-12">{tr('لا توجد نتائج.', 'No results.')}</p>
      ) : (
        <div className="grid gap-3">
          <p className="text-xs font-bold text-on-surface-variant">{data.total} {tr('مخدوم', 'students')}</p>
          {students.map((s) => (
            <Link key={s.id} href={`/students/${s.id}`}>
              <Card className="border border-outline-variant bg-surface-container-lowest hover:border-primary transition-colors">
                <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-extrabold text-on-surface">{s.displayName}</p>
                    <p className="text-xs text-on-surface-variant">
                      {s.classes?.map((c: any) => c.name).join('، ') || tr('بدون فصل', 'No class')}
                      {s.family?.father?.phone || s.family?.mother?.phone ? (
                        <> · <span dir="ltr">{s.family?.father?.phone || s.family?.mother?.phone}</span></>
                      ) : null}
                    </p>
                  </div>
                  <div className="text-end text-sm font-bold text-primary">
                    {s.totalXp} XP · {s.totalPoints} {tr('نقطة', 'pts')}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </PageTransition>
  );
}
