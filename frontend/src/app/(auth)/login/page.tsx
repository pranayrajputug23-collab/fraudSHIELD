"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Shield, ArrowRight } from "lucide-react";
import { loginSchema, type LoginInput } from "@/lib/schemas";
import { useAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";

export default function LoginPage() {
  const { login } = useAuth(); const router = useRouter(); const search = useSearchParams(); const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const submit = handleSubmit(async (values) => { setError(""); try { await login(values.email.trim().toLowerCase(), values.password); router.replace("/dashboard"); } catch (e) { setError(apiError(e)); } });
  return <main className="auth-page"><div className="auth-card"><Link href="/" className="brand"><span className="brand-mark"><Shield size={22} /></span><span className="brand-name">FraudShield</span></Link><div className="auth-kicker">SECURE RISK OPERATIONS</div><h1>Welcome back</h1><p className="muted">Sign in to your FraudShield workspace.</p>{search.get("registered") && <div className="notice notice-success">Account created. You can sign in now.</div>}{error && <div className="notice notice-error">{error}</div>}<form className="form-stack" onSubmit={submit} noValidate><label className="field">Email address<input autoComplete="email" type="email" placeholder="you@example.com" {...register("email")} />{errors.email && <small className="field-error">{errors.email.message}</small>}</label><label className="field">Password<input autoComplete="current-password" type="password" placeholder="Your password" {...register("password")} />{errors.password && <small className="field-error">{errors.password.message}</small>}</label><button className="btn btn-primary btn-wide" disabled={isSubmitting}>{isSubmitting ? "Signing in…" : <>Sign in <ArrowRight size={16} /></>}</button></form><p className="auth-footer">New to FraudShield? <Link href="/register">Create an account</Link></p></div><p className="auth-caption">FraudShield API · Secure transaction risk management</p></main>;
}
