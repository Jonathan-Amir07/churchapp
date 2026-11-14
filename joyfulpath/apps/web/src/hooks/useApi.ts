'use client';

import useSWR, { type SWRConfiguration } from 'swr';
import { useLocale } from 'next-intl';
import { apiClient } from '@/lib/apiClient';

const fetcher = (path: string) => apiClient.get(path);

/**
 * Reads data from the backend API (GET /api<path>). Pass null to skip.
 * Every screen shows what the server returns; nothing is computed locally.
 */
export function useApi<T = any>(path: string | null, config?: SWRConfiguration) {
  return useSWR<T>(path, fetcher, { revalidateOnFocus: false, ...config });
}

/** Arabic-first inline text helper: tr('عربي', 'English'). */
export function useTr() {
  const isEn = useLocale() === 'en';
  return (ar: string, en: string) => (isEn ? en : ar);
}

export function formatDate(value: string | Date | null | undefined, locale: string) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString(locale === 'en' ? 'en-GB' : 'ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
