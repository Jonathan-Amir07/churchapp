import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';

@Injectable()
export class ParentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  /**
   * The parent's own children with a summary of each. The detailed view of one
   * child is GET /students/:id, which applies the same family check.
   */
  async getChildren(parentId: string) {
    const childIds = await this.access.parentChildIds(parentId);
    if (childIds.length === 0) return [];

    const [children, attendance, pendingRewards] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: childIds } },
        orderBy: { firstName: 'asc' },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          displayName: true,
          avatarUrl: true,
          schoolYear: true,
          totalXp: true,
          totalPoints: true,
          currentStreak: true,
          currentLevel: {
            select: {
              levelNumber: true,
              title: true,
              titleAr: true,
              minXp: true,
              maxXp: true,
            },
          },
          classMembers: {
            where: {
              role: 'student',
              isActive: true,
              class: { deletedAt: null },
            },
            select: { class: { select: { id: true, name: true } } },
          },
          _count: {
            select: {
              lessonProgress: { where: { status: 'completed' } },
              studentAchievements: true,
            },
          },
        },
      }),
      this.prisma.attendance.groupBy({
        by: ['userId', 'status'],
        where: { userId: { in: childIds } },
        _count: { _all: true },
      }),
      this.prisma.rewardRedemption.groupBy({
        by: ['userId'],
        where: { userId: { in: childIds }, status: 'pending' },
        _count: { _all: true },
      }),
    ]);

    return children.map(({ classMembers, _count, ...child }) => {
      const rows = attendance.filter((a) => a.userId === child.id);
      const total = rows.reduce((sum, r) => sum + r._count._all, 0);
      const present =
        rows.find((r) => r.status === 'present')?._count._all ?? 0;
      return {
        ...child,
        classes: classMembers.map((m) => m.class),
        lessonsCompleted: _count.lessonProgress,
        achievementsCount: _count.studentAchievements,
        attendance: {
          present,
          total,
          rate: total > 0 ? Math.round((present / total) * 100) : 0,
        },
        pendingRewards:
          pendingRewards.find((p) => p.userId === child.id)?._count._all ?? 0,
      };
    });
  }
}
