"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearSession } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { TourLaunchButton } from "@/components/TourLaunchButton";

import { WorkspaceNav } from "@/components/WorkspaceNav";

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
    <>
      <header className="topbar">
        <Link href="/dashboard" className="brand">GrowthPilot AI</Link>
        <WorkspaceNav />
        <div className="row">
          <span className="muted">{session.name || session.email}</span>
          <TourLaunchButton />
          <button onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main className="container">
        <h1>{title}</h1>
        {children}
      </main>
    </>
  );
}
