import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { MIN_PASSWORD_LENGTH } from '../../common/password.util';

export const MAX_IMPORT_ROWS = 500;

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,50}$/;
const PHONE_PATTERN = /^[0-9+\-\s()]{6,20}$/;

/** One student, as entered in the "add student" form or one Excel row. */
export class StudentInputDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  studentName: string;

  @IsOptional()
  @IsString()
  @Matches(USERNAME_PATTERN, {
    message:
      'username must be 3-50 characters: English letters, digits, dot, dash or underscore',
  })
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(200)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  year?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsIn(['male', 'female'])
  gender?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'phone is not a valid phone number' })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  school?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  motherName?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, {
    message: 'motherPhone is not a valid phone number',
  })
  motherPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  fatherName?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, {
    message: 'fatherPhone is not a valid phone number',
  })
  fatherPhone?: string;
}

export class CreateStudentDto extends StudentInputDto {
  /** Required for instructors, who may only add students to their classes. */
  @IsOptional()
  @IsUUID()
  classId?: string;
}

export class UpdateStudentDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  year?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsIn(['male', 'female'])
  gender?: string;

  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'phone is not a valid phone number' })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  school?: string;
}

export class ImportExecuteDto {
  /**
   * Rows confirmed by the user after the preview. They are validated again on
   * the server: nothing sent by the browser is trusted.
   */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMPORT_ROWS)
  @ValidateNested({ each: true })
  @Type(() => StudentInputDto)
  rows: StudentInputDto[];

  @IsOptional()
  @IsUUID()
  classId?: string;
}

export class ListStudentsQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsUUID()
  classId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  take?: number;
}
