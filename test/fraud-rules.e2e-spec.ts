import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { FraudRuleType, UserRole } from '@prisma/client';
import request = require('supertest');
import { AuthModule } from '../src/modules/auth/auth.module';
import { FraudRulesModule } from '../src/modules/fraud-rules/fraud-rules.module';
import { PrismaModule } from '../src/modules/prisma/prisma.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';

describe('Fraud rules HTTP e2e', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const rules: any[] = [];
  const users = new Map<string, { id: string; role: UserRole }>();
  const ruleFields = ['id', 'name', 'ruleType', 'threshold', 'scoreWeight', 'isActive', 'description', 'createdAt', 'updatedAt'];
  const selected = (rule: any, select?: Record<string, boolean>) => {
    const fields = select ? Object.keys(select).filter((key) => select[key]) : ruleFields;
    return Object.fromEntries(fields.map((key) => [key, rule[key]]));
  };
  const prismaMock: any = {
    user: { findUnique: jest.fn(async ({ where }: any) => users.get(where.id) ?? null) },
    fraudRule: {
      findMany: jest.fn(async ({ where, skip, take, select }: any) => rules.filter((rule) => where.isActive === undefined || rule.isActive === where.isActive).sort((a, b) => a.name.localeCompare(b.name)).slice(skip, skip + take).map((rule) => selected(rule, select))),
      findUnique: jest.fn(async ({ where, select }: any) => { const rule = rules.find((candidate) => candidate.id === where.id || candidate.name === where.name); return rule ? selected(rule, select) : null; }),
      count: jest.fn(async ({ where }: any) => rules.filter((rule) => where.isActive === undefined || rule.isActive === where.isActive).length),
      create: jest.fn(async ({ data, select }: any) => { if (rules.some((rule) => rule.name === data.name)) throw { code: 'P2002' }; const id = `00000000-0000-4000-8000-${String(rules.length + 1).padStart(12, '0')}`; const rule = { id, createdAt: new Date(), updatedAt: new Date(), passwordHash: 'never-return-this', internalField: 'private', ...data }; rules.push(rule); return selected(rule, select); }),
      update: jest.fn(async ({ where, data, select }: any) => { const rule = rules.find((candidate) => candidate.id === where.id); if (!rule) throw { code: 'P2025' }; if (data.name && rules.some((candidate) => candidate.id !== rule.id && candidate.name === data.name)) throw { code: 'P2002' }; Object.assign(rule, data, { updatedAt: new Date() }); return selected(rule, select); }),
    },
    $transaction: jest.fn(async (queries: Promise<any>[]) => Promise.all(queries)),
  };
  const adminToken = async () => tokenFor(UserRole.ADMIN);
  const analystToken = async () => tokenFor(UserRole.ANALYST);
  const userToken = async () => tokenFor(UserRole.USER);
  async function tokenFor(role: UserRole) {
    const id = `user-${role}`;
    users.set(id, { id, role });
    return jwt.signAsync({ sub: id, role });
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'fraud-rules-test-secret-long-enough-123';
    const mod = await Test.createTestingModule({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), PrismaModule, AuthModule, FraudRulesModule] })
      .overrideProvider(PrismaService).useValue(prismaMock).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    jwt = mod.get(JwtService);
  });
  beforeEach(() => { rules.length = 0; users.clear(); jest.clearAllMocks(); });
  afterAll(async () => app?.close());

  const body = { name: 'HIGH_TRANSACTION_AMOUNT', ruleType: FraudRuleType.AMOUNT_THRESHOLD, threshold: 1000, scoreWeight: 40, description: 'Large transaction threshold', isActive: true };

  it('allows ADMIN to list, create, read, update, enable, and disable rules safely', async () => {
    const auth = await adminToken();
    const created = await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send(body).expect(201);
    expect(created.body).toMatchObject({ ...body, threshold: '1000' });
    expect(created.body).not.toHaveProperty('passwordHash');
    expect(created.body).not.toHaveProperty('internalField');
    const id = created.body.id;
    await request(app.getHttpServer()).get('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).expect(200).expect(({ body: result }) => expect(result.meta.total).toBe(1));
    await request(app.getHttpServer()).get(`/api/fraud-rules/${id}`).set('Authorization', `Bearer ${auth}`).expect(200).expect(({ body: result }) => expect(result.id).toBe(id));
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${id}`).set('Authorization', `Bearer ${auth}`).send({ threshold: 2000, scoreWeight: 55 }).expect(200).expect(({ body: result }) => expect(result).toMatchObject({ threshold: '2000', scoreWeight: 55 }));
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${id}/status`).set('Authorization', `Bearer ${auth}`).send({ isActive: false }).expect(200).expect(({ body: result }) => expect(result.isActive).toBe(false));
    await request(app.getHttpServer()).get('/api/fraud-rules?isActive=false&page=1&limit=10').set('Authorization', `Bearer ${auth}`).expect(200).expect(({ body: result }) => expect(result.data).toHaveLength(1));
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${id}/status`).set('Authorization', `Bearer ${auth}`).send({ isActive: true }).expect(200);
  });

  it('allows ANALYST to read rules and denies all modifications', async () => {
    const id = '00000000-0000-4000-8000-000000000010';
    rules.push({ id, ...body, createdAt: new Date(), updatedAt: new Date() });
    const auth = await analystToken();
    await request(app.getHttpServer()).get('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).expect(200);
    await request(app.getHttpServer()).get(`/api/fraud-rules/${id}`).set('Authorization', `Bearer ${auth}`).expect(200);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, name: 'TRANSACTION_VELOCITY' }).expect(403);
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${id}`).set('Authorization', `Bearer ${auth}`).send({ scoreWeight: 30 }).expect(403);
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${id}/status`).set('Authorization', `Bearer ${auth}`).send({ isActive: false }).expect(403);
  });

  it('denies USER access and rejects missing or invalid authentication', async () => {
    await request(app.getHttpServer()).get('/api/fraud-rules').expect(401);
    await request(app.getHttpServer()).get('/api/fraud-rules').set('Authorization', 'Bearer invalid.token.value').expect(401);
    const auth = await userToken();
    await request(app.getHttpServer()).get('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).expect(403);
    await request(app.getHttpServer()).get('/api/fraud-rules/00000000-0000-4000-8000-000000000001').set('Authorization', `Bearer ${auth}`).expect(403);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send(body).expect(403);
  });

  it('validates rule payloads, rejects unknown properties, and maps duplicate name to 409', async () => {
    const auth = await adminToken();
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, ruleType: 'NOT_A_RULE' }).expect(400);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, name: 'NOT_SUPPORTED' }).expect(400);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, threshold: 0 }).expect(400);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, scoreWeight: 101 }).expect(400);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, description: '  ' }).expect(400);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, isActive: 'false' }).expect(400);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send({ ...body, role: 'ADMIN' }).expect(400);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send(body).expect(201);
    await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send(body).expect(409);
  });

  it('returns 404 for unknown rule IDs and 400 for empty or invalid updates', async () => {
    const auth = await adminToken();
    const id = '00000000-0000-4000-8000-000000000001';
    await request(app.getHttpServer()).get(`/api/fraud-rules/${id}`).set('Authorization', `Bearer ${auth}`).expect(404);
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${id}`).set('Authorization', `Bearer ${auth}`).send({ scoreWeight: 20 }).expect(404);
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${id}/status`).set('Authorization', `Bearer ${auth}`).send({ isActive: false }).expect(404);
    const created = await request(app.getHttpServer()).post('/api/fraud-rules').set('Authorization', `Bearer ${auth}`).send(body).expect(201);
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${created.body.id}`).set('Authorization', `Bearer ${auth}`).send({}).expect(400);
    await request(app.getHttpServer()).patch(`/api/fraud-rules/${created.body.id}/status`).set('Authorization', `Bearer ${auth}`).send({ isActive: 'false' }).expect(400);
  });
});
