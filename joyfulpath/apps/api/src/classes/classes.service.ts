import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@joyfulpath/database';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { AuthUser } from '../common/auth-user';
import {
  CreateClassDto,
  ListClassesQueryDto,
  UpdateClassDto,
} from './dto/class.dto';

const MEMBER_USER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  displayName: true,
  username: true,
  phone: true,
} satisfies Prisma.UserSelect;

/** Academic year label such as "2026-2027" (the year starts in September). */
function currentAcademicYear(now = new Date()): string {
  const start = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${start + 1}`;
}

@Injectable()
export class ClassesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(dto: CreateClassDto, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const cls = await tx.class.create({
        data: {
          name: dto.name,
          description: dto.description,
          gradeLevel: dto.gradeLevel,
          academicYear: dto.academicYear || currentAcademicYear(),
          maxStudents: dto.maxStudents,
          createdBy: user.userId,
        },
      });
      // An instructor who creates a class is assigned to it.
      if (user.role === 'instructor') {
        await tx.classMember.create({
          data: { classId: cls.id, userId: user.userId, role: 'instructor' },
        });
      }
      return cls;
    });
  }

  private shape<
    T extends {
      members: { role: string; isActive: boolean; user: unknown }[];
    },
  >(cls: T) {
    const active = cls.members.filter((m) => m.isActive);
    return {
      ...cls,
      members: active,
      instructors: active
        .filter((m) => m.role === 'instructor')
        .map((m) => m.user),
      studentCount: active.filter((m) => m.role === 'student').length,
      // Kept for existing screens that read _count.members.
      _count: { members: active.filter((m) => m.role === 'student').length },
    };
  }

  async findAll(query: ListClassesQueryDto, user: AuthUser) {
    const ids = await this.access.readableClassIds(user);
    const classes = await this.prisma.class.findMany({
      where: {
        deletedAt: null,
        ...(ids === 'all' ? {} : { id: { in: ids } }),
        ...(query.search
          ? { name: { contains: query.search, mode: 'insensitive' } }
          : {}),
      },
      include: {
        members: {
          where: { user: { deletedAt: null } },
          include: { user: { select: MEMBER_USER_SELECT } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return classes.map((c) => this.shape(c));
  }

  async findOne(id: string, user: AuthUser) {
    const cls = await this.prisma.class.findFirst({
      where: { id, deletedAt: null },
      include: {
        members: {
          where: { user: { deletedAt: null } },
          include: { user: { select: MEMBER_USER_SELECT } },
        },
      },
    });
    if (!cls) throw new NotFoundException('Class not found');
    await this.access.assertCanReadClass(user, id);
    return this.shape(cls);
  }

  async update(id: string, dto: UpdateClassDto, user: AuthUser) {
    await this.access.assertCanManageClass(user, id);
    return this.prisma.class.update({ where: { id }, data: dto });
  }

  /**
   * Soft delete: lessons, attendance, tasks, quizzes and progress of the class
   * are all kept. Only admin / priest may archive a class (controller-level).
   */
  async remove(id: string, user: AuthUser) {
    await this.access.assertCanManageClass(user, id);
    await this.prisma.class.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { id, deleted: true };
  }

  private async setMember(
    classId: string,
    userId: string,
    role: 'student' | 'instructor',
  ) {
    const target = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { role: true },
    });
    if (!target) throw new NotFoundException('User not found');
    if (target.role !== role) {
      throw new BadRequestException(`This account is not a ${role}`);
    }

    if (role === 'student') {
      const cls = await this.prisma.class.findUniqueOrThrow({
        where: { id: classId },
        select: { maxStudents: true },
      });
      const count = await this.prisma.classMember.count({
        where: {
          classId,
          role: 'student',
          isActive: true,
          userId: { not: userId },
        },
      });
      if (count >= cls.maxStudents) {
        throw new BadRequestException('This class is full');
      }
    }

    return this.prisma.classMember.upsert({
      where: { classId_userId: { classId, userId } },
      update: { isActive: true, role },
      create: { classId, userId, role },
    });
  }

  /** Membership is deactivated, not deleted, so the history stays intact. */
  private async unsetMember(classId: string, userId: string, role: string) {
    const result = await this.prisma.classMember.updateMany({
      where: { classId, userId, role },
      data: { isActive: false },
    });
    if (result.count === 0) throw new NotFoundException('Member not found');
    return { classId, userId, removed: true };
  }

  async addStudent(classId: string, studentId: string, user: AuthUser) {
    await this.access.assertCanManageClass(user, classId);
    return this.setMember(classId, studentId, 'student');
  }

  async removeStudent(classId: string, studentId: string, user: AuthUser) {
    await this.access.assertCanManageClass(user, classId);
    return this.unsetMember(classId, studentId, 'student');
  }

  // Assigning instructors is a supervisor decision (controller: admin, priest).
  async assignInstructor(
    classId: string,
    instructorId: string,
    user: AuthUser,
  ) {
    await this.access.assertCanManageClass(user, classId);
    return this.setMember(classId, instructorId, 'instructor');
  }

  async unassignInstructor(
    classId: string,
    instructorId: string,
    user: AuthUser,
  ) {
    await this.access.assertCanManageClass(user, classId);
    return this.unsetMember(classId, instructorId, 'instructor');
  }
}
