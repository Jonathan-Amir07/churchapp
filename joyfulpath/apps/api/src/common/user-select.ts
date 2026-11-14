import { Prisma } from '@joyfulpath/database';

/**
 * The only user columns that may leave the API. passwordHash and pinHash are
 * deliberately absent: never return a raw User row to a client.
 */
export const PUBLIC_USER_SELECT = {
  id: true,
  username: true,
  email: true,
  firstName: true,
  lastName: true,
  displayName: true,
  avatarUrl: true,
  role: true,
  gender: true,
  dateOfBirth: true,
  address: true,
  phone: true,
  school: true,
  schoolYear: true,
  isProfileComplete: true,
  locale: true,
  totalXp: true,
  totalPoints: true,
  currentStreak: true,
  longestStreak: true,
  lastActiveAt: true,
  isActive: true,
  accountStatus: true,
  familyId: true,
  forcePasswordChange: true,
  createdAt: true,
  currentLevel: {
    select: {
      id: true,
      levelNumber: true,
      title: true,
      titleAr: true,
      minXp: true,
      maxXp: true,
    },
  },
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{
  select: typeof PUBLIC_USER_SELECT;
}>;
