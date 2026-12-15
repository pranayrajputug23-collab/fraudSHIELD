import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AlertSeverity, FraudAlertStatus, UserRole } from '@prisma/client';
import request = require('supertest');
import { AuthModule } from '../src/modules/auth/auth.module';
import { FraudAlertsModule } from '../src/modules/fraud-alerts/fraud-alerts.module';
import { PrismaModule } from '../src/modules/prisma/prisma.module';
import { PrismaService } from '../src/modules/prisma/prisma.service';

describe('Fraud alerts HTTP e2e', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const alerts: any[] = [];
  const audits: any[] = [];
  const users = new Map<string, { id: string; role: UserRole }>();
  const alertSelect = ['id', 'transactionId', 'userId', 'severity', 'description', 'status', 'createdAt', 'updatedAt'];
  const selectAlert = (alert: any, select?: Record<string, any>) => {
    if (!select) return alert;
    const result: any = {};
    for (const [field, requested] of Object.entries(select)) {
      if (!requested) continue;
      if (field === 'transaction' && requested && typeof requested === 'object') result.transaction = { id: alert.transactionId, amount: '250.00', currency: 'INR', transactionType: 'PAYMENT', status: 'FLAGGED', createdAt: alert.createdAt, riskAssessment: { riskScore: 60, riskLevel: 'HIGH', decision: 'REVIEW', triggeredRules: [], createdAt: alert.createdAt } };
      else result[field] = alert[field];
    }
    return result;
  };
  const prismaMock: any = {
    user: { findUnique: jest.fn(async ({ where }: any) => users.get(where.id) ?? null) },
    fraudAlert: {
      findMany: jest.fn(async ({ where, skip, take, select }: any) => alerts.filter((alert) => (!where.status || alert.status === where.status) && (!where.severity || alert.severity === where.severity)).sort((a, b) => b.createdAt - a.createdAt).slice(skip, skip + take).map((alert) => selectAlert(alert, select))),
      findUnique: jest.fn(async ({ where, select }: any) => { const alert = alerts.find((item) => item.id === where.id); return alert ? selectAlert(alert, select) : null; }),
      findFirst: jest.fn(async ({ where, select }: any) => { const alert = alerts.find((item) => item.transactionId === where.transactionId); return alert ? selectAlert(alert, select) : null; }),
      count: jest.fn(async ({ where }: any) => alerts.filter((alert) => (!where.status || alert.status === where.status) && (!where.severity || alert.severity === where.severity)).length),
      create: jest.fn(async ({ data, select }: any) => { const alert = { id: `00000000-0000-4000-8000-${String(alerts.length + 1).padStart(12, '0')}`, createdAt: new Date(), updatedAt: new Date(), internalField: 'private', passwordHash: 'never-return', ...data, status: FraudAlertStatus.OPEN }; alerts.push(alert); return selectAlert(alert, select); }),
      update: jest.fn(async ({ where, data, select }: any) => { const alert = alerts.find((item) => item.id === where.id); if (!alert) throw { code: 'P2025' }; Object.assign(alert, data, { updatedAt: new Date() }); return selectAlert(alert, select); }),
    },
    auditLog: {
      create: jest.fn(async ({ data, select }: any) => { const log = { id: `audit-${audits.length + 1}`, createdAt: new Date(), ...data }; audits.push(log); if (select) return Object.fromEntries(Object.keys(select).filter((key) => select[key]).map((key) => [key, log[key]])); return log; }),
      findMany: jest.fn(async ({ where, select }: any) => audits.filter((log) => log.entityType === where.entityType && log.entityId === where.entityId).map((log) => Object.fromEntries(Object.keys(select).filter((key) => select[key]).map((key) => [key, log[key]])))),
    },
    $transaction: jest.fn(async (operation: any) => typeof operation === 'function' ? operation(prismaMock) : Promise.all(operation)),
  };
  async function token(role: UserRole) {
    const id = `actor-${role}`;
    users.set(id, { id, role });
    return jwt.signAsync({ sub: id, role });
  }
  const seedAlert = () => {
    const alert = { id: '00000000-0000-4000-8000-000000000042', transactionId: '00000000-0000-4000-8000-000000000099', userId: 'user-1', severity: AlertSeverity.HIGH, description: 'High risk transaction (score 60).', status: FraudAlertStatus.OPEN, createdAt: new Date('2026-12-15T10:00:00Z'), updatedAt: new Date('2026-12-15T10:00:00Z'), internalField: 'private', passwordHash: 'never-return' };
    alerts.push(alert);
    return alert;
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'fraud-alerts-test-secret-long-enough-123';
    const module = await Test.createTestingModule({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), PrismaModule, AuthModule, FraudAlertsModule] }).overrideProvider(PrismaService).useValue(prismaMock).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
    jwt = module.get(JwtService);
  });
  beforeEach(() => { alerts.length = 0; audits.length = 0; users.clear(); jest.clearAllMocks(); });
  afterAll(async () => app?.close());

  it.each([UserRole.ADMIN, UserRole.ANALYST])('%s can list, retrieve, inspect history, and manage alert status safely', async (role) => {
    const alert = seedAlert();
    audits.push({ id: 'audit-seed', userId: 'actor', action: 'FRAUD_ALERT_CREATED', entityType: 'FraudAlert', entityId: alert.id, metadata: { riskScore: 60 }, createdAt: alert.createdAt });
    const auth = await token(role);
    const list = await request(app.getHttpServer()).get('/api/fraud-alerts?status=OPEN&severity=HIGH&page=1&limit=10').set('Authorization', `Bearer ${auth}`).expect(200);
    expect(list.body).toMatchObject({ meta: { total: 1 }, data: [{ id: alert.id, severity: AlertSeverity.HIGH }] });
    const detail = await request(app.getHttpServer()).get(`/api/fraud-alerts/${alert.id}`).set('Authorization', `Bearer ${auth}`).expect(200);
    expect(detail.body.transaction).toMatchObject({ id: alert.transactionId, riskAssessment: { riskScore: 60 } });
    expect(detail.body).not.toHaveProperty('passwordHash');
    expect(detail.body).not.toHaveProperty('internalField');
    const history = await request(app.getHttpServer()).get(`/api/fraud-alerts/${alert.id}/history`).set('Authorization', `Bearer ${auth}`).expect(200);
    expect(history.body).toHaveLength(1);
    const changed = await request(app.getHttpServer()).patch(`/api/fraud-alerts/${alert.id}/status`).set('Authorization', `Bearer ${auth}`).send({ status: FraudAlertStatus.INVESTIGATING }).expect(200);
    expect(changed.body.status).toBe(FraudAlertStatus.INVESTIGATING);
    expect(audits.at(-1)).toMatchObject({ userId: `actor-${role}`, action: 'FRAUD_ALERT_STATUS_CHANGED', metadata: { previousStatus: FraudAlertStatus.OPEN, newStatus: FraudAlertStatus.INVESTIGATING } });
    await request(app.getHttpServer()).patch(`/api/fraud-alerts/${alert.id}/status`).set('Authorization', `Bearer ${auth}`).send({ status: FraudAlertStatus.RESOLVED }).expect(200);
    expect(audits.at(-1).action).toBe('FRAUD_ALERT_RESOLVED');
  });

  it('denies USER, missing JWT, and invalid JWT', async () => {
    const alert = seedAlert();
    await request(app.getHttpServer()).get('/api/fraud-alerts').expect(401);
    await request(app.getHttpServer()).get('/api/fraud-alerts').set('Authorization', 'Bearer invalid.token.value').expect(401);
    const auth = await token(UserRole.USER);
    await request(app.getHttpServer()).get('/api/fraud-alerts').set('Authorization', `Bearer ${auth}`).expect(403);
    await request(app.getHttpServer()).get(`/api/fraud-alerts/${alert.id}`).set('Authorization', `Bearer ${auth}`).expect(403);
    await request(app.getHttpServer()).patch(`/api/fraud-alerts/${alert.id}/status`).set('Authorization', `Bearer ${auth}`).send({ status: FraudAlertStatus.RESOLVED }).expect(403);
  });

  it('rejects unsupported status and filters and returns 404 for unknown alerts', async () => {
    const alert = seedAlert();
    const auth = await token(UserRole.ADMIN);
    await request(app.getHttpServer()).get('/api/fraud-alerts?status=FALSE_POSITIVE').set('Authorization', `Bearer ${auth}`).expect(400);
    await request(app.getHttpServer()).patch(`/api/fraud-alerts/${alert.id}/status`).set('Authorization', `Bearer ${auth}`).send({ status: 'FALSE_POSITIVE' }).expect(400);
    const missing = '00000000-0000-4000-8000-000000000123';
    await request(app.getHttpServer()).get(`/api/fraud-alerts/${missing}`).set('Authorization', `Bearer ${auth}`).expect(404);
    await request(app.getHttpServer()).get(`/api/fraud-alerts/${missing}/history`).set('Authorization', `Bearer ${auth}`).expect(404);
    await request(app.getHttpServer()).patch(`/api/fraud-alerts/${missing}/status`).set('Authorization', `Bearer ${auth}`).send({ status: FraudAlertStatus.RESOLVED }).expect(404);
  });
});
