"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, loadSession, saveSession } from "@/lib/api";
import { ROLE_LABELS, Role } from "@/lib/types";

export default function InvitePage() {
  const [token, setToken] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [status, setStatus] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token"));
    setSignedIn(loadSession() !== null);
  }, []);

  async function accept() {
    if (!token) return;
    setStatus("working");
    try {
      const result = await api<{ organization_id: string; role: Role }>("/api/v1/invitations/accept", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      const session = loadSession();
      if (session) saveSession({ ...session, orgId: result.organization_id });
      setStatus("done");
      setMessage(`You joined the organization as ${ROLE_LABELS[result.role]}.`);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof ApiError ? err.message : "Could not reach the server");
    }
  }

  return (
    <main className="auth-wrap">
      <div className="panel">
        <h1>Team invitation</h1>
        {token === null && <p className="muted">Loading…</p>}
        {token !== null && !token && <p className="error">This invitation link is incomplete.</p>}
        {token && !signedIn && (
          <>
            <p>Sign in with the invited email address, or create an account with it, then open this link again.</p>
            <p>
              <Link href="/login">Sign in</Link> · <Link href="/register">Create account</Link>
            </p>
          </>
        )}
        {token && signedIn && status !== "done" && (
          <>
            <p>Accept to join the organization. The invitation works only for the email address it was sent to.</p>
            <button className="primary" onClick={accept} disabled={status === "working"}>
              {status === "working" ? "Joining…" : "Accept invitation"}
            </button>
          </>
        )}
        {message && <p className={status === "error" ? "error" : ""}>{message}</p>}
        {status === "done" && <p><Link href="/dashboard">Go to the pipeline</Link></p>}
      </div>
    </main>
  );
}
