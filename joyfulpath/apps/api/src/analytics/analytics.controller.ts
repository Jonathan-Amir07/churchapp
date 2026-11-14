import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../common/auth-user';
import type { AuthUser } from '../common/auth-user';

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Roles('admin', 'priest', 'instructor')
  @Get('class/:classId/overview')
  getClassOverview(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
  ) {
    return this.analyticsService.getClassOverview(classId, user);
  }

  @Roles('admin', 'priest')
  @Get('dashboard')
  getGlobalDashboard() {
    return this.analyticsService.getGlobalDashboard();
  }

  @Roles('admin', 'priest')
  @Get('supervision')
  getSupervisionOverview() {
    return this.analyticsService.getSupervisionOverview();
  }

  @Get('student/:studentId')
  getStudentAnalytics(
    @CurrentUser() user: AuthUser,
    @Param('studentId') studentId: string,
  ) {
    return this.analyticsService.getStudentAnalytics(studentId, user);
  }
}
