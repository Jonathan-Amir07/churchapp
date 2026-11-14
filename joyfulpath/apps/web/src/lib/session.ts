import 'server-only';
import { cookies } from 'next/headers';

export type UserRole = 'admin' | 'priest' | 'instructor' | 'parent' | 'student';

/** The signed-in user, exactly as returned by GET /api/users/me. */
export interface SessionUser {
  id: string;
  username: string;
  email: string | null;
  firstName: string;
  lastName: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  locale: string;
  phone: string | null;
  address: string | null;
  school: string | null;
  schoolYear: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  totalXp: number;
  totalPoints: number;
  currentStreak: number;
  longestStreak: number;
  isProfileComplete: boolean;
  forcePasswordChange: boolean;
  familyId: string | null;
  currentLevel: {
    id: string;
    levelNumber: number;
    title: string;
    titleAr: string | null;
    minXp: number;
    maxXp: number;
  } | null;
}

export const API_URL = process.env.API_URL || 'http://localhost:3001';

/**
 * Reads the session on the server by asking the API who the cookie belongs to.
 * The API is the only authority: the web app never decodes or trusts the token
 * on its own for anything beyond routing.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('ACCESS_TOKEN')?.value;
  if (!token) return null;

  try {
    const res = await fetch(`${API_URL}/api/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as SessionUser;
  } catch {
    return null;
  }
}

export function dashboardPathForRole(role: string): string {
  switch (role) {
    case 'admin':
      return '/admin/dashboard';
    case 'priest':
      return '/priest/dashboard';
    case 'instructor':
      return '/instructor/dashboard';
    case 'parent':
      return '/parent/dashboard';
    default:
      return '/student/dashboard';
  }
}
