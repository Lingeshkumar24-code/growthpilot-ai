"use client";

import { useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearSession } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { AiEyeTracker } from "@/components/AiEyeTracker";
import { Sidebar } from "@/components/Sidebar";

/** Signed-in frame: children only mount once a session exists. */
export function AppShell({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const { session, ready } = useSession();
  if (!ready || !session) {
    return <p className="container">Loading…</p>;
  }

  function signOut() {
    clearSession();
    router.replace("/login");
  }

  return (
    <div className="app-layout">
      <Sidebar userLabel={session.name || session.email} onSignOut={signOut} />
      <main className="app-main">
        <div className="row spread" style={{ alignItems: "center" }}>
          <h1>{title}</h1>
          <AiEyeTracker compact />
        </div>
        {children}
      </main>
    </div>
  );
}
