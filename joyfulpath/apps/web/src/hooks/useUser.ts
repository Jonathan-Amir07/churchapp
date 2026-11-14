'use client';

import { useMemo } from 'react';
import { useUserContext } from '@/components/providers/UserProvider';
import type { SessionUser } from '@/lib/session';

/**
 * Shape used across the dashboard components. The snake_case fields are kept
 * because many existing screens read them; all values now come from the API.
 */
export interface UserProfile {
  id: string;
  email: string | null;
  username: string;
  first_name: string;
  last_name: string;
  display_name: string;
  avatar_url: string | null;
  role: 'admin' | 'instructor' | 'parent' | 'student' | 'priest';
  locale: string;
  total_xp: number;
  total_points: number;
  current_streak: number;
  longest_streak: number;
  level_number: number | null;
  level_title: string | null;
}

function toProfile(user: SessionUser): UserProfile {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    first_name: user.firstName,
    last_name: user.lastName,
    display_name: user.displayName,
    avatar_url: user.avatarUrl,
    role: user.role,
    locale: user.locale,
    total_xp: user.totalXp,
    total_points: user.totalPoints,
    current_streak: user.currentStreak,
    longest_streak: user.longestStreak,
    level_number: user.currentLevel?.levelNumber ?? null,
    level_title: user.currentLevel?.titleAr ?? user.currentLevel?.title ?? null,
  };
}

/**
 * The signed-in user. Must be used inside the dashboard layout, which provides
 * the user from the server. `refresh()` re-reads it after XP / points change.
 */
export function useUser() {
  const context = useUserContext();
  const user = context?.user ?? null;
  const profile = useMemo(() => (user ? toProfile(user) : null), [user]);

  return {
    user,
    profile,
    loading: context?.loading ?? false,
    refresh: context?.refresh ?? (async () => undefined),
  };
}
