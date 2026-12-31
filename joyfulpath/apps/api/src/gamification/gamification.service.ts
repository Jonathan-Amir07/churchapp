import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GamificationService {
  private readonly logger = new Logger(GamificationService.name);

  constructor(private prisma: PrismaService) {}

  async processXpGain(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { currentLevel: true },
    });

    if (!user) return;

    // Fetch all levels
    const levels = await this.prisma.level.findMany({
      orderBy: { minXp: 'asc' },
    });

    // Find correct level
    let newLevel = levels[0];
    for (const lvl of levels) {
      if (user.totalXp >= lvl.minXp) {
        newLevel = lvl;
      }
    }

    if (
      !user.currentLevel ||
      user.currentLevel.levelNumber < newLevel.levelNumber
    ) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { currentLevelId: newLevel.id },
      });
      this.logger.log(
        `User ${userId} leveled up to Level ${newLevel.levelNumber}!`,
      );

      await this.prisma.notification.create({
        data: {
          userId,
          channel: 'in-app',
          type: 'gamification',
          payload: JSON.stringify({
            title: 'Level Up!',
            message: `Congratulations! You have reached Level ${newLevel.levelNumber}: ${newLevel.title}`,
          }),
        },
      });
    }
  }

  async awardActivity(
    userId: string,
    source: string,
    sourceId: string,
    xpAwarded: number,
    pointsAwarded: number,
  ) {
    if (xpAwarded <= 0 && pointsAwarded <= 0) return;

    try {
      await this.prisma.$transaction(async (tx) => {
        // Find if we already awarded XP for this exact source+sourceId
        const existingEntry = await tx.xpEntry.findFirst({
          where: { userId, source, sourceId },
        });

        let netXpToAward = xpAwarded;
        let netPointsToAward = pointsAwarded;

        if (existingEntry) {
          // Idempotent: If it's a quiz, maybe they got a higher score.
          // We only award the difference if the new XP is higher.
          if (xpAwarded > existingEntry.xpAmount) {
            netXpToAward = xpAwarded - existingEntry.xpAmount;
            netPointsToAward = 0;

            await tx.xpEntry.update({
              where: { id: existingEntry.id },
              data: { xpAmount: xpAwarded },
            });
          } else {
            // Already awarded this amount or more, do nothing
            return;
          }
        } else {
          // Create new entry
          await tx.xpEntry.create({
            data: {
              userId,
              source,
              sourceId,
              xpAmount: netXpToAward,
            },
          });
        }

        if (netXpToAward > 0 || netPointsToAward > 0) {
          await tx.user.update({
            where: { id: userId },
            data: {
              totalXp: { increment: netXpToAward },
              totalPoints: { increment: netPointsToAward },
            },
          });

          if (netPointsToAward > 0) {
            await tx.pointsTransaction.create({
              data: {
                userId,
                amount: netPointsToAward,
                type: 'earned',
                source,
                sourceId,
                description: `Earned from ${source}`,
              },
            });
          }
        }
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        this.logger.warn(
          `Duplicate XP grant prevented for user ${userId}, source: ${source}, sourceId: ${sourceId}`,
        );
        return;
      }
      throw error;
    }

    // Process streak on any valid activity
    await this.processStreak(userId);
    // Check achievements
    await this.checkAndAwardAchievements(userId);
  }

  async processStreak(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return;

    const now = new Date();
    const lastActive = user.lastActiveAt;

    let newCurrentStreak = user.currentStreak;
    let newLongestStreak = user.longestStreak;

    if (!lastActive) {
      newCurrentStreak = 1;
      newLongestStreak = Math.max(1, user.longestStreak);
    } else {
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const lastActiveDate = new Date(
        lastActive.getFullYear(),
        lastActive.getMonth(),
        lastActive.getDate(),
      );

      const diffTime = Math.abs(today.getTime() - lastActiveDate.getTime());
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        // Continued streak
        newCurrentStreak += 1;
        newLongestStreak = Math.max(newCurrentStreak, user.longestStreak);
      } else if (diffDays > 1) {
        // Broke streak
        newCurrentStreak = 1;
      }
      // If diffDays === 0, same day, no streak change
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        currentStreak: newCurrentStreak,
        longestStreak: newLongestStreak,
        lastActiveAt: now,
      },
    });
  }

  async checkAndAwardAchievements(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return;

    // A real implementation would parse achievement.criteria (JSON)
    // and compare with user stats (XP, Points, Streaks, etc.)
    // For this engine implementation, we will query all achievements and
    // mock the evaluation for demonstration, ensuring idempotency.

    const achievements = await this.prisma.achievement.findMany();

    for (const achievement of achievements) {
      // Evaluate basic criteria dynamically (e.g. min XP)
      let earned = false;
      try {
        const criteria = JSON.parse(achievement.criteria || '{}');
        if (criteria.minXp && user.totalXp >= criteria.minXp) earned = true;
        if (criteria.minStreak && user.currentStreak >= criteria.minStreak)
          earned = true;
      } catch (e) {
        // Ignore JSON parse errors
      }

      if (earned) {
        // Grant idempotently
        const existing = await this.prisma.studentAchievement.findUnique({
          where: {
            userId_achievementId: {
              userId,
              achievementId: achievement.id,
            },
          },
        });

        if (!existing) {
          await this.prisma.studentAchievement.create({
            data: {
              userId,
              achievementId: achievement.id,
              earnedAt: new Date(),
            },
          });

          await this.prisma.notification.create({
            data: {
              userId,
              channel: 'in-app',
              type: 'achievement',
              payload: JSON.stringify({
                title: 'Achievement Unlocked!',
                message: `You earned the achievement: ${achievement.title}`,
                achievementId: achievement.id,
              }),
            },
          });
        }
      }
    }
  }

  /**
   * Everything the student dashboard shows about progress. The numbers come
   * straight from the database; the client never computes its own balance.
   */
  async getSummary(userId: string) {
    const [user, levels, achievements, earned, recent, counts] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            displayName: true,
            totalXp: true,
            totalPoints: true,
            currentStreak: true,
            longestStreak: true,
          },
        }),
        this.prisma.level.findMany({ orderBy: { minXp: 'asc' } }),
        this.prisma.achievement.findMany({ orderBy: { createdAt: 'asc' } }),
        this.prisma.studentAchievement.findMany({
          where: { userId },
          select: { achievementId: true, earnedAt: true },
        }),
        this.prisma.xpEntry.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: { id: true, source: true, xpAmount: true, createdAt: true },
        }),
        Promise.all([
          this.prisma.lessonProgress.count({
            where: { userId, status: 'completed' },
          }),
          this.prisma.quizAttempt.findMany({
            where: { studentId: userId, passed: true },
            distinct: ['quizId'],
            select: { quizId: true },
          }),
          this.prisma.taskSubmission.count({
            where: { studentId: userId, status: 'approved' },
          }),
          this.prisma.attendance.count({
            where: { userId, status: 'present' },
          }),
          this.prisma.attendance.count({ where: { userId } }),
        ]),
      ]);

    const totalXp = user?.totalXp ?? 0;
    let level = levels[0] ?? null;
    for (const candidate of levels) {
      if (totalXp >= candidate.minXp) level = candidate;
    }
    const nextLevel = level
      ? (levels.find((l) => l.levelNumber === level.levelNumber + 1) ?? null)
      : null;
    const span = level && nextLevel ? nextLevel.minXp - level.minXp : 0;
    const earnedMap = new Map(earned.map((e) => [e.achievementId, e.earnedAt]));
    const [lessonsCompleted, quizzesPassed, tasksApproved, present, sessions] =
      counts;

    return {
      xp: totalXp,
      points: user?.totalPoints ?? 0,
      streak: user?.currentStreak ?? 0,
      longestStreak: user?.longestStreak ?? 0,
      level: level
        ? {
            number: level.levelNumber,
            title: level.title,
            titleAr: level.titleAr,
            minXp: level.minXp,
          }
        : null,
      nextLevel: nextLevel
        ? {
            number: nextLevel.levelNumber,
            title: nextLevel.title,
            titleAr: nextLevel.titleAr,
            minXp: nextLevel.minXp,
          }
        : null,
      levelProgress:
        span > 0
          ? Math.min(100, Math.round(((totalXp - level.minXp) / span) * 100))
          : 100,
      xpToNextLevel: nextLevel ? Math.max(0, nextLevel.minXp - totalXp) : 0,
      stats: {
        lessonsCompleted,
        quizzesPassed: quizzesPassed.length,
        tasksApproved,
        attendancePresent: present,
        attendanceRate:
          sessions > 0 ? Math.round((present / sessions) * 100) : 0,
      },
      achievements: achievements.map((a) => ({
        id: a.id,
        key: a.key,
        title: a.title,
        description: a.description,
        category: a.category,
        earned: earnedMap.has(a.id),
        earnedAt: earnedMap.get(a.id) ?? null,
      })),
      recentActivity: recent,
    };
  }

  async getClassLeaderboard(classId: string) {
    const members = await this.prisma.classMember.findMany({
      where: {
        classId,
        role: 'student',
        isActive: true,
        user: { deletedAt: null, isActive: true },
      },
      select: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            displayName: true,
            avatarUrl: true,
            totalXp: true,
            totalPoints: true,
            currentStreak: true,
            currentLevel: {
              select: { levelNumber: true, title: true, titleAr: true },
            },
          },
        },
      },
    });
    return members
      .map((m) => m.user)
      .sort((a, b) => b.totalXp - a.totalXp)
      .map((u, index) => ({ ...u, rank: index + 1 }));
  }

  async getLeaderboard(type: 'xp' | 'points' | 'streak', limit: number = 50) {
    const orderBy =
      type === 'xp'
        ? { totalXp: 'desc' }
        : type === 'points'
          ? { totalPoints: 'desc' }
          : { currentStreak: 'desc' };

    const users = await this.prisma.user.findMany({
      where: { role: 'student', isActive: true, deletedAt: null },
      orderBy: orderBy as any,
      take: limit,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        displayName: true,
        avatarUrl: true,
        totalXp: true,
        totalPoints: true,
        currentStreak: true,
        currentLevel: {
          select: { levelNumber: true, title: true, titleAr: true },
        },
      },
    });

    return users.map((u, index) => ({
      ...u,
      rank: index + 1,
    }));
  }
}
