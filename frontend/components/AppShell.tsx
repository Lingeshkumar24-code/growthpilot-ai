"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode } from "react";
import { clearSession } from "@/lib/api";
import { useSession } from "@/lib/useSession";
import { TourLaunchButton } from "@/components/TourLaunchButton";

const NAV = [
  { href: "/dashboard", label: "Pipeline" },
  { href: "/analytics", label: "Analytics" },
  { href: "/outreach", label: "Outreach" },
  { href: "/content", label: "Content" },
  { href: "/planner", label: "Planner" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/copilot", label: "Copilot" },
  { href: "/team", label: "Team" },
];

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
        <nav className="row" aria-label="Main">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href}>{item.label}</Link>
          ))}
        </nav>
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
