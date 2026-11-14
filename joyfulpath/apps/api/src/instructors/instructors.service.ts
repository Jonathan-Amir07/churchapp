import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { AuthUser, isSupervisor } from '../common/auth-user';

@Injectable()
export class InstructorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  /**
   * Dashboard numbers for the classes the caller is responsible for: every
   * class for admin / priest, assigned classes for an instructor.
   */
  async getDashboardStats(user: AuthUser) {
    const classWhere = isSupervisor(user.role)
      ? { deletedAt: null }
      : this.access.instructorClassWhere(user.userId);

    const classRows = await this.prisma.class.findMany({
      where: classWhere,
      orderBy: { name: 'asc' },
      include: {
        members: {
          where: { role: 'student', isActive: true, user: { deletedAt: null } },
          select: { userId: true },
        },
      },
    });
    const classIds = classRows.map((c) => c.id);
    const studentIds = [
      ...new Set(classRows.flatMap((c) => c.members.map((m) => m.userId))),
    ];

    const [pendingGrading, pendingRedemptions, recentSubmissions] =
      await Promise.all([
        this.prisma.taskSubmission.count({
          where: { status: 'pending', task: { classId: { in: classIds } } },
        }),
        this.prisma.rewardRedemption.count({
          where: { status: 'pending', userId: { in: studentIds } },
        }),
        this.prisma.taskSubmission.findMany({
          where: { task: { classId: { in: classIds } } },
          orderBy: { submittedAt: 'desc' },
          take: 5,
          select: {
            id: true,
            status: true,
            submittedAt: true,
            task: { select: { title: true } },
            student: { select: { id: true, displayName: true } },
          },
        }),
      ]);

    return {
      classes: classRows.map(({ members, ...c }) => ({
        ...c,
        studentCount: members.length,
        _count: { members: members.length },
      })),
      totalStudents: studentIds.length,
      pendingGrading,
      pendingRedemptions,
      recentActivity: recentSubmissions.map((s) => ({
        id: s.id,
        type: 'task_submission',
        status: s.status,
        createdAt: s.submittedAt,
        title: s.task.title,
        user: s.student,
      })),
    };
  }
}
