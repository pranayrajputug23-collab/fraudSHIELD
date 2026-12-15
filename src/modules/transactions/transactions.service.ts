import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TransactionStatus, TransactionType, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ListTransactionsDto } from './dto/list-transactions.dto';
import { RiskEngineService } from '../risk-engine/risk-engine.service';

const transactionSelect = { id: true, userId: true, deviceId: true, amount: true, currency: true, transactionType: true, status: true, merchantName: true, createdAt: true, updatedAt: true } satisfies Prisma.TransactionSelect;

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService, private readonly riskEngine: RiskEngineService) {}

  async create(userId: string, dto: CreateTransactionDto, idempotencyKey?: string) {
    const payload = { userId, deviceId: dto.deviceId ?? null, amount: new Prisma.Decimal(dto.amount), currency: dto.currency ?? 'INR', transactionType: dto.transactionType, merchantName: dto.merchantName?.trim() || null };
    if (idempotencyKey) {
      const existing = await this.prisma.transaction.findUnique({ where: { idempotencyKey }, select: transactionSelect });
      if (existing) {
        this.assertSameRequest(existing, payload);
        return this.finishRiskProcessing(existing);
      }
    }
    try {
      const created = await this.prisma.transaction.create({ data: { ...payload, status: TransactionStatus.PENDING, idempotencyKey: idempotencyKey ?? null }, select: transactionSelect });
      return this.finishRiskProcessing(created);
    } catch (error) {
      if (idempotencyKey && this.isPrismaCode(error, 'P2002')) {
        const existing = await this.prisma.transaction.findUnique({ where: { idempotencyKey }, select: transactionSelect });
        if (existing) {
          this.assertSameRequest(existing, payload);
          return this.finishRiskProcessing(existing);
        }
      }
      if (this.isPrismaCode(error, 'P2003') || this.isPrismaCode(error, 'P2025')) throw new NotFoundException('Referenced transaction resource was not found');
      throw error;
    }
  }

  private async finishRiskProcessing(transaction: { id: string; [key: string]: any }) {
    const assessment = await this.riskEngine.evaluateTransaction(transaction.id);
    const updated = await this.riskEngine.applyDecision(transaction.id, assessment.decision);
    return { ...transaction, status: updated.status };
  }

  async list(user: { id: string; role: UserRole }, query: ListTransactionsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.TransactionWhereInput = {
      ...(user.role === UserRole.USER ? { userId: user.id } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.transactionType ? { transactionType: query.transactionType } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({ where, select: transactionSelect, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.transaction.count({ where }),
    ]);
    return { data: items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string, user: { id: string; role: UserRole }) {
    const transaction = await this.prisma.transaction.findFirst({ where: { id, ...(user.role === UserRole.USER ? { userId: user.id } : {}) }, select: transactionSelect });
    if (!transaction) throw new NotFoundException('Transaction not found');
    return transaction;
  }

  private assertSameRequest(existing: any, payload: any) {
    const same = existing.userId === payload.userId && existing.deviceId === payload.deviceId && new Prisma.Decimal(existing.amount).equals(payload.amount) && existing.currency === payload.currency && existing.transactionType === payload.transactionType && (existing.merchantName ?? null) === payload.merchantName;
    if (!same) throw new ConflictException('Idempotency-Key was already used for a different transaction');
    return existing;
  }

  private isPrismaCode(error: unknown, code: string): boolean { return typeof error === 'object' && error !== null && 'code' in error && error.code === code; }
}
