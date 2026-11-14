import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../common/auth-user';
import type { AuthUser } from '../common/auth-user';
import {
  AdminResetPasswordDto,
  CreateUserDto,
  ListUsersQueryDto,
  ToggleStatusDto,
  UpdateProfileDto,
  UpdateUserDto,
} from './dto/create-user.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Roles('admin', 'priest')
  @Post()
  create(@Body() dto: CreateUserDto, @CurrentUser() user: AuthUser) {
    return this.usersService.create(dto, user);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListUsersQueryDto) {
    return this.usersService.findAll(user, query);
  }

  @Get('me')
  findMe(@CurrentUser() user: AuthUser) {
    return this.usersService.findMe(user.userId);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateOwnProfile(user.userId, dto);
  }

  @Patch('complete-profile')
  completeProfile(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateOwnProfile(user.userId, dto, true);
  }

  @Get(':id/siblings')
  getSiblings(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.usersService.getSiblings(id, user);
  }

  @Roles('admin', 'priest')
  @Post(':id/reset-password')
  resetPassword(
    @Param('id') id: string,
    @Body() dto: AdminResetPasswordDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.adminResetPassword(id, user, dto.password);
  }

  @Roles('admin', 'priest')
  @Patch(':id/toggle-status')
  toggleStatus(
    @Param('id') id: string,
    @Body() dto: ToggleStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.adminUpdate(id, { isActive: dto.isActive }, user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.usersService.findOne(id, user);
  }

  @Roles('admin', 'priest')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.adminUpdate(id, dto, user);
  }

  @Roles('admin', 'priest')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.usersService.remove(id, user);
  }
}
