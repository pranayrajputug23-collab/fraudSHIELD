import { z } from "zod";

export const loginSchema = z.object({ email: z.email("Enter a valid email address"), password: z.string().min(1, "Password is required") });
export const registerSchema = z.object({ fullName: z.string().trim().min(2, "Enter your full name").max(200), email: z.email("Enter a valid email address"), password: z.string().min(8, "Use at least 8 characters").max(72) });
export const transactionSchema = z.object({ amount: z.coerce.number().finite().positive("Amount must be greater than zero").max(9999999999999999), currency: z.string().trim().length(3).regex(/^[A-Za-z]{3}$/).default("INR"), transactionType: z.enum(["GIFT_CARD_PURCHASE", "GIFT_CARD_REDEMPTION", "PAYMENT"]), merchantName: z.string().max(200).optional() });
export const fraudRuleSchema = z.object({ name: z.enum(["HIGH_TRANSACTION_AMOUNT", "TRANSACTION_VELOCITY", "MULTIPLE_ACCOUNTS_PER_DEVICE", "REPEATED_FAILED_TRANSACTIONS", "REPEATED_GIFT_CARD_REDEMPTIONS"]), ruleType: z.enum(["AMOUNT_THRESHOLD", "TRANSACTION_VELOCITY", "DEVICE_RISK", "GEOLOCATION", "MERCHANT_RISK", "CUSTOM"]), threshold: z.coerce.number().positive().max(99999999999999), scoreWeight: z.coerce.number().int().min(1).max(100), description: z.string().trim().max(2000).optional().transform((value) => value || undefined), isActive: z.boolean().default(true) });
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type TransactionInput = z.infer<typeof transactionSchema>;
export type FraudRuleInput = z.infer<typeof fraudRuleSchema>;
