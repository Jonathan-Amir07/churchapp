'use client';

import { createContext, useContext, type ReactNode } from 'react';
import useSWR from 'swr';
import { apiClient } from '@/lib/apiClient';
import type { SessionUser } from '@/lib/session';

interface UserContextValue {
  user: SessionUser | null;
  loading: boolean;
  /** Re-reads the user from the API (e.g. after XP or points change). */
  refresh: () => Promise<unknown>;
}

const UserContext = createContext<UserContextValue | null>(null);

/**
 * Holds the signed-in user for the dashboard. The server layout provides the
 * initial value, so there is no loading flash; SWR keeps it fresh afterwards.
 */
export function UserProvider({
  initialUser,
  children,
}: {
  initialUser: SessionUser | null;
  children: ReactNode;
}) {
  const { data, isLoading, mutate } = useSWR<SessionUser>(
    '/users/me',
    (url: string) => apiClient.get(url),
    {
      fallbackData: initialUser ?? undefined,
      revalidateOnMount: !initialUser,
      shouldRetryOnError: false,
    },
  );

  return (
    <UserContext.Provider
      value={{
        user: data ?? null,
        loading: !data && isLoading,
        refresh: () => mutate(),
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUserContext(): UserContextValue | null {
  return useContext(UserContext);
}
