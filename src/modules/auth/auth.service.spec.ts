import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  const prisma = { user: { create: jest.fn(), findUnique: jest.fn() } };
  const jwt = { signAsync: jest.fn().mockResolvedValue('signed-token') };
  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({ providers: [AuthService, { provide: PrismaService, useValue: prisma }, { provide: JwtService, useValue: jwt }] }).compile();
    service = module.get(AuthService);
  });

  it('normalizes email, forces USER role, and omits passwordHash', async () => {
    prisma.user.create.mockImplementation(({ data }) => Promise.resolve({ id: 'id', ...data, createdAt: new Date(), updatedAt: new Date() }));
    const result = await service.register({ fullName: 'Test User', email: ' TEST@Example.com ', password: 'long-password' });
    expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({ email: 'test@example.com', role: 'USER' });
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('maps Prisma unique conflicts to 409', async () => {
    prisma.user.create.mockRejectedValue({ code: 'P2002' });
    await expect(service.register({ fullName: 'Test', email: 'test@example.com', password: 'long-password' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns token and safe user on valid login', async () => {
    const bcrypt = await import('bcrypt');
    const hash = await bcrypt.hash('long-password', 4);
    prisma.user.findUnique.mockResolvedValue({ id: 'id', fullName: 'Test', email: 'test@example.com', role: 'USER', passwordHash: hash, createdAt: new Date(), updatedAt: new Date() });
    const result = await service.login({ email: 'TEST@example.com', password: 'long-password' });
    expect(result.accessToken).toBe('signed-token');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('uses generic unauthorized error for invalid credentials', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login({ email: 'none@example.com', password: 'wrong' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
