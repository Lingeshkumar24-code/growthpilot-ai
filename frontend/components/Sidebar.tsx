"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { TourLaunchButton } from "@/components/TourLaunchButton";

const NAV = [
  { href: "/dashboard", label: "Pipeline", icon: "◫" },
  { href: "/analytics", label: "Analytics & Reports", icon: "◔" },
  { href: "/outreach", label: "Follow-ups", icon: "✉" },
  { href: "/content", label: "Content Studio", icon: "✎" },
  { href: "/planner", label: "Social Planner", icon: "◷" },
  { href: "/campaigns", label: "Campaigns", icon: "◎" },
  { href: "/copilot", label: "AI Copilot & RAG", icon: "✦" },
  { href: "/team", label: "Team", icon: "♟" },
];

export function Sidebar({
  userLabel,
  onSignOut,
}: {
  userLabel: string;
  onSignOut: () => void;
}) {
  const [pathname, setPathname] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPathname(window.location.pathname || "");
    }
  }, []);

  return (
    <>
      <div className="mobile-topbar">
        <Link href="/dashboard" className="brand">
          <img src="/logo-icon.png" alt="" className="brand-logo" />
          <span>GrowthPilot AI</span>
        </Link>
        <button type="button" onClick={() => setMobileOpen((v) => !v)} aria-expanded={mobileOpen} aria-label="Toggle navigation menu">
          {mobileOpen ? "✕ Close" : "☰ Menu"}
        </button>
      </div>

      <aside className={`sidebar${mobileOpen ? " open" : ""}`} aria-label="Main navigation">
        <div className="sidebar-head">
          <Link href="/dashboard" className="brand">
            <img src="/logo-icon.png" alt="" className="brand-logo" />
            <span>GrowthPilot AI</span>
          </Link>
        </div>

        <nav className="sidebar-nav" aria-label="Main">
          {NAV.map((item) => {
            const active = pathname === item.href || (item.href === "/dashboard" && pathname.startsWith("/leads/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`sidebar-link${active ? " active" : ""}`}
                onClick={() => setMobileOpen(false)}
              >
                <span className="sidebar-icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="muted" style={{ fontSize: "0.82rem", wordBreak: "break-word" }}>{userLabel}</div>
          <div className="sidebar-actions">
            <TourLaunchButton />
            <button type="button" onClick={onSignOut}>Sign out</button>
          </div>
        </div>
      </aside>
    </>
  );
}
