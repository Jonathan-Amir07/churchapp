import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export type UserRole = 'admin' | 'priest' | 'instructor' | 'parent' | 'student';

export const USER_ROLES: UserRole[] = [
  'admin',
  'priest',
  'instructor',
  'parent',
  'student',
];

/** The authenticated user attached to the request by JwtStrategy. */
export interface AuthUser {
  userId: string;
  username: string;
  role: UserRole;
}

/** Roles that supervise the whole Sunday School (no class scoping). */
export const SUPERVISOR_ROLES: UserRole[] = ['admin', 'priest'];

export const isSupervisor = (role: string): boolean =>
  SUPERVISOR_ROLES.includes(role as UserRole);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest().user,
);
