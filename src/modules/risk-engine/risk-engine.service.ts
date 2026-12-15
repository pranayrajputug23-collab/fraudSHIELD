import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RiskDecision, RiskLevel, TransactionStatus, TransactionType, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FraudAlertsService } from '../fraud-alerts/fraud-alerts.service';

export const RULE_WINDOWS = { TRANSACTION_VELOCITY_MS: 10 * 60_000, REPEATED_FAILED_TRANSACTIONS_MS: 15 * 60_000, REPEATED_GIFT_CARD_REDEMPTIONS_MS: 10 * 60_000 } as const;
export const RISK_BANDS = { LOW_MAX: 24, MEDIUM_MAX: 49, HIGH_MAX: 74 } as const;
export const SUPPORTED_RISK_RULE_NAMES = {
  HIGH_TRANSACTION_AMOUNT: 'HIGH_TRANSACTION_AMOUNT',
  TRANSACTION_VELOCITY: 'TRANSACTION_VELOCITY',
  MULTIPLE_ACCOUNTS_PER_DEVICE: 'MULTIPLE_ACCOUNTS_PER_DEVICE',
  REPEATED_FAILED_TRANSACTIONS: 'REPEATED_FAILED_TRANSACTIONS',
  REPEATED_GIFT_CARD_REDEMPTIONS: 'REPEATED_GIFT_CARD_REDEMPTIONS',
} as const;
type RuleRecord = { id: string; name: string; description: string | null; ruleType: string; threshold: Prisma.Decimal | number; scoreWeight: number; isActive: boolean };
type RiskInput = { id: string; userId: string; deviceId: string | null; amount: Prisma.Decimal | number; transactionType: TransactionType; createdAt: Date };
type Trigger = { type: string; name: string; contribution: number; explanation: string };

@Injectable()
export class RiskEngineService {
  constructor(private readonly prisma: PrismaService, private readonly fraudAlerts: FraudAlertsService) {}

  async evaluateTransaction(transactionId: string) {
    const tx = await this.prisma.transaction.findUnique({ where: { id: transactionId }, include: { device: true } });
    if (!tx) throw new NotFoundException('Transaction not found');
    let assessment = await this.prisma.riskAssessment.findUnique({ where: { transactionId } });
    if (!assessment) {
      const rules = await this.prisma.fraudRule.findMany({ where: { isActive: true } });
      const triggeredRules = await this.evaluateRules(tx, rules);
      const riskScore = this.calculateScore(triggeredRules);
      const riskLevel = this.getRiskLevel(riskScore);
      const decision = this.getDecision(riskScore);
      try {
        assessment = await this.prisma.riskAssessment.create({ data: { transactionId, riskScore, riskLevel, decision, triggeredRules: triggeredRules as unknown as Prisma.InputJsonValue } });
      } catch (error) {
        if (this.prismaCode(error) === 'P2002') {
          const winner = await this.prisma.riskAssessment.findUnique({ where: { transactionId } });
          if (winner) assessment = winner;
          else throw error;
        } else throw error;
      }
    }
    await this.fraudAlerts.createForAssessment(assessment, tx.userId);
    return assessment; // immutable first assessment and alert generation are idempotent on retries
  }

  async applyDecision(transactionId: string, decision: RiskDecision) {
    return this.prisma.transaction.update({ where: { id: transactionId }, data: { status: this.transactionStatus(decision) } });
  }

  async getAssessment(transactionId: string, user: { id: string; role: UserRole }) {
    const assessment = await this.prisma.riskAssessment.findFirst({ where: { transactionId, ...(user.role === UserRole.USER ? { transaction: { userId: user.id } } : {}) }, select: { transactionId: true, riskScore: true, riskLevel: true, decision: true, triggeredRules: true, createdAt: true } });
    if (!assessment) throw new NotFoundException('Risk assessment not found');
    return assessment;
  }

  async evaluateRules(tx: RiskInput & { device?: { deviceFingerprint: string } | null }, rules: RuleRecord[]): Promise<Trigger[]> {
    const out: Trigger[] = [];
    const now = tx.createdAt;
    for (const rule of rules) {
      const threshold = Number(rule.threshold);
      let triggered = false;
      let explanation = rule.description || rule.name;
      switch (rule.name) {
        case SUPPORTED_RISK_RULE_NAMES.HIGH_TRANSACTION_AMOUNT:
          triggered = Number(tx.amount) > threshold;
          explanation = `Transaction amount exceeds configured threshold (${threshold}).`;
          break;
        case SUPPORTED_RISK_RULE_NAMES.TRANSACTION_VELOCITY: {
          const count = await this.prisma.transaction.count({ where: { userId: tx.userId, createdAt: { gte: new Date(now.getTime() - RULE_WINDOWS.TRANSACTION_VELOCITY_MS), lte: now } } });
          triggered = count > threshold; explanation = `${count} transactions were observed in the configured velocity window.`; break;
        }
        case SUPPORTED_RISK_RULE_NAMES.MULTIPLE_ACCOUNTS_PER_DEVICE: {
          if (!tx.device?.deviceFingerprint) break;
          const count = await this.prisma.device.count({ where: { deviceFingerprint: tx.device.deviceFingerprint, userId: { not: tx.userId } } });
          triggered = count + 1 > threshold; explanation = `Device is associated with ${count + 1} accounts.`; break;
        }
        case SUPPORTED_RISK_RULE_NAMES.REPEATED_FAILED_TRANSACTIONS: {
          const count = await this.prisma.transaction.count({ where: { userId: tx.userId, status: { in: [TransactionStatus.DECLINED, TransactionStatus.FLAGGED] }, createdAt: { gte: new Date(now.getTime() - RULE_WINDOWS.REPEATED_FAILED_TRANSACTIONS_MS), lte: now } } });
          triggered = count > threshold; explanation = `${count} failed attempts were observed in the configured window.`; break;
        }
        case SUPPORTED_RISK_RULE_NAMES.REPEATED_GIFT_CARD_REDEMPTIONS: {
          const count = await this.prisma.transaction.count({ where: { userId: tx.userId, transactionType: TransactionType.GIFT_CARD_REDEMPTION, createdAt: { gte: new Date(now.getTime() - RULE_WINDOWS.REPEATED_GIFT_CARD_REDEMPTIONS_MS), lte: now } } });
          triggered = count > threshold; explanation = `${count} gift-card redemption attempts were observed in the configured window.`; break;
        }
      }
      if (triggered && !out.some((item) => item.name === rule.name)) out.push({ type: rule.ruleType, name: rule.name, contribution: Math.max(0, rule.scoreWeight), explanation });
    }
    return out;
  }

  calculateScore(triggers: Trigger[]): number { return Math.min(100, Math.max(0, triggers.reduce((sum, rule) => sum + Math.max(0, rule.contribution), 0))); }
  getRiskLevel(score: number): RiskLevel { if (score <= RISK_BANDS.LOW_MAX) return RiskLevel.LOW; if (score <= RISK_BANDS.MEDIUM_MAX) return RiskLevel.MEDIUM; if (score <= RISK_BANDS.HIGH_MAX) return RiskLevel.HIGH; return RiskLevel.CRITICAL; }
  getDecision(score: number): RiskDecision { if (score <= RISK_BANDS.LOW_MAX) return RiskDecision.APPROVE; if (score <= RISK_BANDS.HIGH_MAX) return RiskDecision.REVIEW; return RiskDecision.BLOCK; }
  transactionStatus(decision: RiskDecision): TransactionStatus { if (decision === RiskDecision.APPROVE) return TransactionStatus.APPROVED; if (decision === RiskDecision.REVIEW) return TransactionStatus.FLAGGED; return TransactionStatus.DECLINED; }
  private prismaCode(error: unknown): string | undefined { return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code : undefined; }
}
