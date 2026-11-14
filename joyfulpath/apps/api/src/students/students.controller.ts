import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { StudentsService } from './students.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../common/auth-user';
import type { AuthUser } from '../common/auth-user';
import {
  CreateStudentDto,
  ImportExecuteDto,
  ListStudentsQueryDto,
  UpdateStudentDto,
} from './dto/student.dto';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Student management. Admin and priest see every student; an instructor only
 * the students of the classes they are assigned to (enforced in the service).
 */
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Roles('admin', 'priest', 'instructor')
  @Get()
  findAll(@CurrentUser() user: AuthUser, @Query() query: ListStudentsQueryDto) {
    return this.studentsService.findAllStudents(user, query);
  }

  @Roles('admin', 'priest', 'instructor')
  @Get('import/template')
  downloadTemplate(@Res() res: Response) {
    const file = this.studentsService.buildImportTemplate();
    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="students-import-template.xlsx"',
    );
    res.send(file);
  }

  @Roles('admin', 'priest', 'instructor')
  @Post('import/preview')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  importPreview(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('لم يتم رفع أي ملف.');
    if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
      throw new BadRequestException('يُسمح فقط بملفات Excel بصيغة .xlsx');
    }
    return this.studentsService.parseExcelFile(file.buffer);
  }

  @Roles('admin', 'priest', 'instructor')
  @Post('import/execute')
  importExecute(@Body() dto: ImportExecuteDto, @CurrentUser() user: AuthUser) {
    return this.studentsService.executeImport(dto.rows, user, dto.classId);
  }

  @Roles('admin', 'priest', 'instructor')
  @Post()
  create(@Body() dto: CreateStudentDto, @CurrentUser() user: AuthUser) {
    return this.studentsService.createStudent(dto, user);
  }

  // Parents and students reach this too: the service restricts a parent to
  // their own children and a student to themselves.
  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.studentsService.findStudentDetail(user, id);
  }

  @Roles('admin', 'priest', 'instructor')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.studentsService.updateStudent(id, dto, user);
  }

  @Roles('admin', 'priest', 'instructor')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.studentsService.removeStudent(id, user);
  }
}
