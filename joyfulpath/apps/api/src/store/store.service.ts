import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { isSupervisor } from '../common/auth-user';

/** Rejected (refunded) requests do not count towards the limit. */
const MAX_REDEMPTIONS_PER_MONTH = 2;

@Injectable()
export class StoreService {
  constructor(private prisma: PrismaService) {}

  async getRewards() {
    const rewards = await this.prisma.reward.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: { costPoints: 'asc' }, // Order by costPoints now, costXp was removed or old
    });

    return rewards.map((r) => {
      let meta: any = {};
      try {
        if (r.metadata) meta = JSON.parse(r.metadata);
      } catch {
        // ignore malformed metadata
      }

      return {
        ...r,
        pointsCost: r.costPoints,
        stock: r.inventoryCount,
        titleAr: meta.titleAr,
        descriptionAr: meta.descriptionAr,
        icon: meta.icon,
      };
    });
  }

  async redeemReward(rewardId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const reward = await tx.reward.findUnique({
        where: { id: rewardId },
      });
      if (!reward || !reward.isActive) {
        throw new NotFoundException('Reward not available');
      }

      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');

      if (user.totalPoints < reward.costPoints) {
        throw new BadRequestException('Not enough Points');
      }

      if (reward.inventoryCount !== null && reward.inventoryCount <= 0) {
        throw new BadRequestException('Out of stock');
      }

      // Deduct points only while the balance still covers the cost, so two
      // simultaneous requests can never overdraw the account.
      const paid = await tx.user.updateMany({
        where: { id: userId, totalPoints: { gte: reward.costPoints } },
        data: { totalPoints: { decrement: reward.costPoints } },
      });
      if (paid.count === 0) {
        throw new BadRequestException('Not enough Points');
      }

      // Checked after the balance update, which locks the student's row, so
      // simultaneous requests are counted one at a time. A throw rolls back.
      const now = new Date();
      const thisMonth = await tx.rewardRedemption.count({
        where: {
          userId,
          status: { not: 'rejected' },
          requestedAt: { gte: new Date(now.getFullYear(), now.getMonth(), 1) },
        },
      });
      if (thisMonth >= MAX_REDEMPTIONS_PER_MONTH) {
        throw new BadRequestException(
          `You can request ${MAX_REDEMPTIONS_PER_MONTH} rewards per month`,
        );
      }

      // Log point spending
      await tx.pointsTransaction.create({
        data: {
          userId,
          amount: -reward.costPoints,
          type: 'spent',
          source: 'store',
          sourceId: reward.id,
          description: `Purchased reward: ${reward.title}`,
        },
      });

      if (reward.inventoryCount !== null) {
        const reserved = await tx.reward.updateMany({
          where: { id: rewardId, inventoryCount: { gt: 0 } },
          data: { inventoryCount: { decrement: 1 } },
        });
        if (reserved.count === 0) {
          throw new BadRequestException('Out of stock');
        }
      }

      // Create redemption
      return tx.rewardRedemption.create({
        data: {
          rewardId,
          userId: userId,
          status: 'pending', // pending fulfillment
        },
      });
    });
  }

  /** The caller's own reward requests, newest first. */
  async getMyRedemptions(userId: string) {
    const redemptions = await this.prisma.rewardRedemption.findMany({
      where: { userId },
      orderBy: { requestedAt: 'desc' },
      include: {
        reward: { select: { title: true, costPoints: true, metadata: true } },
      },
    });
    return redemptions.map((r) => {
      let meta: any = {};
      try {
        meta = JSON.parse(r.reward.metadata || '{}');
      } catch {
        meta = {};
      }
      return {
        id: r.id,
        rewardId: r.rewardId,
        status: r.status,
        createdAt: r.requestedAt.toISOString(),
        reviewedAt: r.reviewedAt,
        itemTitle: r.reward.title,
        itemTitleAr: meta.titleAr,
        icon: meta.icon,
        pointsCost: r.reward.costPoints,
      };
    });
  }

  async fulfillRedemption(redemptionId: string, userId: string, role: string) {
    if (role !== 'instructor' && !isSupervisor(role)) {
      throw new ForbiddenException('Only instructors can fulfill rewards');
    }

    const redemption = await this.prisma.rewardRedemption.findUnique({
      where: { id: redemptionId },
    });
    if (!redemption) throw new NotFoundException('Redemption not found');
    if (redemption.status !== 'pending') {
      throw new BadRequestException('Request is no longer pending');
    }

    if (role === 'instructor') {
      await this.verifyInstructorStudentAccess(redemption.userId, userId);
    }

    return this.prisma.rewardRedemption.update({
      where: { id: redemptionId },
      data: {
        status: 'fulfilled',
        reviewedAt: new Date(),
        reviewedBy: userId,
      },
    });
  }

  async getPendingRedemptions(role: string, userId: string) {
    if (role !== 'instructor' && !isSupervisor(role)) {
      throw new ForbiddenException(
        'Only instructors can view pending redemptions',
      );
    }

    const where: any = { status: 'pending' };

    if (role === 'instructor') {
      const classes = await this.prisma.class.findMany({
        where: {
          OR: [
            { createdBy: userId },
            { members: { some: { userId, role: 'instructor' } } },
          ],
        },
      });
      const classIds = classes.map((c) => c.id);
      where.user = { classMembers: { some: { classId: { in: classIds } } } };
    }

    const redemptions = await this.prisma.rewardRedemption.findMany({
      where,
      include: {
        user: { select: { firstName: true, lastName: true } },
        reward: {
          select: { title: true, type: true, costPoints: true, metadata: true },
        },
      },
    });

    return redemptions.map((r) => {
      let meta: any = {};
      try {
        if (r.reward.metadata) meta = JSON.parse(r.reward.metadata);
      } catch {
        // ignore malformed metadata
      }

      return {
        id: r.id,
        rewardId: r.rewardId,
        userId: r.userId,
        status: r.status,
        createdAt: r.requestedAt.toISOString(),
        studentName: `${r.user.firstName} ${r.user.lastName}`,
        itemTitle: r.reward.title,
        itemTitleAr: meta.titleAr,
        pointsCost: r.reward.costPoints,
      };
    });
  }

  async exportRedemptions(role: string, userId: string) {
    if (role !== 'instructor' && !isSupervisor(role)) {
      throw new ForbiddenException('Only instructors can export redemptions');
    }

    const where: any = { status: 'pending' };

    if (role === 'instructor') {
      const classes = await this.prisma.class.findMany({
        where: {
          OR: [
            { createdBy: userId },
            { members: { some: { userId, role: 'instructor' } } },
          ],
        },
      });
      const classIds = classes.map((c) => c.id);
      where.user = { classMembers: { some: { classId: { in: classIds } } } };
    }

    const redemptions = await this.prisma.rewardRedemption.findMany({
      where,
      include: {
        user: { select: { firstName: true, lastName: true } },
        reward: { select: { title: true, type: true } },
      },
    });

    let csv = 'id,rewardId,userId,studentName,rewardTitle,status,requestedAt\n';
    for (const r of redemptions) {
      csv += `${r.id},${r.rewardId},${r.userId},"${r.user.firstName} ${r.user.lastName}","${r.reward.title}",${r.status},${r.requestedAt.toISOString()}\n`;
    }
    return csv;
  }

  private async verifyInstructorStudentAccess(
    studentId: string,
    instructorId: string,
  ) {
    const classes = await this.prisma.class.findMany({
      where: {
        OR: [
          { createdBy: instructorId },
          { members: { some: { userId: instructorId, role: 'instructor' } } },
        ],
      },
    });
    const classIds = classes.map((c) => c.id);
    const isMember = await this.prisma.classMember.findFirst({
      where: { userId: studentId, classId: { in: classIds } },
    });
    if (!isMember) {
      throw new ForbiddenException('Not authorized to manage this student');
    }
  }

  async createReward(data: any, userId: string, role: string) {
    if (role !== 'instructor' && !isSupervisor(role)) {
      throw new ForbiddenException('Only instructors can create rewards');
    }

    const meta = {
      titleAr: data.titleAr,
      descriptionAr: data.descriptionAr,
      icon: data.icon,
    };

    return this.prisma.reward.create({
      data: {
        title: data.title,
        description: data.description,
        type: data.type || 'physical',
        imageUrl: data.imageUrl,
        costXp: 0,
        costPoints: data.costPoints || data.pointsCost || 0,
        inventoryCount:
          data.inventoryCount !== undefined ? data.inventoryCount : data.stock,
        metadata: JSON.stringify(meta),
      },
    });
  }

  async updateReward(
    rewardId: string,
    data: any,
    userId: string,
    role: string,
  ) {
    if (role !== 'instructor' && !isSupervisor(role)) {
      throw new ForbiddenException('Only instructors can update rewards');
    }

    const meta = {
      titleAr: data.titleAr,
      descriptionAr: data.descriptionAr,
      icon: data.icon,
    };

    const updateData: any = {
      title: data.title,
      description: data.description,
      type: data.type,
      imageUrl: data.imageUrl,
      costXp: 0,
      costPoints: data.costPoints || data.pointsCost || 0,
      inventoryCount:
        data.inventoryCount !== undefined ? data.inventoryCount : data.stock,
      metadata: JSON.stringify(meta),
    };

    return this.prisma.reward.update({
      where: { id: rewardId },
      data: updateData,
    });
  }

  async deactivateReward(rewardId: string, userId: string, role: string) {
    if (role !== 'instructor' && !isSupervisor(role)) {
      throw new ForbiddenException('Only instructors can delete rewards');
    }
    // Soft delete / deactivate
    return this.prisma.reward.update({
      where: { id: rewardId },
      data: { isActive: false, deletedAt: new Date() },
    });
  }

  async rejectRedemption(redemptionId: string, userId: string, role: string) {
    if (role !== 'instructor' && !isSupervisor(role)) {
      throw new ForbiddenException('Only instructors can reject rewards');
    }

    // Must use a transaction to avoid double refunding
    return this.prisma.$transaction(async (tx) => {
      const redemption = await tx.rewardRedemption.findUnique({
        where: { id: redemptionId },
        include: { reward: true },
      });

      if (!redemption) throw new NotFoundException('Redemption not found');
      if (redemption.status !== 'pending') {
        throw new BadRequestException('Request is no longer pending');
      }

      if (role === 'instructor') {
        const classes = await tx.class.findMany({
          where: {
            OR: [
              { createdBy: userId },
              { members: { some: { userId, role: 'instructor' } } },
            ],
          },
        });
        const classIds = classes.map((c) => c.id);
        const isMember = await tx.classMember.findFirst({
          where: { userId: redemption.userId, classId: { in: classIds } },
        });
        if (!isMember) {
          throw new ForbiddenException('Not authorized to manage this student');
        }
      }

      // Mark as rejected only if it is still pending: this is what guarantees
      // a single refund even if two reviewers click at the same time.
      const changed = await tx.rewardRedemption.updateMany({
        where: { id: redemptionId, status: 'pending' },
        data: {
          status: 'rejected',
          reviewedAt: new Date(),
          reviewedBy: userId,
        },
      });
      if (changed.count === 0) {
        throw new BadRequestException('Request is no longer pending');
      }
      const updated = await tx.rewardRedemption.findUniqueOrThrow({
        where: { id: redemptionId },
      });

      // Refund Points
      await tx.user.update({
        where: { id: redemption.userId },
        data: { totalPoints: { increment: redemption.reward.costPoints } },
      });

      // Log point refund
      await tx.pointsTransaction.create({
        data: {
          userId: redemption.userId,
          amount: redemption.reward.costPoints,
          type: 'refunded',
          source: 'store',
          sourceId: redemption.reward.id,
          description: `Refunded reward: ${redemption.reward.title}`,
        },
      });

      // Restore inventory
      if (redemption.reward.inventoryCount !== null) {
        await tx.reward.update({
          where: { id: redemption.reward.id },
          data: { inventoryCount: { increment: 1 } },
        });
      }

      return updated;
    });
  }
}
