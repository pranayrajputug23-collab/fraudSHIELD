export type Role = "USER" | "ADMIN" | "ANALYST";
export type TxStatus = "PENDING" | "APPROVED" | "DECLINED" | "FLAGGED";
export type TransactionType = "GIFT_CARD_PURCHASE" | "GIFT_CARD_REDEMPTION" | "PAYMENT";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type Decision = "APPROVE" | "REVIEW" | "BLOCK";
export type AlertStatus = "OPEN" | "INVESTIGATING" | "RESOLVED";
export type AlertSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type FraudRuleType = "AMOUNT_THRESHOLD" | "TRANSACTION_VELOCITY" | "DEVICE_RISK" | "GEOLOCATION" | "MERCHANT_RISK" | "CUSTOM";

export interface User { id: string; fullName: string; email: string; role: Role; createdAt?: string; updatedAt?: string }
export interface PageMeta { page: number; limit: number; total: number; totalPages: number }
export interface Page<T> { data: T[]; meta: PageMeta }
export interface Transaction { id: string; userId: string; deviceId: string | null; amount: string | number; currency: string; transactionType: TransactionType; status: TxStatus; merchantName: string | null; createdAt: string; updatedAt: string }
export interface TriggeredRule { type?: string; name: string; contribution?: number; explanation?: string }
export interface RiskAssessment { transactionId: string; riskScore: number; riskLevel: RiskLevel; decision: Decision; triggeredRules: TriggeredRule[]; createdAt: string }
export interface FraudAlert { id: string; transactionId: string; userId: string; severity: AlertSeverity; description: string; status: AlertStatus; createdAt: string; updatedAt: string; transaction?: { id: string; amount: string | number; currency: string; transactionType: TransactionType; status: TxStatus; createdAt: string; riskAssessment: RiskAssessment | null } }
export interface AuditEntry { id: string; userId: string | null; action: string; entityType: string; entityId: string; metadata: Record<string, unknown>; createdAt: string }
export interface FraudRule { id: string; name: string; ruleType: FraudRuleType; threshold: string | number; scoreWeight: number; isActive: boolean; description: string | null; createdAt: string; updatedAt: string }

export const TX_STATUSES: TxStatus[] = ["PENDING", "APPROVED", "DECLINED", "FLAGGED"];
export const TX_TYPES: TransactionType[] = ["GIFT_CARD_PURCHASE", "GIFT_CARD_REDEMPTION", "PAYMENT"];
export const RISK_LEVELS: RiskLevel[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const ALERT_STATUSES: AlertStatus[] = ["OPEN", "INVESTIGATING", "RESOLVED"];
export const ALERT_SEVERITIES: AlertSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const FRAUD_RULE_TYPES: FraudRuleType[] = ["AMOUNT_THRESHOLD", "TRANSACTION_VELOCITY", "DEVICE_RISK", "GEOLOCATION", "MERCHANT_RISK", "CUSTOM"];
export const RULE_NAMES = ["HIGH_TRANSACTION_AMOUNT", "TRANSACTION_VELOCITY", "MULTIPLE_ACCOUNTS_PER_DEVICE", "REPEATED_FAILED_TRANSACTIONS", "REPEATED_GIFT_CARD_REDEMPTIONS"] as const;
