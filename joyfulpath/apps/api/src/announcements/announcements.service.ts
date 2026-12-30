import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { AccessService } from '../common/access.service';
import type { AuthUser } from '../common/auth-user';

@Injectable()
export class AnnouncementsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
  ) {}

  async create(dto: CreateAnnouncementDto, user: AuthUser) {
    const { role, userId } = user;
    if (role !== 'admin' && role !== 'priest' && role !== 'instructor') {
      throw new ForbiddenException('You cannot create announcements');
    }

    if (role === 'instructor' && !dto.classId) {
      throw new ForbiddenException(
        'Instructors can only announce to their classes',
      );
    }

    if (dto.classId) {
      await this.access.assertCanManageClass(user, dto.classId);
    }

    // churchId is accepted by the DTO but the table has no such column.
    const { churchId: _churchId, ...data } = dto;
    const announcement = await this.prisma.announcement.create({
      data: {
        ...data,
        authorId: userId,
      },
    });

    // In a real system, you would push to a message queue here to notify users.
    // For now we just create the announcement.
    return announcement;
  }

  async findAll(classId?: string) {
    const whereClause: any = {};
    if (classId) {
      whereClause.OR = [{ classId }, { classId: null }];
    } else {
      whereClause.classId = null;
    }

    return this.prisma.announcement.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { firstName: true, lastName: true, role: true } },
      },
    });
  }
}
