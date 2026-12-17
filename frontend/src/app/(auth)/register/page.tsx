"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Shield } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { apiError } from "@/lib/api";
import { registerSchema, type RegisterInput } from "@/lib/schemas";

export default function RegisterPage() {
  const { register: createAccount } = useAuth(); const router = useRouter(); const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });
  const submit = handleSubmit(async (values) => { setError(""); try { await createAccount(values.fullName, values.email.trim().toLowerCase(), values.password); router.replace("/login?registered=1"); } catch (e) { setError(apiError(e)); } });
  return <main className="auth-page"><div className="auth-card"><Link href="/" className="brand"><span className="brand-mark"><Shield size={22} /></span><span className="brand-name">FraudShield</span></Link><div className="auth-kicker">CREATE YOUR WORKSPACE</div><h1>Get started</h1><p className="muted">Create a user account to explore transaction monitoring.</p>{error && <div className="notice error">{error}</div>}<form className="form-stack" onSubmit={submit} noValidate><label className="field">Full name<input autoComplete="name" placeholder="Your name" {...register("fullName")} />{errors.fullName && <small className="field-error">{errors.fullName.message}</small>}</label><label className="field">Email address<input autoComplete="email" type="email" placeholder="you@example.com" {...register("email")} />{errors.email && <small className="field-error">{errors.email.message}</small>}</label><label className="field">Password<input autoComplete="new-password" type="password" placeholder="At least 8 characters" {...register("password")} />{errors.password && <small className="field-error">{errors.password.message}</small>}</label><div className="notice">New accounts receive the USER role. Elevated access is managed by an administrator.</div><button className="btn btn-primary btn-wide" disabled={isSubmitting}>{isSubmitting ? "Creating account…" : <>Create account <ArrowRight size={16} /></>}</button></form><p className="auth-footer">Already registered? <Link href="/login">Sign in</Link></p></div><p className="auth-caption">Your credentials are sent securely to the FraudShield API.</p></main>;
}
