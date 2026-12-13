"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { api, ApiError, startSession } from "@/lib/api";
import { AiEyeTracker } from "@/components/AiEyeTracker";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", organization_name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { access_token } = await api<{ access_token: string }>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify(form),
        auth: false,
      });
      await startSession(access_token);
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <div className="panel">
        <div className="auth-brand">
          <img src="/logo-icon.png" alt="GrowthPilot AI" className="brand-logo" />
          <span className="brand">GrowthPilot AI</span>
        </div>
        <AiEyeTracker compact />
        <h1>Create account</h1>
        <form className="stack" onSubmit={onSubmit}>
          <label>
            Your name
            <input required value={form.name} onChange={(e) => update("name", e.target.value)} />
          </label>
          <label>
            Business name
            <input required value={form.organization_name} onChange={(e) => update("organization_name", e.target.value)} />
          </label>
          <label>
            Email
            <input type="email" required value={form.email} onChange={(e) => update("email", e.target.value)} />
          </label>
          <label>
            Password (8+ characters)
            <input type="password" minLength={8} required value={form.password} onChange={(e) => update("password", e.target.value)} />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create account"}
          </button>
        </form>
        <p className="muted">
          Already registered? <Link href="/login">Sign in</Link>
        </p>
      </div>
    </main>
  );
}
