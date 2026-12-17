import { WorkspaceLayout } from "@/components/app-shell";
import { Suspense } from "react";
export default function Layout({ children }: { children: React.ReactNode }) { return <Suspense fallback={<div className="loading" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Loading FraudShield…</div>}><WorkspaceLayout>{children}</WorkspaceLayout></Suspense>; }
