"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { api, apiError } from "@/lib/api";
import type { RiskAssessment, Transaction } from "@/lib/types";
import { formatDate, money } from "@/lib/utils";
import { StatusBadge } from "@/components/status-badge";
import { ErrorBox, Loading, PageHeader } from "@/components/ui";

export default function TransactionDetailPage() {
  const { id } = useParams<{ id: string }>(); const [tx, setTx] = useState<Transaction | null>(null); const [risk, setRisk] = useState<RiskAssessment | null>(null); const [error, setError] = useState("");
  useEffect(() => { let live = true; Promise.all([api.get<Transaction>(`/transactions/${id}`), api.get<RiskAssessment>(`/transactions/${id}/risk-assessment`).catch(() => null)]).then(([t, r]) => { if (live) { setTx(t.data); setRisk(r?.data ?? null); } }).catch((e) => { if (live) setError(apiError(e)); }); return () => { live = false; }; }, [id]);
  if (error) return <main className="page-wrap"><ErrorBox message={error} /><Link href="/transactions" className="btn btn-secondary"><ArrowLeft size={15} /> Back to transactions</Link></main>;
  if (!tx) return <main className="page-wrap"><Loading label="Loading transaction…" /></main>;
  return <main className="page-wrap"><PageHeader eyebrow="Transaction record" title="Transaction details" description={`Record ${tx.id}`} action={<Link href="/transactions" className="btn btn-secondary"><ArrowLeft size={15} /> All transactions</Link>} /><div className="grid two-grid"><section className="card card-pad"><div className="section-title">Transaction information</div><div className="detail-list" style={{ marginTop: 17 }}><Detail label="Transaction ID" value={tx.id} /><Detail label="Amount" value={money(tx.amount, tx.currency)} /><Detail label="Type" value={tx.transactionType.replaceAll("_", " ")} /><Detail label="Status" value={<StatusBadge value={tx.status} />} /><Detail label="Merchant" value={tx.merchantName || "—"} /><Detail label="Created" value={formatDate(tx.createdAt)} /><Detail label="Device" value={tx.deviceId || "Not associated"} /></div></section><section className="card card-pad"><div className="section-title" style={{ display: "flex", alignItems: "center", gap: 8 }}><ShieldCheck size={16} /> Risk assessment</div>{risk ? <><div className="score-ring" style={{ ["--score" as string]: `${risk.riskScore}%` } as React.CSSProperties}><div className="score-number">{risk.riskScore}<small>score / 100</small></div></div><div style={{ display: "flex", justifyContent: "center", gap: 9 }}><StatusBadge value={risk.riskLevel} /><StatusBadge value={risk.decision} /></div><div className="section-note" style={{ textAlign: "center", marginTop: 12 }}>Assessed {formatDate(risk.createdAt)}</div><hr className="divider" /><div className="section-title">Triggered rules</div>{risk.triggeredRules.length ? risk.triggeredRules.map((rule, i) => <div className="rule-trigger" key={`${rule.name}-${i}`}><span className="metric-icon"><ShieldCheck size={14} /></span><div><div className="rule-name">{rule.name}</div><div className="section-note">{rule.explanation || "Rule contributed to the assessment."}</div>{rule.contribution !== undefined && <div className="section-note">+{rule.contribution} points</div>}</div></div>) : <div className="empty" style={{ minHeight: 90 }}>No rules were triggered for this transaction.</div>}</> : <div className="empty">No risk assessment was returned for this transaction.</div>}</section></div></main>;
}
function Detail({ label, value }: { label: string; value: React.ReactNode }) { return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>; }
