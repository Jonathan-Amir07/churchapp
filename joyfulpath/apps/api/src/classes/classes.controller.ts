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
import { ClassesService } from './classes.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../common/auth-user';
import type { AuthUser } from '../common/auth-user';
import {
  CreateClassDto,
  ListClassesQueryDto,
  UpdateClassDto,
} from './dto/class.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('classes')
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Roles('admin', 'priest', 'instructor')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateClassDto) {
    return this.classesService.create(dto, user);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListClassesQueryDto) {
    return this.classesService.findAll(query, user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.classesService.findOne(id, user);
  }

  @Roles('admin', 'priest', 'instructor')
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateClassDto,
  ) {
    return this.classesService.update(id, dto, user);
  }

  @Roles('admin', 'priest')
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.classesService.remove(id, user);
  }

  @Roles('admin', 'priest', 'instructor')
  @Post(':id/students/:studentId')
  addStudent(
    @CurrentUser() user: AuthUser,
    @Param('id') classId: string,
    @Param('studentId') studentId: string,
  ) {
    return this.classesService.addStudent(classId, studentId, user);
  }

  @Roles('admin', 'priest', 'instructor')
  @Delete(':id/students/:studentId')
  removeStudent(
    @CurrentUser() user: AuthUser,
    @Param('id') classId: string,
    @Param('studentId') studentId: string,
  ) {
    return this.classesService.removeStudent(classId, studentId, user);
  }

  @Roles('admin', 'priest')
  @Post(':id/instructors/:instructorId')
  assignInstructor(
    @CurrentUser() user: AuthUser,
    @Param('id') classId: string,
    @Param('instructorId') instructorId: string,
  ) {
    return this.classesService.assignInstructor(classId, instructorId, user);
  }

  @Roles('admin', 'priest')
  @Delete(':id/instructors/:instructorId')
  unassignInstructor(
    @CurrentUser() user: AuthUser,
    @Param('id') classId: string,
    @Param('instructorId') instructorId: string,
  ) {
    return this.classesService.unassignInstructor(classId, instructorId, user);
  }
}
