"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowUpRight, CircleAlert, ShieldCheck, WalletCards } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, apiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { FraudAlert, Page, RiskAssessment, Transaction } from "@/lib/types";
import { formatDate, money } from "@/lib/utils";
import { StatusBadge } from "@/components/status-badge";
import { Empty, ErrorBox, Loading, PageHeader } from "@/components/ui";

const riskColors: Record<string, string> = { LOW: "#38c981", MEDIUM: "#f0b64f", HIGH: "#f28d45", CRITICAL: "#ef626d" };

export default function DashboardPage() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [alerts, setAlerts] = useState<FraudAlert[]>([]);
  const [alertTotal, setAlertTotal] = useState(0);
  const [assessments, setAssessments] = useState<Record<string, RiskAssessment>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const canReview = user?.role === "ADMIN" || user?.role === "ANALYST";

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const txRes = await api.get<Page<Transaction>>("/transactions", { params: { page: 1, limit: 20 } });
      setTransactions(txRes.data.data); setTotal(txRes.data.meta.total);
      if (canReview) {
        const alertRes = await api.get<Page<FraudAlert>>("/fraud-alerts", { params: { page: 1, limit: 8 } });
        setAlerts(alertRes.data.data); setAlertTotal(alertRes.data.meta.total);
      } else { setAlerts([]); setAlertTotal(0); }
      const pairs = await Promise.allSettled(txRes.data.data.slice(0, 12).map(async (tx) => [tx.id, (await api.get<RiskAssessment>(`/transactions/${tx.id}/risk-assessment`)).data] as const));
      const found: Record<string, RiskAssessment> = {};
      pairs.forEach((result) => { if (result.status === "fulfilled") found[result.value[0]] = result.value[1]; });
      setAssessments(found);
    } catch (e) { setError(apiError(e)); }
    finally { setLoading(false); }
  }, [canReview]);

  useEffect(() => { let mounted = true; queueMicrotask(() => { if (mounted) void load(); }); return () => { mounted = false; }; }, [load]);

  const chartData = useMemo(() => {
    const grouped = new Map<string, { date: string; transactions: number; flagged: number }>();
    transactions.forEach((tx) => {
      const key = new Date(tx.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      const row = grouped.get(key) ?? { date: key, transactions: 0, flagged: 0 };
      row.transactions += 1;
      if (tx.status === "FLAGGED" || tx.status === "DECLINED") row.flagged += 1;
      grouped.set(key, row);
    });
    return [...grouped.values()];
  }, [transactions]);

  const sampleRisk = Object.values(assessments);
  const avgRisk = sampleRisk.length ? Math.round(sampleRisk.reduce((sum, a) => sum + a.riskScore, 0) / sampleRisk.length) : null;
  const riskDistribution = ["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((level) => ({ name: level, count: sampleRisk.filter((a) => a.riskLevel === level).length })).filter((item) => item.count > 0);
  const approvedSample = transactions.filter((tx) => tx.status === "APPROVED").length;
  const flaggedSample = transactions.filter((tx) => tx.status === "FLAGGED").length;
  const blockedSample = transactions.filter((tx) => tx.status === "DECLINED").length;

  if (loading) return <main className="page-wrap"><Loading label="Loading your latest activity…" /></main>;
  return <main className="page-wrap">
    <PageHeader eyebrow="Risk operations · Overview" title={`Good ${greeting()}, ${user?.fullName.split(" ")[0] ?? "there"}`} description="A clear view of recent transaction activity and risk signals." action={<button onClick={() => void load()} className="btn btn-secondary"><Activity size={15} /> Refresh</button>} />
    {error && <ErrorBox message={error} onRetry={() => void load()} />}
    <div className="grid metrics-grid">
      <Metric icon={<WalletCards size={17} />} title="Transactions" value={total.toLocaleString()} foot="Total visible to your account" />
      <Metric icon={<ShieldCheck size={17} />} title="Approved" value={String(approvedSample)} foot={`Among latest ${transactions.length} retrieved`} />
      <Metric icon={<CircleAlert size={17} />} title="Flagged" value={String(flaggedSample)} foot={`Among latest ${transactions.length} retrieved`} />
      <Metric icon={<CircleAlert size={17} />} title="Blocked" value={String(blockedSample)} foot="Declined · latest page only" />
      <Metric icon={<CircleAlert size={17} />} title="Fraud alerts" value={canReview ? alertTotal.toLocaleString() : "—"} foot={canReview ? "Total alerts visible to your role" : "Alert review requires analyst access"} />
      <Metric icon={<Activity size={17} />} title="Average risk score" value={avgRisk === null ? "—" : `${avgRisk}/100`} foot={`${sampleRisk.length} recent assessments retrieved`} />
    </div>
    <div className="grid two-grid" style={{ marginTop: 17 }}>
      <section className="card"><div className="card-head"><div><div className="section-title">Transaction activity</div><div className="section-note">Daily counts grouped from the latest {transactions.length} records only</div></div></div>{chartData.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData}><defs><linearGradient id="amountGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#37a8ef" stopOpacity={.35} /><stop offset="95%" stopColor="#37a8ef" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="rgba(148,163,184,.1)" vertical={false} /><XAxis dataKey="date" tick={{ fill: "#8292a8", fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: "#8292a8", fontSize: 10 }} axisLine={false} tickLine={false} width={35} allowDecimals={false} /><Tooltip contentStyle={{ background: "#111c2c", border: "1px solid #27364a", borderRadius: 9, fontSize: 11 }} /><Area type="monotone" dataKey="transactions" name="Transactions" stroke="#43a8eb" strokeWidth={2} fill="url(#amountGradient)" /><Area type="monotone" dataKey="flagged" name="Flagged / declined" stroke="#f28d45" strokeWidth={2} fill="transparent" /></AreaChart></ResponsiveContainer></div> : <Empty title="No transaction data yet" detail="Create a transaction to see activity." />}</section>
      <section className="card"><div className="card-head"><div><div className="section-title">Risk distribution</div><div className="section-note">Assessments retrieved for the latest transactions</div></div></div>{riskDistribution.length ? <div className="chart-wrap chart-wrap-pie"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={riskDistribution} dataKey="count" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3}>{riskDistribution.map((item) => <Cell key={item.name} fill={riskColors[item.name]} />)}</Pie><Tooltip contentStyle={{ background: "#111c2c", border: "1px solid #27364a", borderRadius: 9, fontSize: 11 }} /></PieChart></ResponsiveContainer><div className="chart-legend">{riskDistribution.map((item) => <span key={item.name}><i style={{ background: riskColors[item.name] }} />{item.name}<b>{item.count}</b></span>)}</div></div> : <Empty title="No risk data yet" detail="Assessments appear here when the API returns them." />}</section>
    </div>
    <div className="grid two-grid" style={{ marginTop: 17 }}>
      <section className="card"><div className="card-head"><div><div className="section-title">Recent transactions</div><div className="section-note">Latest {Math.min(5, transactions.length)} records from your accessible transactions</div></div><Link href="/transactions" className="small-link">View all <ArrowUpRight size={14} /></Link></div>{transactions.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Transaction</th><th>Amount</th><th>Type</th><th>Status</th><th>Risk</th></tr></thead><tbody>{transactions.slice(0, 5).map((tx) => <tr key={tx.id}><td><Link className="id-cell" href={`/transactions/${tx.id}`}>{tx.id.slice(0, 8)}…</Link><div className="subcell">{formatDate(tx.createdAt, true)}</div></td><td>{money(tx.amount, tx.currency)}</td><td>{tx.transactionType.replaceAll("_", " ")}</td><td><StatusBadge value={tx.status} /></td><td>{assessments[tx.id] ? <StatusBadge value={`${assessments[tx.id].riskLevel} · ${assessments[tx.id].riskScore}`} /> : <span className="muted">—</span>}</td></tr>)}</tbody></table></div> : <Empty title="No transactions yet" detail="Your transactions will appear here." />}</section>
      {canReview && <section className="card"><div className="card-head"><div><div className="section-title">Recent fraud alerts</div><div className="section-note">Latest {Math.min(5, alerts.length)} alerts returned by the API</div></div><Link href="/fraud-alerts" className="small-link">View all <ArrowUpRight size={14} /></Link></div>{alerts.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Alert</th><th>Severity</th><th>Status</th><th>Created</th></tr></thead><tbody>{alerts.slice(0, 5).map((a) => <tr key={a.id}><td><Link className="id-cell" href={`/fraud-alerts/${a.id}`}>{a.id.slice(0, 8)}…</Link></td><td><StatusBadge value={a.severity} /></td><td><StatusBadge value={a.status} /></td><td>{formatDate(a.createdAt, true)}</td></tr>)}</tbody></table></div> : <Empty title="No alerts found" detail="Alerts appear here when the API returns them." />}</section>}
    </div>
  </main>;
}

function Metric({ icon, title, value, foot }: { icon: React.ReactNode; title: string; value: string; foot: string }) { return <div className="card metric-card"><div className="metric-top"><span>{title}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><div className="metric-foot">{foot}</div></div>; }
function greeting() { const hour = new Date().getHours(); return hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"; }
