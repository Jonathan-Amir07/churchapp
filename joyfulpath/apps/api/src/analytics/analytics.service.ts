import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { AuthUser } from '../common/auth-user';

const rate = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  /** One class: only supervisors and the instructors assigned to it. */
  async getClassOverview(classId: string, user: AuthUser) {
    await this.access.assertCanManageClass(user, classId);

    const [totalStudents, presentCount, totalAttendance, totalLessons, recent] =
      await Promise.all([
        this.prisma.classMember.count({
          where: {
            classId,
            role: 'student',
            isActive: true,
            user: { deletedAt: null },
          },
        }),
        this.prisma.attendance.count({ where: { classId, status: 'present' } }),
        this.prisma.attendance.count({ where: { classId } }),
        this.prisma.lesson.count({ where: { classId, deletedAt: null } }),
        this.prisma.quizAttempt.findMany({
          where: { quiz: { classId }, answersSnapshot: { not: '{}' } },
          orderBy: { completedAt: 'desc' },
          take: 10,
          select: {
            id: true,
            percentage: true,
            passed: true,
            completedAt: true,
            student: { select: { id: true, displayName: true } },
            quiz: { select: { title: true } },
          },
        }),
      ]);

    return {
      totalStudents,
      attendanceRate: rate(presentCount, totalAttendance),
      totalLessons,
      totalClasses: totalLessons, // kept for existing screens
      recentAttempts: recent.map((a) => ({
        ...a,
        percentage: Number(a.percentage),
      })),
    };
  }

  /** Headline numbers for the admin / priest dashboards. */
  async getGlobalDashboard() {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const activeStudent = { role: 'student', isActive: true, deletedAt: null };

    const [
      totalStudents,
      totalInstructors,
      totalParents,
      totalClasses,
      totalLessons,
      activeUsers,
      presentCount,
      totalAttendance,
      pendingRedemptions,
      pendingSubmissions,
    ] = await Promise.all([
      this.prisma.user.count({ where: activeStudent }),
      this.prisma.user.count({
        where: { role: 'instructor', isActive: true, deletedAt: null },
      }),
      this.prisma.user.count({
        where: { role: 'parent', isActive: true, deletedAt: null },
      }),
      this.prisma.class.count({ where: { deletedAt: null } }),
      this.prisma.lesson.count({ where: { deletedAt: null } }),
      this.prisma.user.count({
        where: { deletedAt: null, lastActiveAt: { gte: weekAgo } },
      }),
      this.prisma.attendance.count({ where: { status: 'present' } }),
      this.prisma.attendance.count(),
      this.prisma.rewardRedemption.count({ where: { status: 'pending' } }),
      this.prisma.taskSubmission.count({ where: { status: 'pending' } }),
    ]);

    return {
      totalStudents,
      totalInstructors,
      totalParents,
      totalClasses,
      totalLessons,
      activeUsers,
      attendanceRate: rate(presentCount, totalAttendance),
      pendingRedemptions,
      pendingSubmissions,
    };
  }

  /**
   * Supervision view for the priest / admin: every class with its instructors,
   * student count, attendance rate and activity, plus every instructor with
   * the classes they serve.
   */
  async getSupervisionOverview() {
    const classes = await this.prisma.class.findMany({
      where: { deletedAt: null },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        gradeLevel: true,
        members: {
          where: { isActive: true, user: { deletedAt: null } },
          select: {
            role: true,
            user: {
              select: {
                id: true,
                displayName: true,
                phone: true,
                totalXp: true,
              },
            },
          },
        },
        _count: {
          select: {
            lessons: { where: { deletedAt: null } },
            tasks: { where: { deletedAt: null } },
            quizzes: { where: { deletedAt: null } },
          },
        },
      },
    });

    const attendance = await this.prisma.attendance.groupBy({
      by: ['classId', 'status'],
      _count: { _all: true },
    });
    const attendanceByClass = new Map<
      string,
      { present: number; total: number }
    >();
    for (const row of attendance) {
      const entry = attendanceByClass.get(row.classId) ?? {
        present: 0,
        total: 0,
      };
      entry.total += row._count._all;
      if (row.status === 'present') entry.present += row._count._all;
      attendanceByClass.set(row.classId, entry);
    }

    const instructorMap = new Map<
      string,
      {
        id: string;
        displayName: string;
        phone: string | null;
        classes: { id: string; name: string }[];
        studentCount: number;
      }
    >();

    const classRows = classes.map((c) => {
      const students = c.members.filter((m) => m.role === 'student');
      const instructors = c.members.filter((m) => m.role === 'instructor');
      const att = attendanceByClass.get(c.id) ?? { present: 0, total: 0 };

      for (const { user } of instructors) {
        const entry = instructorMap.get(user.id) ?? {
          id: user.id,
          displayName: user.displayName,
          phone: user.phone,
          classes: [],
          studentCount: 0,
        };
        entry.classes.push({ id: c.id, name: c.name });
        entry.studentCount += students.length;
        instructorMap.set(user.id, entry);
      }

      return {
        id: c.id,
        name: c.name,
        gradeLevel: c.gradeLevel,
        studentCount: students.length,
        instructors: instructors.map((i) => ({
          id: i.user.id,
          displayName: i.user.displayName,
        })),
        attendanceRate: rate(att.present, att.total),
        attendanceSessions: att.total,
        averageXp: students.length
          ? Math.round(
              students.reduce((sum, s) => sum + s.user.totalXp, 0) /
                students.length,
            )
          : 0,
        lessons: c._count.lessons,
        tasks: c._count.tasks,
        quizzes: c._count.quizzes,
      };
    });

    // Instructors that are not assigned to any class yet are listed too.
    const allInstructors = await this.prisma.user.findMany({
      where: { role: 'instructor', isActive: true, deletedAt: null },
      select: { id: true, displayName: true, phone: true },
      orderBy: { displayName: 'asc' },
    });

    return {
      classes: classRows,
      instructors: allInstructors.map(
        (i) =>
          instructorMap.get(i.id) ?? { ...i, classes: [], studentCount: 0 },
      ),
    };
  }

  /** Compact numbers for one student (the full view is GET /students/:id). */
  async getStudentAnalytics(studentId: string, user: AuthUser) {
    await this.access.assertCanAccessStudent(user, studentId);

    const [
      student,
      presentCount,
      totalAttendance,
      tasksCompleted,
      attempts,
      achievementsCount,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: studentId },
        select: {
          totalXp: true,
          totalPoints: true,
          currentStreak: true,
          longestStreak: true,
          currentLevel: { select: { title: true, titleAr: true } },
        },
      }),
      this.prisma.attendance.count({
        where: { userId: studentId, status: 'present' },
      }),
      this.prisma.attendance.count({ where: { userId: studentId } }),
      this.prisma.taskSubmission.count({
        where: { studentId, status: 'approved' },
      }),
      this.prisma.quizAttempt.findMany({
        where: { studentId, answersSnapshot: { not: '{}' } },
        orderBy: { completedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          percentage: true,
          passed: true,
          completedAt: true,
          quiz: { select: { title: true } },
        },
      }),
      this.prisma.studentAchievement.count({ where: { userId: studentId } }),
    ]);

    const quizAvg = attempts.length
      ? attempts.reduce((sum, a) => sum + Number(a.percentage), 0) /
        attempts.length
      : 0;

    return {
      overview: {
        totalXp: student?.totalXp ?? 0,
        totalPoints: student?.totalPoints ?? 0,
        currentStreak: student?.currentStreak ?? 0,
        longestStreak: student?.longestStreak ?? 0,
        level:
          student?.currentLevel?.titleAr || student?.currentLevel?.title || '',
      },
      attendance: {
        present: presentCount,
        absent: totalAttendance - presentCount,
        rate: rate(presentCount, totalAttendance),
      },
      learning: {
        tasksCompleted,
        quizAvgScore: Math.round(quizAvg),
        achievementsCount,
      },
      recentQuizzes: attempts.map((a) => ({
        ...a,
        percentage: Number(a.percentage),
      })),
    };
  }
}
