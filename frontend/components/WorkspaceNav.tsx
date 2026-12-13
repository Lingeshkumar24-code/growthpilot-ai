import Link from "next/link";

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

export function WorkspaceNav({ current }: { current?: string }) {
  return (
    <nav className="row" aria-label="Main">
      {NAV.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={current === href ? "page" : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
