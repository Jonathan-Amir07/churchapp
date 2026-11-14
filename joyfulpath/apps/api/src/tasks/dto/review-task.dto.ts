import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class ReviewTaskDto {
  @IsIn(['approved', 'rejected'])
  status: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;

  /** Optional. Defaults to the task's reward and can never exceed it. */
  @IsOptional()
  @IsInt()
  @Min(0)
  xpAwarded?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  pointsAwarded?: number;
}
