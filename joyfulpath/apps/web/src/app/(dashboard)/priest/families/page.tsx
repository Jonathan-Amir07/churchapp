'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageTransition, Card, CardContent } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';

/** Every family with its parents' phone numbers and children. */
export default function PriestFamiliesPage() {
  const tr = useTr();
  const [search, setSearch] = useState('');
  const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  const { data: families, isLoading } = useApi<any[]>(`/priests/families${q}`);

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-extrabold text-primary">{tr('الأسر', 'Families')}</h1>
        <p className="text-on-surface-variant mt-1">
          {tr('أولياء الأمور وأرقام هواتفهم وأبناؤهم.', 'Parents, their phone numbers and children.')}
        </p>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={tr('ابحث باسم الأسرة أو ولي الأمر أو الهاتف...', 'Search family, parent or phone...')}
        className="w-full bg-surface-container border border-outline-variant rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
      />

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>
      ) : !families?.length ? (
        <p className="text-center text-on-surface-variant py-12">{tr('لا توجد أسر.', 'No families.')}</p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {families.map((f) => (
            <Card key={f.id} className="border border-outline-variant bg-surface-container-lowest">
              <CardContent className="p-5 space-y-3">
                <h2 className="font-extrabold text-lg">{f.name}</h2>
                {[
                  [tr('الأب', 'Father'), f.father],
                  [tr('الأم', 'Mother'), f.mother],
                ].map(([label, p]: any) =>
                  p ? (
                    <div key={label} className="flex justify-between text-sm">
                      <span>{label}: <b>{p.displayName}</b></span>
                      {p.phone && <a href={`tel:${p.phone}`} dir="ltr" className="text-primary font-bold">{p.phone}</a>}
                    </div>
                  ) : null,
                )}
                <div className="pt-2 border-t border-outline-variant/50 space-y-1">
                  {f.children.map((c: any) => (
                    <Link key={c.id} href={`/students/${c.id}`} className="flex justify-between text-sm hover:text-primary">
                      <span>{c.displayName}</span>
                      <span className="text-on-surface-variant">{c.classes.map((k: any) => k.name).join('، ')}</span>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageTransition>
  );
}
