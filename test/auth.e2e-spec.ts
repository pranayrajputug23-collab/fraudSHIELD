import { Controller, Get, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { UserRole } from '@prisma/client';
import { INestApplication } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import * as bcrypt from 'bcrypt';
import request = require('supertest');
import { AuthModule } from '../src/modules/auth/auth.module';
import { UsersModule } from '../src/modules/users/users.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';
import { PrismaModule } from '../src/modules/prisma/prisma.module';
import { JwtAuthGuard } from '../src/shared/auth/jwt-auth.guard';
import { Roles } from '../src/shared/auth/roles.decorator';
import { RolesGuard } from '../src/shared/auth/roles.guard';

@Controller('test/admin')
class AdminTestController {
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  getAdminOnly() { return { access: 'admin' }; }
}


describe('Authentication HTTP e2e', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const rows = new Map<string, any>();
  const prismaMock = {
    user: {
      create: jest.fn(async ({ data }: any) => {
        if ([...rows.values()].some((user) => user.email === data.email)) throw { code: 'P2002' };
        const user = { id: `id-${rows.size + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() };
        rows.set(user.id, user);
        return user;
      }),
      findUnique: jest.fn(async ({ where, select }: any) => {
        const user = [...rows.values()].find((candidate) => (where.email ? candidate.email === where.email : candidate.id === where.id));
        if (!user || !select) return user ?? null;
        return Object.fromEntries(Object.keys(select).filter((key) => select[key]).map((key) => [key, user[key]]));
      }),
    },
  };
  const publicUser = (user: any) => ({ id: user.id, fullName: user.fullName, email: user.email, role: user.role, createdAt: user.createdAt.toISOString(), updatedAt: user.updatedAt.toISOString() });

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-secret-which-is-long-enough-123';
    process.env.JWT_EXPIRES_IN = '15m';
    const module = await Test.createTestingModule({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), PrismaModule, AuthModule, UsersModule], controllers: [AdminTestController] })
      .overrideProvider(PrismaService).useValue(prismaMock).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new (await import('@nestjs/common')).ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    jwt = module.get(JwtService);
  });
  beforeEach(() => { rows.clear(); jest.clearAllMocks(); });
  afterAll(async () => { await app?.close(); });

  it('registers normalized USER account, hashes password, and returns 201 safely', async () => {
    const response = await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'A User', email: ' TEST@Example.com ', password: 'secret123' }).expect(201);
    expect(response.body).toMatchObject({ fullName: 'A User', email: 'test@example.com', role: 'USER' });
    expect(response.body).not.toHaveProperty('passwordHash');
    const persisted = [...rows.values()][0];
    expect(persisted.passwordHash).not.toBe('secret123');
    expect(await bcrypt.compare('secret123', persisted.passwordHash)).toBe(true);
  });
  it('rejects duplicate email with 409', async () => {
    const body = { fullName: 'A User', email: 'dup@example.com', password: 'secret123' };
    await request(app.getHttpServer()).post('/api/auth/register').send(body).expect(201);
    await request(app.getHttpServer()).post('/api/auth/register').send({ ...body, email: 'DUP@example.com' }).expect(409);
  });
  it.each(['ADMIN', 'ANALYST'])('rejects attempted %s role assignment', async (role) => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'A User', email: `${role}@example.com`, password: 'secret123', role }).expect(400);
  });
  it('logs in with valid credentials and returns signed JWT plus safe user', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'A User', email: 'login@example.com', password: 'secret123' }).expect(201);
    const response = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'LOGIN@example.com', password: 'secret123' }).expect(201);
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.tokenType).toBe('Bearer');
    expect(response.body.user.email).toBe('login@example.com');
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });
  it('returns 401 for wrong password and unknown email', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'A User', email: 'login@example.com', password: 'secret123' }).expect(201);
    await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'login@example.com', password: 'wrongpass' }).expect(401);
    await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'unknown@example.com', password: 'wrongpass' }).expect(401);
  });
  it('protects profile from missing, invalid, and expired JWTs', async () => {
    await request(app.getHttpServer()).get('/api/users/me').expect(401);
    await request(app.getHttpServer()).get('/api/users/me').set('Authorization', 'Bearer invalid.token.value').expect(401);
    const expired = await jwt.signAsync({ sub: 'nobody' }, { expiresIn: -1 });
    await request(app.getHttpServer()).get('/api/users/me').set('Authorization', `Bearer ${expired}`).expect(401);
  });
  it('returns authenticated safe profile for valid token', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ fullName: 'A User', email: 'profile@example.com', password: 'secret123' }).expect(201);
    const login = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'profile@example.com', password: 'secret123' }).expect(201);
    const response = await request(app.getHttpServer()).get('/api/users/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
    expect(response.body).toMatchObject({ email: 'profile@example.com', role: 'USER' });
    expect(response.body).not.toHaveProperty('passwordHash');
  });
  it('denies USER and allows ADMIN on the ADMIN-only role test route', async () => {
    for (const role of [UserRole.USER, UserRole.ADMIN]) {
      const user = { id: `role-${role}`, fullName: role, email: `${role}@example.com`, role, createdAt: new Date(), updatedAt: new Date() };
      rows.set(user.id, { ...user, passwordHash: await bcrypt.hash('secret123', 4) });
      const token = await jwt.signAsync({ sub: user.id, role });
      const response = await request(app.getHttpServer()).get('/api/test/admin').set('Authorization', `Bearer ${token}`);
      expect(response.status).toBe(role === UserRole.ADMIN ? 200 : 403);
      if (role === UserRole.ADMIN) expect(response.body).toEqual({ access: 'admin' });
    }
  });
});
