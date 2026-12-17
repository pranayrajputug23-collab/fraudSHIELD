import { Suspense } from "react";
export default function AuthLayout({ children }: { children: React.ReactNode }) { return <Suspense fallback={<div className="loading" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Loading FraudShield…</div>}>{children}</Suspense>; }
