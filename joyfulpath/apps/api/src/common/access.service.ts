import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@joyfulpath/database';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, isSupervisor } from './auth-user';

/**
 * Single place for "who may see or change what".
 *
 *  - admin / priest : every class and every student.
 *  - instructor     : classes they created or are assigned to (ClassMember
 *                     with role "instructor"), and the students in them.
 *  - parent         : students that share their familyId.
 *  - student        : themselves.
 */
@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** Prisma filter matching the classes an instructor is responsible for. */
  instructorClassWhere(instructorId: string): Prisma.ClassWhereInput {
    return {
      deletedAt: null,
      OR: [
        { createdBy: instructorId },
        {
          members: {
            some: { userId: instructorId, role: 'instructor', isActive: true },
          },
        },
      ],
    };
  }

  async instructorClassIds(instructorId: string): Promise<string[]> {
    const classes = await this.prisma.class.findMany({
      where: this.instructorClassWhere(instructorId),
      select: { id: true },
    });
    return classes.map((c) => c.id);
  }

  /** IDs of the students in a parent's family. */
  async parentChildIds(parentId: string): Promise<string[]> {
    const parent = await this.prisma.user.findUnique({
      where: { id: parentId },
      select: { familyId: true },
    });
    if (!parent?.familyId) return [];
    const children = await this.prisma.user.findMany({
      where: { familyId: parent.familyId, role: 'student', deletedAt: null },
      select: { id: true },
    });
    return children.map((c) => c.id);
  }

  /** Classes the user may read. */
  async readableClassIds(user: AuthUser): Promise<string[] | 'all'> {
    if (isSupervisor(user.role)) return 'all';
    if (user.role === 'instructor') {
      return this.instructorClassIds(user.userId);
    }
    const memberIds =
      user.role === 'parent'
        ? await this.parentChildIds(user.userId)
        : [user.userId];
    const memberships = await this.prisma.classMember.findMany({
      where: {
        userId: { in: memberIds },
        isActive: true,
        class: { deletedAt: null },
      },
      select: { classId: true },
    });
    return [...new Set(memberships.map((m) => m.classId))];
  }

  async canReadClass(user: AuthUser, classId: string): Promise<boolean> {
    const ids = await this.readableClassIds(user);
    return ids === 'all' || ids.includes(classId);
  }

  async assertCanReadClass(user: AuthUser, classId: string): Promise<void> {
    if (!(await this.canReadClass(user, classId))) {
      throw new ForbiddenException('You do not have access to this class');
    }
  }

  /** Managing a class: supervisors, or the instructors responsible for it. */
  async canManageClass(user: AuthUser, classId: string): Promise<boolean> {
    if (isSupervisor(user.role)) return true;
    if (user.role !== 'instructor') return false;
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, ...this.instructorClassWhere(user.userId) },
      select: { id: true },
    });
    return !!cls;
  }

  async assertCanManageClass(user: AuthUser, classId: string): Promise<void> {
    const exists = await this.prisma.class.findFirst({
      where: { id: classId, deletedAt: null },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Class not found');
    if (!(await this.canManageClass(user, classId))) {
      throw new ForbiddenException(
        'You can only manage classes you are assigned to',
      );
    }
  }

  /** Prisma filter for the students the user is allowed to see. */
  async visibleStudentsWhere(user: AuthUser): Promise<Prisma.UserWhereInput> {
    const base: Prisma.UserWhereInput = { role: 'student', deletedAt: null };
    if (isSupervisor(user.role)) return base;
    if (user.role === 'instructor') {
      const classIds = await this.instructorClassIds(user.userId);
      return {
        ...base,
        classMembers: {
          some: { classId: { in: classIds }, role: 'student', isActive: true },
        },
      };
    }
    if (user.role === 'parent') {
      return { ...base, id: { in: await this.parentChildIds(user.userId) } };
    }
    return { ...base, id: user.userId };
  }

  async canAccessStudent(user: AuthUser, studentId: string): Promise<boolean> {
    const where = await this.visibleStudentsWhere(user);
    const student = await this.prisma.user.findFirst({
      where: { AND: [where, { id: studentId }] },
      select: { id: true },
    });
    return !!student;
  }

  async assertCanAccessStudent(
    user: AuthUser,
    studentId: string,
  ): Promise<void> {
    if (!(await this.canAccessStudent(user, studentId))) {
      // Same answer for "does not exist" and "not yours": no information leak.
      throw new NotFoundException('Student not found');
    }
  }
}
