'use client';

import { useState } from 'react';
import { useLocale } from 'next-intl';
import { PageTransition, Card, CardContent, Button, BadgeTag } from '@/components/ui';
import { useApi, useTr, formatDate } from '@/hooks/useApi';
import { apiClient } from '@/lib/apiClient';
import { useNotificationStore } from '@/stores/notifications.store';

/** Upcoming events. Registration is stored on the server: one seat per student. */
export default function StudentEventsPage() {
  const tr = useTr();
  const locale = useLocale();
  const addToast = useNotificationStore((s) => s.addToast);
  const { data: events, isLoading, mutate } = useApi<any[]>('/events');
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = async (event: any) => {
    setBusy(event.id);
    try {
      if (event.hasRsvp) await apiClient.delete(`/events/${event.id}/rsvp`);
      else await apiClient.post(`/events/${event.id}/rsvp`);
      await mutate();
      addToast(event.hasRsvp ? tr('تم إلغاء التسجيل', 'Registration cancelled') : tr('تم تسجيلك في الفعالية', 'You are registered'), 'success');
    } catch {
      addToast(tr('تعذر إتمام العملية. ربما اكتمل العدد.', 'Could not complete. The event may be full.'), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <h1 className="text-3xl font-extrabold text-primary">{tr('الفعاليات', 'Events')}</h1>

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>
      ) : !events?.length ? (
        <p className="text-center text-on-surface-variant py-12">{tr('لا توجد فعاليات قادمة.', 'No upcoming events.')}</p>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((e) => (
            <Card key={e.id} className="border border-outline-variant bg-surface-container-lowest">
              <CardContent className="p-5 space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <h2 className="font-extrabold text-lg">{e.title}</h2>
                  {e.hasRsvp && <BadgeTag variant="success">{tr('مسجّل', 'Registered')}</BadgeTag>}
                </div>
                <p className="text-sm text-on-surface-variant line-clamp-3">{e.description}</p>
                <p className="text-xs text-on-surface-variant">
                  {formatDate(e.date, locale)} · {e.time}{e.endTime ? ` - ${e.endTime}` : ''}<br />
                  {e.location} · {e.currentRsvp}/{e.maxCapacity}
                </p>
                <Button
                  fullWidth
                  size="sm"
                  variant={e.hasRsvp ? 'outline' : 'primary'}
                  loading={busy === e.id}
                  disabled={!e.hasRsvp && e.isFull}
                  onClick={() => toggle(e)}
                >
                  {e.hasRsvp ? tr('إلغاء التسجيل', 'Cancel') : e.isFull ? tr('اكتمل العدد', 'Full') : tr('سجّل الآن', 'Register')}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageTransition>
  );
}
