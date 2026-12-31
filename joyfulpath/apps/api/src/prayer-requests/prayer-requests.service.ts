import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@joyfulpath/database';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreatePrayerRequestDto,
  UpdatePrayerRequestDto,
} from './dto/prayer-request.dto';
import { AccessService } from '../common/access.service';
import { isSupervisor } from '../common/auth-user';

@Injectable()
export class PrayerRequestsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
  ) {}

  /**
   * Which requests a user may see. Supervisors see all. Everyone else sees
   * public ones and their own; instructors also see private ones from students
   * in their classes.
   */
  private async visibleWhere(
    userId: string,
    role: string,
  ): Promise<Prisma.PrayerRequestWhereInput> {
    if (isSupervisor(role)) return {};
    const or: Prisma.PrayerRequestWhereInput[] = [
      { studentId: userId },
      { isPrivate: false },
    ];
    if (role === 'instructor') {
      const classIds = await this.access.instructorClassIds(userId);
      or.push({
        student: {
          classMembers: {
            some: {
              classId: { in: classIds },
              role: 'student',
              isActive: true,
            },
          },
        },
      });
    }
    return { OR: or };
  }

  async create(dto: CreatePrayerRequestDto, userId: string) {
    return this.prisma.prayerRequest.create({
      data: {
        studentId: userId,
        type: dto.type,
        title: dto.title,
        body: dto.body,
        isPrivate: dto.isPrivate || false,
      },
    });
  }

  async update(
    id: string,
    dto: UpdatePrayerRequestDto,
    userId: string,
    role: string,
  ) {
    // Hidden requests answer "not found", so they cannot be probed or changed.
    const request = await this.prisma.prayerRequest.findFirst({
      where: { AND: [{ id }, await this.visibleWhere(userId, role)] },
    });
    if (!request) throw new NotFoundException('Prayer request not found');

    if (
      (role === 'student' || role === 'parent') &&
      request.studentId !== userId
    ) {
      throw new ForbiddenException(
        'You can only update your own prayer requests',
      );
    }

    if (dto.response && (role === 'priest' || role === 'instructor')) {
      await this.prisma.prayerResponse.create({
        data: {
          prayerRequestId: id,
          responderId: userId,
          message: dto.response,
        },
      });
    }

    return this.prisma.prayerRequest.update({
      where: { id },
      data: {
        isAddressed:
          dto.isAddressed !== undefined ? dto.isAddressed : request.isAddressed,
      },
    });
  }

  async findAll(userId: string, role: string) {
    const staff = role !== 'student' && role !== 'parent';
    return this.prisma.prayerRequest.findMany({
      where: await this.visibleWhere(userId, role),
      orderBy: { createdAt: 'desc' },
      include: {
        // Students and parents are not told who asked.
        ...(staff
          ? {
              student: {
                select: { id: true, firstName: true, lastName: true },
              },
            }
          : {}),
        responses: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            message: true,
            createdAt: true,
            responder: { select: { displayName: true } },
          },
        },
      },
    });
  }
}
