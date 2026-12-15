import { ConflictException, NotFoundException } from '@nestjs/common';
import { UserRole, TransactionStatus, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from './transactions.service';
import { RiskEngineService } from '../risk-engine/risk-engine.service';

describe('TransactionsService', () => {
  const prisma: any = { transaction: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() }, $transaction: jest.fn() };
  let service: TransactionsService;
  const risk:any={evaluateTransaction:jest.fn().mockResolvedValue({decision:'APPROVE'}),applyDecision:jest.fn().mockResolvedValue({status:TransactionStatus.APPROVED})};
  beforeEach(() => { jest.clearAllMocks(); service = new TransactionsService(prisma as PrismaService, risk as RiskEngineService); });
  const dto = { amount: 12.34, currency: 'INR', transactionType: TransactionType.PAYMENT };
  const row = { id: 'tx', userId: 'u1', deviceId: null, amount: '12.34', currency: 'INR', transactionType: TransactionType.PAYMENT, merchantName: null };
  it('creates transaction, evaluates risk, and applies APPROVE status', async () => { prisma.transaction.create.mockResolvedValue(row); const result=await service.create('u1', dto); expect(prisma.transaction.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: 'u1', status: TransactionStatus.PENDING }) })); expect(risk.evaluateTransaction).toHaveBeenCalledWith('tx'); expect(result.status).toBe(TransactionStatus.APPROVED); });
  it.each([['REVIEW',TransactionStatus.FLAGGED],['BLOCK',TransactionStatus.DECLINED]] as const)('maps %s decision to %s',async(decision,status)=>{prisma.transaction.create.mockResolvedValue(row);risk.evaluateTransaction.mockResolvedValue({decision});risk.applyDecision.mockResolvedValue({status});expect((await service.create('u1',dto)).status).toBe(status)});
  it('propagates risk failure rather than returning an unassessed transaction',async()=>{prisma.transaction.create.mockResolvedValue(row);risk.evaluateTransaction.mockRejectedValue(new Error('risk unavailable'));await expect(service.create('u1',dto)).rejects.toThrow('risk unavailable')});
  it('returns matching idempotent transaction after ensuring risk and alert processing, and conflicts for changed payload', async () => { risk.evaluateTransaction.mockResolvedValue({decision:'APPROVE'}); risk.applyDecision.mockResolvedValue({status:TransactionStatus.APPROVED}); prisma.transaction.findUnique.mockResolvedValue(row); await expect(service.create('u1', dto, 'key')).resolves.toMatchObject(row); expect(risk.evaluateTransaction).toHaveBeenCalledWith('tx'); await expect(service.create('u2', dto, 'key')).rejects.toBeInstanceOf(ConflictException); });
  it('recovers a concurrent unique-key race by reading and returning the winner', async () => { risk.evaluateTransaction.mockResolvedValue({decision:'APPROVE'}); risk.applyDecision.mockResolvedValue({status:TransactionStatus.APPROVED}); prisma.transaction.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(row); prisma.transaction.create.mockRejectedValue({ code: 'P2002' }); await expect(service.create('u1', dto, 'raced-key')).resolves.toMatchObject(row); });
  it('returns conflict when concurrent P2002 winner used a different payload', async () => { prisma.transaction.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(row); prisma.transaction.create.mockRejectedValue({ code: 'P2002' }); await expect(service.create('u1', { ...dto, amount: 99 }, 'raced-key')).rejects.toBeInstanceOf(ConflictException); });
  it('scopes USER detail reads to owner', async () => { prisma.transaction.findFirst.mockResolvedValue(null); await expect(service.getById('tx', { id: 'u2', role: UserRole.USER })).rejects.toBeInstanceOf(NotFoundException); expect(prisma.transaction.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'tx', userId: 'u2' } })); });
  it('applies filters and pagination to history', async () => { prisma.$transaction.mockResolvedValue([[row], 1]); await service.list({ id: 'u1', role: UserRole.USER }, { page: 2, limit: 5, status: TransactionStatus.PENDING, transactionType: TransactionType.PAYMENT }); expect(prisma.$transaction).toHaveBeenCalled(); });
});
