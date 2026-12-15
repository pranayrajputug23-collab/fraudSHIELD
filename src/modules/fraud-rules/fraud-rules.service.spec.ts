import { ConflictException, NotFoundException } from '@nestjs/common';
import { FraudRuleType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RiskEngineService } from '../risk-engine/risk-engine.service';
import { FraudRulesService } from './fraud-rules.service';

describe('FraudRulesService', () => {
  const rows: any[] = [];
  const tx = { id: 'tx-1', userId: 'user-1', deviceId: null, amount: 150, transactionType: 'PAYMENT', createdAt: new Date(), device: null };
  const prisma: any = {
    fraudRule: {
      findMany: jest.fn(async ({ where, skip = 0, take = 20 }: any) => rows.filter((row) => where.isActive === undefined || row.isActive === where.isActive).slice(skip, skip + take)),
      findUnique: jest.fn(async ({ where }: any) => rows.find((row) => row.id === where.id) ?? null),
      count: jest.fn(async ({ where }: any) => rows.filter((row) => where.isActive === undefined || row.isActive === where.isActive).length),
      create: jest.fn(async ({ data }: any) => { if (rows.some((row) => row.name === data.name)) throw { code: 'P2002' }; const row = { id: `rule-${rows.length + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() }; rows.push(row); return row; }),
      update: jest.fn(async ({ where, data }: any) => { const row = rows.find((candidate) => candidate.id === where.id); if (!row) throw { code: 'P2025' }; Object.assign(row, data, { updatedAt: new Date() }); return row; }),
    },
    riskAssessment: { findUnique: jest.fn(async () => null), create: jest.fn(async ({ data }: any) => data) },
    transaction: { findUnique: jest.fn(async () => tx), count: jest.fn(async () => 0), update: jest.fn() },
    device: { count: jest.fn(async () => 0) },
    $transaction: jest.fn(async (queries: Promise<any>[]) => Promise.all(queries)),
  };
  let service: FraudRulesService;
  beforeEach(() => { rows.length = 0; jest.clearAllMocks(); service = new FraudRulesService(prisma as PrismaService); });

  const createDto = { name: 'HIGH_TRANSACTION_AMOUNT', ruleType: FraudRuleType.AMOUNT_THRESHOLD, threshold: 100, scoreWeight: 30 };

  it('creates, lists, reads, updates and changes enabled status', async () => {
    const created = await service.create(createDto);
    expect(created).toMatchObject({ name: createDto.name, ruleType: createDto.ruleType, scoreWeight: createDto.scoreWeight, isActive: true });
    expect(created.threshold.toString()).toBe('100');
    expect((await service.list({ isActive: true, page: 1, limit: 10 })).meta.total).toBe(1);
    await expect(service.getById(created.id)).resolves.toMatchObject({ name: createDto.name });
    await expect(service.update(created.id, { threshold: 200, scoreWeight: 45 })).resolves.toMatchObject({ threshold: expect.anything(), scoreWeight: 45 });
    await expect(service.updateStatus(created.id, false)).resolves.toMatchObject({ isActive: false });
    expect((await service.list({ isActive: true, page: 1, limit: 10 })).meta.total).toBe(0);
  });

  it('maps unique and missing-record Prisma errors to safe HTTP exceptions', async () => {
    await service.create(createDto);
    await expect(service.create(createDto)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.getById('missing')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.update('missing', { threshold: 10 })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.updateStatus('missing', false)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('uses newly administered thresholds, weights and active status on the next risk evaluation', async () => {
    const riskEngine = new RiskEngineService(prisma as PrismaService, { createForAssessment: jest.fn() } as any);
    const saved = await service.create(createDto);
    const first = await riskEngine.evaluateTransaction('tx-first');
    expect(first).toMatchObject({ riskScore: 30, triggeredRules: [expect.objectContaining({ name: 'HIGH_TRANSACTION_AMOUNT', contribution: 30 })] });

    await service.update(saved.id, { threshold: 200, scoreWeight: 80 });
    const belowThreshold = await riskEngine.evaluateTransaction('tx-second');
    expect(belowThreshold).toMatchObject({ riskScore: 0, triggeredRules: [] });

    await service.update(saved.id, { threshold: 100, scoreWeight: 80 });
    const updatedWeight = await riskEngine.evaluateTransaction('tx-third');
    expect(updatedWeight).toMatchObject({ riskScore: 80, triggeredRules: [expect.objectContaining({ name: 'HIGH_TRANSACTION_AMOUNT', contribution: 80 })] });
    await service.updateStatus(saved.id, false);
    const disabled = await riskEngine.evaluateTransaction('tx-fourth');
    expect(disabled).toMatchObject({ riskScore: 0, triggeredRules: [] });
  });
});
