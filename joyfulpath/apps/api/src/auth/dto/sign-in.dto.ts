import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { USER_ROLES } from '../../common/auth-user';

export class SignInDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(150)
  username: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  password: string;

  /**
   * Optional: the role the user picked on the login screen. The account's real
   * role always comes from the database; this is only checked for a match.
   */
  @IsOptional()
  @IsString()
  @IsIn(USER_ROLES)
  role?: string;
}
