import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@joyfulpath/database';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { AuthUser, isSupervisor } from '../common/auth-user';
import { PUBLIC_USER_SELECT } from '../common/user-select';
import {
  BCRYPT_ROUNDS,
  generateTemporaryPassword,
} from '../common/password.util';
import {
  CreateUserDto,
  ListUsersQueryDto,
  UpdateProfileDto,
  UpdateUserDto,
} from './dto/create-user.dto';

const contains = (value: string) => ({
  contains: value,
  mode: 'insensitive' as const,
});

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  /** Admin / priest create a staff, parent or student account. */
  async create(dto: CreateUserDto, currentUser: AuthUser) {
    // Only an admin may create another admin or a priest.
    if (
      ['admin', 'priest'].includes(dto.role) &&
      currentUser.role !== 'admin'
    ) {
      throw new ForbiddenException('Only an admin can create this role');
    }

    const existing = await this.prisma.user.findFirst({
      where: { username: { equals: dto.username, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Username already exists');

    const temporaryPassword = dto.password ? null : generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(
      dto.password ?? temporaryPassword!,
      BCRYPT_ROUNDS,
    );

    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        firstName: dto.firstName,
        lastName: dto.lastName,
        displayName: dto.displayName || `${dto.firstName} ${dto.lastName}`,
        email: dto.email || null,
        phone: dto.phone,
        role: dto.role,
        passwordHash,
        accountStatus: 'active',
        isActive: true,
        forcePasswordChange: true,
        isProfileComplete: dto.role !== 'student',
      },
      select: PUBLIC_USER_SELECT,
    });

    // The temporary password is returned exactly once and never stored.
    return { ...user, temporaryPassword };
  }

  async findAll(currentUser: AuthUser, query: ListUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const and: Prisma.UserWhereInput[] = [{ deletedAt: null }];

    const nameSearch = query.search || query.name;
    if (nameSearch) {
      and.push({
        OR: [
          { firstName: contains(nameSearch) },
          { lastName: contains(nameSearch) },
          { displayName: contains(nameSearch) },
          ...(query.search ? [{ username: contains(nameSearch) }] : []),
        ],
      });
    }
    if (query.username) and.push({ username: contains(query.username) });
    if (query.phone) and.push({ phone: contains(query.phone) });
    if (query.school) and.push({ school: contains(query.school) });
    if (query.address) and.push({ address: contains(query.address) });
    if (query.role) and.push({ role: query.role });

    // Role-based visibility: only supervisors see every account.
    if (!isSupervisor(currentUser.role)) {
      and.push({
        OR: [
          { id: currentUser.userId },
          await this.access.visibleStudentsWhere(currentUser),
        ],
      });
    }

    const where: Prisma.UserWhereInput = { AND: and };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: PUBLIC_USER_SELECT,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: {
          [query.sortBy ?? 'createdAt']:
            query.sortDesc === 'false' ? 'asc' : 'desc',
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async findMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** A user may read themselves; otherwise the target must be a visible student. */
  private async assertCanRead(currentUser: AuthUser, id: string) {
    if (isSupervisor(currentUser.role) || currentUser.userId === id) return;
    await this.access.assertCanAccessStudent(currentUser, id);
  }

  async findOne(id: string, currentUser: AuthUser) {
    await this.assertCanRead(currentUser, id);
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: PUBLIC_USER_SELECT,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async getSiblings(id: string, currentUser: AuthUser) {
    await this.assertCanRead(currentUser, id);
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { familyId: true },
    });
    if (!user?.familyId) return [];
    return this.prisma.user.findMany({
      where: {
        familyId: user.familyId,
        id: { not: id },
        role: 'student',
        deletedAt: null,
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  private profileData(dto: UpdateProfileDto): Prisma.UserUpdateInput {
    const { dateOfBirth, email, ...rest } = dto;
    return {
      ...rest,
      ...(email !== undefined ? { email: email || null } : {}),
      ...(dateOfBirth !== undefined
        ? { dateOfBirth: new Date(dateOfBirth) }
        : {}),
    };
  }

  /** Any user updating their own profile. Privileged fields cannot be set here. */
  async updateOwnProfile(
    userId: string,
    dto: UpdateProfileDto,
    markComplete = false,
  ) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...this.profileData(dto),
        ...(markComplete ? { isProfileComplete: true } : {}),
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  /** Admin / priest editing any account, including role and status. */
  async adminUpdate(id: string, dto: UpdateUserDto, currentUser: AuthUser) {
    const target = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, role: true },
    });
    if (!target) throw new NotFoundException('User not found');

    const { username, role, isActive, ...profile } = dto;
    const touchesPrivileged =
      ['admin', 'priest'].includes(target.role) ||
      (role !== undefined && ['admin', 'priest'].includes(role));
    if (touchesPrivileged && currentUser.role !== 'admin') {
      throw new ForbiddenException(
        'Only an admin can change admin or priest accounts',
      );
    }
    if (
      id === currentUser.userId &&
      (role !== undefined || isActive === false)
    ) {
      throw new ForbiddenException(
        'You cannot change your own role or deactivate yourself',
      );
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        ...this.profileData(profile),
        ...(username !== undefined ? { username } : {}),
        ...(role !== undefined ? { role } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  async adminResetPassword(
    id: string,
    currentUser: AuthUser,
    password?: string,
  ) {
    const target = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, role: true, username: true },
    });
    if (!target) throw new NotFoundException('User not found');
    if (
      ['admin', 'priest'].includes(target.role) &&
      currentUser.role !== 'admin'
    ) {
      throw new ForbiddenException(
        'Only an admin can reset this account password',
      );
    }

    const temporaryPassword = password ? null : generateTemporaryPassword();
    await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash: await bcrypt.hash(
          password ?? temporaryPassword!,
          BCRYPT_ROUNDS,
        ),
        forcePasswordChange: true,
      },
    });
    return { id, username: target.username, temporaryPassword };
  }

  /** Soft delete: the account is archived and its history is preserved. */
  async remove(id: string, currentUser: AuthUser) {
    if (id === currentUser.userId) {
      throw new ForbiddenException('You cannot delete your own account');
    }
    const target = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, role: true },
    });
    if (!target) throw new NotFoundException('User not found');
    if (
      ['admin', 'priest'].includes(target.role) &&
      currentUser.role !== 'admin'
    ) {
      throw new ForbiddenException('Only an admin can delete this account');
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        isActive: false,
        accountStatus: 'archived',
        deletedAt: new Date(),
      },
      select: PUBLIC_USER_SELECT,
    });
  }
}
