import { NotFoundException } from '@nestjs/common';
import { AlertSeverity, FraudAlertStatus, RiskDecision, RiskLevel } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FraudAlertsService } from './fraud-alerts.service';

describe('FraudAlertsService', () => {
  const alerts: any[] = [];
  const audits: any[] = [];
  const prisma: any = {
    fraudAlert: {
      findFirst: jest.fn(async ({ where }: any) => alerts.find((alert) => alert.transactionId === where.transactionId) ?? null),
      findUnique: jest.fn(async ({ where }: any) => alerts.find((alert) => alert.id === where.id) ?? null),
      findMany: jest.fn(async () => alerts),
      count: jest.fn(async () => alerts.length),
      create: jest.fn(async ({ data }: any) => { const alert = { id: `alert-${alerts.length + 1}`, status: FraudAlertStatus.OPEN, createdAt: new Date(), updatedAt: new Date(), ...data }; alerts.push(alert); return alert; }),
      update: jest.fn(async ({ where, data }: any) => { const alert = alerts.find((item) => item.id === where.id); if (!alert) throw { code: 'P2025' }; Object.assign(alert, data); return alert; }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: any) => { const audit = { id: `audit-${audits.length + 1}`, createdAt: new Date(), ...data }; audits.push(audit); return audit; }),
      findMany: jest.fn(async () => audits),
    },
    $transaction: jest.fn(async (operation: any) => typeof operation === 'function' ? operation(prisma) : Promise.all(operation)),
  };
  let service: FraudAlertsService;
  beforeEach(() => { alerts.length = 0; audits.length = 0; jest.clearAllMocks(); service = new FraudAlertsService(prisma as PrismaService); });

  const assessment = (overrides: Partial<any> = {}) => ({ transactionId: 'tx-1', riskScore: 60, riskLevel: RiskLevel.HIGH, decision: RiskDecision.REVIEW, triggeredRules: [{ name: 'HIGH_TRANSACTION_AMOUNT', explanation: 'Amount exceeded threshold.' }], ...overrides });

  it('creates REVIEW and BLOCK alerts with mapped severity and creation audit', async () => {
    const review = (await service.createForAssessment(assessment(), 'user-1'))!;
    expect(review).toMatchObject({ transactionId: 'tx-1', userId: 'user-1', severity: AlertSeverity.HIGH, status: FraudAlertStatus.OPEN });
    expect(review.description).toContain('risk score 60');
    expect(review.description).toContain('HIGH_TRANSACTION_AMOUNT');
    expect(audits[0]).toMatchObject({ userId: 'user-1', action: 'FRAUD_ALERT_CREATED', entityType: 'FraudAlert', entityId: review.id, metadata: { riskScore: 60, decision: RiskDecision.REVIEW, severity: AlertSeverity.HIGH } });

    const blocked = (await service.createForAssessment(assessment({ transactionId: 'tx-2', riskScore: 90, riskLevel: RiskLevel.CRITICAL, decision: RiskDecision.BLOCK }), 'user-1'))!;
    expect(blocked).toMatchObject({ transactionId: 'tx-2', severity: AlertSeverity.CRITICAL });
    const medium = (await service.createForAssessment(assessment({ transactionId: 'tx-3', riskScore: 30, riskLevel: RiskLevel.MEDIUM }), 'user-1'))!;
    expect(medium).toMatchObject({ transactionId: 'tx-3', severity: AlertSeverity.MEDIUM });
    expect(audits).toHaveLength(3);
  });

  it('does not create alerts for APPROVE, returns existing alerts, and coalesces concurrent creation', async () => {
    await expect(service.createForAssessment(assessment({ decision: RiskDecision.APPROVE }), 'user-1')).resolves.toBeNull();
    expect(prisma.fraudAlert.create).not.toHaveBeenCalled();
    const result = await Promise.all([service.createForAssessment(assessment(), 'user-1'), service.createForAssessment(assessment(), 'user-1')]);
    expect(result[0]).toEqual(result[1]);
    expect(prisma.fraudAlert.create).toHaveBeenCalledTimes(1);
    await expect(service.createForAssessment(assessment(), 'user-1')).resolves.toMatchObject({ transactionId: 'tx-1' });
    expect(prisma.fraudAlert.create).toHaveBeenCalledTimes(1);
  });

  it('records status changes and resolution with actor and history metadata', async () => {
    const created = (await service.createForAssessment(assessment(), 'user-1'))!;
    const updated = await service.updateStatus(created.id, FraudAlertStatus.INVESTIGATING, 'analyst-1');
    expect(updated.status).toBe(FraudAlertStatus.INVESTIGATING);
    expect(audits[1]).toMatchObject({ userId: 'analyst-1', action: 'FRAUD_ALERT_STATUS_CHANGED', entityId: created.id, metadata: { previousStatus: FraudAlertStatus.OPEN, newStatus: FraudAlertStatus.INVESTIGATING } });
    await service.updateStatus(created.id, FraudAlertStatus.RESOLVED, 'admin-1');
    expect(audits[2]).toMatchObject({ userId: 'admin-1', action: 'FRAUD_ALERT_RESOLVED', metadata: { previousStatus: FraudAlertStatus.INVESTIGATING, newStatus: FraudAlertStatus.RESOLVED } });
    await expect(service.history(created.id)).resolves.toHaveLength(3);
  });

  it('returns 404 for unknown alert details and history', async () => {
    await expect(service.getById('missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.history('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
