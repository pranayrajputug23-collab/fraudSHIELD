"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api, apiError } from "@/lib/api";
import { ALERT_SEVERITIES, ALERT_STATUSES, type FraudAlert, type Page } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { StatusBadge } from "@/components/status-badge";
import { Empty, ErrorBox, Loading, PageHeader, Pagination } from "@/components/ui";

export default function FraudAlertsPage() {
  const [result, setResult] = useState<Page<FraudAlert> | null>(null); const [page, setPage] = useState(1); const [status, setStatus] = useState(""); const [severity, setSeverity] = useState(""); const [query, setQuery] = useState(""); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const load = useCallback(async () => { setLoading(true); setError(""); try { setResult((await api.get<Page<FraudAlert>>("/fraud-alerts", { params: { page, limit: 20, ...(status && { status }), ...(severity && { severity }) } })).data); } catch (e) { setError(apiError(e)); } finally { setLoading(false); } }, [page, status, severity]); useEffect(() => { let mounted = true; queueMicrotask(() => { if (mounted) void load(); }); return () => { mounted = false; }; }, [load]);
  const rows = (result?.data ?? []).filter((a) => `${a.id} ${a.description} ${a.transactionId}`.toLowerCase().includes(query.toLowerCase()));
  return <main className="page-wrap"><PageHeader eyebrow="Investigation queue" title="Fraud alerts" description="Review alert severity, status, and linked transaction context." />{error && <ErrorBox message={error} onRetry={() => void load()} />}<section className="card"><div className="toolbar"><div className="search-wrap"><Search size={15} /><input className="input search" placeholder="Search this page" value={query} onChange={(e) => setQuery(e.target.value)} /></div><select className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{ALERT_STATUSES.map((v) => <option key={v}>{v}</option>)}</select><select className="select" value={severity} onChange={(e) => { setSeverity(e.target.value); setPage(1); }}><option value="">All severities</option>{ALERT_SEVERITIES.map((v) => <option key={v}>{v}</option>)}</select></div>{loading ? <Loading /> : rows.length ? <><div className="table-wrap"><table className="table"><thead><tr><th>Alert</th><th>Description</th><th>Severity</th><th>Status</th><th>Transaction</th><th>Created</th></tr></thead><tbody>{rows.map((a) => <tr key={a.id}><td><Link className="id-cell" href={`/fraud-alerts/${a.id}`}>{a.id.slice(0, 8)}…</Link></td><td className="description-cell">{a.description}</td><td><StatusBadge value={a.severity} /></td><td><StatusBadge value={a.status} /></td><td><Link className="id-cell" href={`/transactions/${a.transactionId}`}>{a.transactionId.slice(0, 8)}…</Link></td><td>{formatDate(a.createdAt, true)}</td></tr>)}</tbody></table></div>{result && <Pagination page={result.meta.page} totalPages={result.meta.totalPages} total={result.meta.total} onChange={setPage} />}</> : <Empty title="No alerts found" detail="Try changing the filters or check back when new alerts are generated." />}</section></main>;
}
