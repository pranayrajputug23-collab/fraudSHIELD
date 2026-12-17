"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Blocks, ChevronRight, LayoutDashboard, LogOut, Menu, Shield, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";

const nav = [
  { href: "/dashboard", title: "Overview", icon: LayoutDashboard },
  { href: "/transactions", title: "Transactions", icon: Activity },
  { href: "/fraud-alerts", title: "Fraud alerts", icon: ShieldAlert, roles: ["ADMIN", "ANALYST"] as Role[] },
  { href: "/fraud-rules", title: "Fraud rules", icon: ShieldCheck, roles: ["ADMIN", "ANALYST"] as Role[] },
];
const docsUrl = `${(process.env.NEXT_PUBLIC_API_URL || "http://localhost:3100/api").replace(/\/$/, "")}/docs`;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return <div className="loading" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}><span><i className="spinner" />Securing your workspace…</span></div>;
  const links = nav.filter((item) => !item.roles || item.roles.includes(user.role));
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const linkClass = (href: string) => `nav-link ${active(href) ? "active" : ""}`;

  return <div className="app-shell">
    <aside className="sidebar">
      <Link href="/dashboard" className="brand"><span className="brand-mark"><Shield size={21} /></span><span><span className="brand-name">FraudShield</span><span className="brand-sub" style={{ display: "block" }}>Risk operations</span></span></Link>
      <div className="nav-label">Workspace</div>
      {links.map(({ href, title, icon: Icon }) => <Link className={linkClass(href)} href={href} key={href}><Icon size={17} strokeWidth={1.8} />{title}<ChevronRight size={14} style={{ marginLeft: "auto", opacity: active(href) ? .75 : 0 }} /></Link>)}
      <div className="nav-label" style={{ marginTop: 20 }}>System</div>
      <a className="nav-link" href={docsUrl} target="_blank" rel="noreferrer"><Blocks size={17} strokeWidth={1.8} />API documentation</a>
      <div className="side-bottom"><div className="kicker">Monitoring active</div><div style={{ color: "var(--muted)", fontSize: 10, lineHeight: 1.6, marginTop: 7 }}>Rule-based risk scoring<br />Connected to FraudShield API</div></div>
    </aside>
    <div className="main-area">
      <header className="topbar">
        <div className="top-left"><button className="btn btn-ghost mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={18} /> : <Menu size={18} />}</button><div><div className="eyebrow">FraudShield / workspace</div><div className="top-title">{nav.find((item) => active(item.href))?.title || "Risk operations"}</div></div></div>
        <div className="top-right"><div className="avatar">{user.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</div><div className="user-meta"><span>{user.fullName}</span><small>{user.role}</small></div><button className="btn btn-ghost" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button></div>
      </header>
      {menuOpen && <div className="mobile-nav">{links.map(({ href, title, icon: Icon }) => <Link className={linkClass(href)} href={href} key={href} onClick={() => setMenuOpen(false)}><Icon size={17} />{title}</Link>)}<a className="nav-link" href={docsUrl} target="_blank" rel="noreferrer" onClick={() => setMenuOpen(false)}><Blocks size={17} />Docs</a></div>}
      {children}
    </div>
  </div>;
}

export function WorkspaceLayout({ children }: { children: React.ReactNode }) { return <AppShell>{children}</AppShell>; }
