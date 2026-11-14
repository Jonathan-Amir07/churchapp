'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { Card, CardContent, Button, PageTransition, BadgeTag } from '@/components/ui';
import { useApi, useTr, formatDate } from '@/hooks/useApi';
import { apiClient } from '@/lib/apiClient';
import { useUser } from '@/hooks/useUser';
import { useNotificationStore } from '@/stores/notifications.store';

const STATUS: Record<string, [string, string]> = {
  present: ['حاضر', 'Present'],
  absent: ['غائب', 'Absent'],
  late: ['متأخر', 'Late'],
  excused: ['معتذر', 'Excused'],
};

/** Check in with the class code shown by the servant, and see your own history. */
export default function StudentAttendancePage() {
  const tr = useTr();
  const locale = useLocale();
  const addToast = useNotificationStore((s) => s.addToast);
  const { refresh } = useUser();
  const { data, mutate } = useApi<any>('/attendance/me', { revalidateOnFocus: true });
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);

  const checkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiClient.post('/attendance/qr/scan', { token: token.trim() });
      addToast(res.message || tr('تم تسجيل حضورك', 'Attendance recorded'), 'success');
      setToken('');
      await Promise.all([mutate(), refresh()]);
    } catch {
      addToast(tr('الكود غير صحيح أو انتهت صلاحيته، أو لست مسجلاً في هذا الفصل.', 'Invalid or expired code, or you are not in this class.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <h1 className="text-3xl font-extrabold text-primary">{tr('تسجيل الحضور', 'Class check-in')}</h1>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-6 space-y-4 text-center">
            <span className="material-symbols-outlined text-[48px] text-primary">pin</span>
            <form onSubmit={checkIn} className="space-y-3">
              <h2 className="font-bold">{tr('اكتب كود الفصل الذي يعرضه الخادم', 'Enter the class code from your servant')}</h2>
              <input
                value={token}
                onChange={(e) => setToken(e.target.value.toUpperCase())}
                maxLength={10}
                dir="ltr"
                required
                placeholder="A7B2C9D4E1"
                className="w-full text-center text-2xl font-black tracking-widest p-4 border-2 border-outline-variant rounded-xl bg-surface uppercase"
              />
              <Button type="submit" variant="primary" fullWidth size="lg" loading={busy}>{tr('تسجيل الحضور', 'Check in')}</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border border-outline-variant bg-surface-container-lowest">
          <CardContent className="p-6 space-y-3">
            <div className="flex justify-between items-center">
              <h2 className="font-extrabold">{tr('سجل حضورك', 'Your attendance')}</h2>
              {data && <span className="font-black text-primary">{data.rate}%</span>}
            </div>
            {data?.records?.length ? data.records.slice(0, 10).map((r: any) => (
              <div key={r.id} className="flex justify-between text-sm py-1.5 border-b border-outline-variant/40">
                <span>{formatDate(r.date, locale)} · {r.class.name}</span>
                <BadgeTag variant={r.status === 'present' ? 'success' : r.status === 'absent' ? 'error' : 'warning'}>
                  {STATUS[r.status] ? tr(...STATUS[r.status]) : r.status}
                </BadgeTag>
              </div>
            )) : <p className="text-sm text-on-surface-variant">{tr('لا يوجد سجل حضور بعد.', 'No attendance yet.')}</p>}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
