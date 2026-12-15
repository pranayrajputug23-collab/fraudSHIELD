import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const safeUser = (user: { id: string; fullName: string; email: string; role: UserRole; createdAt: Date; updatedAt: Date }) => ({ id: user.id, fullName: user.fullName, email: user.email, role: user.role, createdAt: user.createdAt, updatedAt: user.updatedAt });

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      const user = await this.prisma.user.create({ data: { fullName: dto.fullName.trim(), email, passwordHash, role: UserRole.USER } });
      return safeUser(user);
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('An account with this email already exists');
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() } });
    const valid = user ? await bcrypt.compare(dto.password, user.passwordHash) : await bcrypt.compare(dto.password, '$2b$12$C6UzMDM.H6dfI/f/IKcEe.6J7lBdGsf6z3YKSv5Vw9L8gEJk5wWfK');
    if (!user || !valid) throw new UnauthorizedException('Invalid email or password');
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return { accessToken, tokenType: 'Bearer', user: safeUser(user) };
  }

  private isUniqueViolation(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
