import { Controller, Get, UseGuards } from '@nestjs/common';
import { InstructorsService } from './instructors.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../common/auth-user';
import type { AuthUser } from '../common/auth-user';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('instructors')
export class InstructorsController {
  constructor(private readonly instructorsService: InstructorsService) {}

  @Roles('admin', 'priest', 'instructor')
  @Get('dashboard')
  getDashboardStats(@CurrentUser() user: AuthUser) {
    return this.instructorsService.getDashboardStats(user);
  }
}
