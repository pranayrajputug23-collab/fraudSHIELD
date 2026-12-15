import { Injectable, NotFoundException } from '@nestjs/common';
import { AlertSeverity, FraudAlertStatus, Prisma, RiskDecision, RiskLevel } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListFraudAlertsDto } from './dto/list-fraud-alerts.dto';

const alertSelect = {
  id: true, transactionId: true, userId: true, severity: true, description: true, status: true, createdAt: true, updatedAt: true,
} satisfies Prisma.FraudAlertSelect;
const detailSelect = {
  ...alertSelect,
  transaction: { select: { id: true, amount: true, currency: true, transactionType: true, status: true, createdAt: true, riskAssessment: { select: { riskScore: true, riskLevel: true, decision: true, triggeredRules: true, createdAt: true } } } },
} satisfies Prisma.FraudAlertSelect;
const auditSelect = { id: true, userId: true, action: true, entityType: true, entityId: true, metadata: true, createdAt: true } satisfies Prisma.AuditLogSelect;
type AlertRecord = Prisma.FraudAlertGetPayload<{ select: typeof alertSelect }>;

type AssessmentForAlert = { transactionId: string; riskScore: number; riskLevel: RiskLevel; decision: RiskDecision; triggeredRules: unknown };

@Injectable()
export class FraudAlertsService {
  private readonly inFlightAlerts = new Map<string, Promise<AlertRecord>>();

  constructor(private readonly prisma: PrismaService) {}

  async createForAssessment(assessment: AssessmentForAlert, userId: string): Promise<AlertRecord | null> {
    if (assessment.decision === RiskDecision.APPROVE) return null;
    const pending = this.inFlightAlerts.get(assessment.transactionId);
    if (pending) return pending;
    const operation = this.createAlertOnce(assessment, userId).finally(() => this.inFlightAlerts.delete(assessment.transactionId));
    this.inFlightAlerts.set(assessment.transactionId, operation);
    return operation;
  }

  private async createAlertOnce(assessment: AssessmentForAlert, userId: string): Promise<AlertRecord> {
    const severity = this.severityFor(assessment.riskLevel);
    const description = this.describeAssessment(assessment);
    const alertData = { transactionId: assessment.transactionId, userId, severity, description };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (transaction) => {
          const existing = await transaction.fraudAlert.findFirst({ where: { transactionId: assessment.transactionId }, select: alertSelect });
          if (existing) return existing;
          const alert = await transaction.fraudAlert.create({ data: alertData, select: alertSelect });
          await transaction.auditLog.create({ data: { userId, action: 'FRAUD_ALERT_CREATED', entityType: 'FraudAlert', entityId: alert.id, metadata: { transactionId: assessment.transactionId, riskScore: assessment.riskScore, riskLevel: assessment.riskLevel, decision: assessment.decision, severity } as Prisma.InputJsonValue } });
          return alert;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (this.prismaCode(error) !== 'P2034' || attempt === 1) throw error;
      }
    }
    throw new Error('Unable to persist fraud alert');
  }

  async list(query: ListFraudAlertsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.FraudAlertWhereInput = { ...(query.status ? { status: query.status } : {}), ...(query.severity ? { severity: query.severity } : {}) };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.fraudAlert.findMany({ where, select: alertSelect, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.fraudAlert.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string) {
    const alert = await this.prisma.fraudAlert.findUnique({ where: { id }, select: detailSelect });
    if (!alert) throw new NotFoundException('Fraud alert not found');
    return alert;
  }

  async history(id: string) {
    const exists = await this.prisma.fraudAlert.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Fraud alert not found');
    return this.prisma.auditLog.findMany({ where: { entityType: 'FraudAlert', entityId: id }, select: auditSelect, orderBy: { createdAt: 'asc' } });
  }

  async updateStatus(id: string, status: FraudAlertStatus, actorUserId: string) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (transaction) => {
          const current = await transaction.fraudAlert.findUnique({ where: { id }, select: { id: true, status: true } });
          if (!current) throw new NotFoundException('Fraud alert not found');
          if (current.status === status) {
            const unchanged = await transaction.fraudAlert.findUnique({ where: { id }, select: detailSelect });
            if (!unchanged) throw new NotFoundException('Fraud alert not found');
            return unchanged;
          }
          const previousStatus = current.status;
          const updated = await transaction.fraudAlert.update({ where: { id }, data: { status }, select: detailSelect });
          const action = status === FraudAlertStatus.RESOLVED ? 'FRAUD_ALERT_RESOLVED' : 'FRAUD_ALERT_STATUS_CHANGED';
          await transaction.auditLog.create({ data: { userId: actorUserId, action, entityType: 'FraudAlert', entityId: id, metadata: { previousStatus, newStatus: status } as Prisma.InputJsonValue }, select: auditSelect });
          return updated;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error) {
        if (this.prismaCode(error) === 'P2025') throw new NotFoundException('Fraud alert not found');
        if (this.prismaCode(error) !== 'P2034' || attempt === 1) throw error;
      }
    }
    throw new Error('Unable to update fraud alert');
  }

  private severityFor(level: RiskLevel): AlertSeverity {
    if (level === RiskLevel.CRITICAL) return AlertSeverity.CRITICAL;
    if (level === RiskLevel.HIGH) return AlertSeverity.HIGH;
    if (level === RiskLevel.MEDIUM) return AlertSeverity.MEDIUM;
    return AlertSeverity.LOW;
  }

  private describeAssessment(assessment: AssessmentForAlert): string {
    const triggered = Array.isArray(assessment.triggeredRules) ? assessment.triggeredRules : [];
    const reasons = triggered.map((item) => {
      if (!item || typeof item !== 'object') return undefined;
      const rule = item as { name?: unknown; explanation?: unknown };
      return [typeof rule.name === 'string' ? rule.name : undefined, typeof rule.explanation === 'string' ? rule.explanation : undefined].filter(Boolean).join(': ');
    }).filter((item): item is string => !!item);
    return `Transaction received ${assessment.decision} with risk score ${assessment.riskScore} (${assessment.riskLevel}).${reasons.length ? ` Triggered rules: ${reasons.join('; ')}` : ''}`;
  }

  private prismaCode(error: unknown): string | undefined {
    return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code : undefined;
  }
}
