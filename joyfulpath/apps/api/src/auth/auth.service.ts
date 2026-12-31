import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { BCRYPT_ROUNDS } from '../common/password.util';

const RESET_PURPOSE = 'password-reset';
// Compared against when the username does not exist, so response time does not
// reveal which usernames are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) {}

  async signIn(username: string, password: string, role?: string) {
    const identifier = username.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { username: { equals: identifier, mode: 'insensitive' } },
          { email: { equals: identifier, mode: 'insensitive' } },
        ],
      },
    });

    let passwordOk = false;
    if (user) {
      if (user.role === 'student' && user.pinHash) {
        passwordOk = await bcrypt.compare(password, user.pinHash);
      }
      if (!passwordOk) {
        passwordOk = await bcrypt.compare(password, user.passwordHash);
      }
    } else {
      await bcrypt.compare(password, DUMMY_HASH);
    }

    // One generic message for every failure: unknown user, wrong password,
    // wrong role or deactivated account.
    if (
      !user ||
      !passwordOk ||
      !user.isActive ||
      (role && user.role !== role)
    ) {
      await this.recordLogin(user?.id, false);
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.recordLogin(user.id, true);

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      role: user.role,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        displayName: user.displayName,
        forcePasswordChange: user.forcePasswordChange,
        isProfileComplete: user.isProfileComplete,
      },
    };
  }

  private async recordLogin(userId: string | undefined, success: boolean) {
    if (!userId) return;
    await this.prisma.loginHistory
      .create({ data: { userId, success } })
      .catch(() => undefined);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'The new password must be different from the current one',
      );
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS),
        forcePasswordChange: false,
      },
    });
    return { message: 'Password changed successfully' };
  }

  /** Always answers the same way, whether or not the account exists. */
  async forgotPassword(identifier: string) {
    const value = identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        isActive: true,
        OR: [
          { username: { equals: value, mode: 'insensitive' } },
          { email: { equals: value, mode: 'insensitive' } },
        ],
      },
    });

    if (user?.email) {
      // The hash fragment makes the token single-use: it stops verifying as
      // soon as the password changes.
      const token = await this.jwtService.signAsync(
        {
          sub: user.id,
          purpose: RESET_PURPOSE,
          v: user.passwordHash.slice(-10),
        },
        { expiresIn: '15m' },
      );
      await this.mailService.sendPasswordResetEmail(user.email, token);
    }

    return {
      message:
        'If the account exists and has an email address, a reset link has been sent.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    let payload: { sub: string; purpose: string; v: string };
    try {
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired reset link');
    }

    const user =
      payload.purpose === RESET_PURPOSE
        ? await this.prisma.user.findUnique({ where: { id: payload.sub } })
        : null;
    if (!user || user.deletedAt || user.passwordHash.slice(-10) !== payload.v) {
      throw new UnauthorizedException('Invalid or expired reset link');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(newPassword, BCRYPT_ROUNDS),
        forcePasswordChange: false,
      },
    });
    return { message: 'Password has been reset' };
  }
}
