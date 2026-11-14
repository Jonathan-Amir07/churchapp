import {
  BadRequestException,
  Controller,
  Get,
  Param,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { GamificationService } from './gamification.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AccessService } from '../common/access.service';
import { CurrentUser } from '../common/auth-user';
import type { AuthUser } from '../common/auth-user';

const LEADERBOARD_TYPES = ['xp', 'points', 'streak'] as const;
type LeaderboardType = (typeof LEADERBOARD_TYPES)[number];

@Controller('gamification')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GamificationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gamificationService: GamificationService,
    private readonly access: AccessService,
  ) {}

  /** The caller's own XP, points, level, streak, achievements and activity. */
  @Get('me')
  getMySummary(@CurrentUser() user: AuthUser) {
    return this.gamificationService.getSummary(user.userId);
  }

  /** Leaderboard of the caller's class (first class for a student). */
  @Get('leaderboard/mine')
  async getMyLeaderboard(@CurrentUser() user: AuthUser) {
    const classIds = await this.access.readableClassIds(user);
    if (classIds === 'all' || classIds.length === 0) {
      const global = await this.gamificationService.getLeaderboard('xp');
      return {
        className: null,
        entries: global.map((e) => ({ ...e, isMe: e.id === user.userId })),
      };
    }
    const cls = await this.prisma.class.findUnique({
      where: { id: classIds[0] },
      select: { name: true },
    });
    const entries = await this.gamificationService.getClassLeaderboard(
      classIds[0],
    );
    return {
      className: cls?.name ?? null,
      entries: entries.map((e) => ({ ...e, isMe: e.id === user.userId })),
    };
  }

  @Get('leaderboard/global/:type')
  getGlobalLeaderboard(@Param('type') type: string) {
    if (!LEADERBOARD_TYPES.includes(type as LeaderboardType)) {
      throw new BadRequestException('Unknown leaderboard type');
    }
    return this.gamificationService.getLeaderboard(type as LeaderboardType);
  }

  @Get('leaderboard/class/:classId')
  async getClassLeaderboard(
    @Param('classId') classId: string,
    @CurrentUser() user: AuthUser,
  ) {
    await this.access.assertCanReadClass(user, classId);
    return this.gamificationService.getClassLeaderboard(classId);
  }
}
