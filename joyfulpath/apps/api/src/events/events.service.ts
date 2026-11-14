import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/auth-user';
import { CreateEventDto, UpdateEventDto } from './dto/create-event.dto';

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateEventDto) {
    return this.prisma.event.create({
      data: { ...dto, date: new Date(dto.date) },
    });
  }

  /** Upcoming events (from the start of today), with the caller's RSVP state. */
  async findAll(user: AuthUser) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const events = await this.prisma.event.findMany({
      where: {
        date: { gte: startOfToday },
        ...(user.role === 'student' || user.role === 'parent'
          ? { isPublic: true }
          : {}),
      },
      orderBy: { date: 'asc' },
      include: {
        rsvps: { where: { userId: user.userId }, select: { id: true } },
      },
    });

    return events.map(({ rsvps, ...event }) => ({
      ...event,
      hasRsvp: rsvps.length > 0,
      isFull: event.currentRsvp >= event.maxCapacity,
    }));
  }

  async update(id: string, dto: UpdateEventDto) {
    return this.prisma.event.update({
      where: { id },
      data: { ...dto, ...(dto.date ? { date: new Date(dto.date) } : {}) },
    });
  }

  async remove(id: string) {
    await this.prisma.event.delete({ where: { id } });
    return { id, deleted: true };
  }

  /** One RSVP per user per event, enforced by a unique index. */
  async rsvp(eventId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) throw new NotFoundException('Event not found');

      const existing = await tx.eventRsvp.findUnique({
        where: { eventId_userId: { eventId, userId } },
      });
      if (existing) return { eventId, hasRsvp: true };

      // Conditional update: the seat is only taken while one is still free,
      // so two simultaneous requests cannot overbook the event.
      const taken = await tx.event.updateMany({
        where: { id: eventId, currentRsvp: { lt: event.maxCapacity } },
        data: { currentRsvp: { increment: 1 } },
      });
      if (taken.count === 0) {
        throw new BadRequestException('Event is at maximum capacity');
      }

      await tx.eventRsvp.create({ data: { eventId, userId } });
      return { eventId, hasRsvp: true };
    });
  }

  async cancelRsvp(eventId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const removed = await tx.eventRsvp.deleteMany({
        where: { eventId, userId },
      });
      if (removed.count > 0) {
        await tx.event.updateMany({
          where: { id: eventId, currentRsvp: { gt: 0 } },
          data: { currentRsvp: { decrement: 1 } },
        });
      }
      return { eventId, hasRsvp: false };
    });
  }
}
